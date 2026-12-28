"""External check against the separate GeoWarning NWS CAP archive, after model freeze.
The historical, archive-conditional trial may never send alerts or write to public-data.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np

if __package__:
    from . import issued_archive
    from . import predict
    from .weather_model import data, features, write, load_archive, brier, PROXIES
    from .weather_audit import infer
else:
    import issued_archive
    import predict
    from weather_model import data, features, write, load_archive, brier, PROXIES
    from weather_audit import infer

PERIOD=('2026-12-01','2026-12-27',27)
EVENTS={'Severe Thunderstorm Warning':'SV','Flash Flood Warning':'FF','Tornado Warning':'TO'}


def inputs(folder,point,fetch):
    dest=folder/('cap-check-'+point['id'][3:]+'.npz')
    link=data.url(point,2026,'gfs',PERIOD)
    if not dest.exists() and fetch:
        data.throttle(folder,3)
        with urlopen(Request(link,headers={'User-Agent':data.UA}),timeout=55) as response:
            raw=response.read(1_000_000)
        values,grid=data.check(json.loads(raw),point,2026,'gfs',PERIOD)
        m=dict(url=link,grid=grid,sha256=hashlib.sha256(raw).hexdigest(),
               retrieved=datetime.now(timezone.utc).isoformat(),point=point)
        with dest.with_suffix('.tmp').open('wb') as out:
            np.savez_compressed(out,values=values,metadata=json.dumps(m))
        dest.with_suffix('.tmp').replace(dest)
    with np.load(dest,allow_pickle=False) as f:
        source=json.loads(str(f['metadata']))
        arr=f['values'].astype(float).round(4)
    if source['url']!=link or source['point']!=point or arr.shape!=(10,24*PERIOD[2]):
        raise ValueError('Input mismatch')
    return arr,source


def complete_day(ledger,state,key,at):
    # IEM state-day indicators use [00:00, next midnight) and CAP uses (start,end].
    # A 1 ms shift gives identical boundaries. No missing windows become negatives.
    result=predict.target(ledger,state,key,at-1,24)
    return result[0] if result is not None else None


def evaluate(folder,archive,nws,fetch=False):
    models=json.loads((folder/'warning-research-private.json').read_text())
    dates,_=load_archive(archive)
    ledger=predict.labels(nws,EVENTS)
    samples={k:[] for k in PROXIES}
    sources=[]
    for point in data.points():
        state=point['id']
        if not state.startswith('us:'):
            continue
        rows,source=inputs(folder,point,fetch)
        sources.append(source)
        for k in samples:
            recent=[state[3:] in d.get(k,[]) for day,d in dates.items() if day[5:7]=='12']
            if not recent:
                raise ValueError('Missing December baseline')
            prior=(sum(recent)+1)/(len(recent)+2)
            for j in range(PERIOD[2]-1):
                at=data.utc(PERIOD[0])*1000+j*predict.DAY
                y=complete_day(ledger,state,k,at)
                raw=rows[:,j*24+1:j*24+25]
                if y is None or not np.isfinite(raw).all():
                    continue
                x=features(raw[None],point['lat'],np.array([12]))
                samples[k].append((y,infer(x,models[k])[0],prior))
        print(state,flush=True)
    report={}
    for k,values in samples.items():
        if not values:
            raise ValueError('No CAP dates to check')
        y,p,ref=np.array(values).T
        report[k]=dict(n=len(y),events=int(y.sum()),brier=brier(y,p),prior=brier(y,ref),
                       average=float(p.mean()),rate=float(y.mean()))
    return dict(scores=report,sources=sources,period=PERIOD,cap=ledger[0])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=data.DATA)
    parser.add_argument('--archive',type=Path,default=issued_archive.FOLDER)
    parser.add_argument('--nws',type=Path,default=data.ROOT/'public-data/nws-history')
    parser.add_argument('--fetch',action='store_true')
    cfg=parser.parse_args()
    audit=evaluate(cfg.folder,cfg.archive,cfg.nws,cfg.fetch)
    print(audit['scores'])
    write(cfg.folder/'cap-check.json',audit)
