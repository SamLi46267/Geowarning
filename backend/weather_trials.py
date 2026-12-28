"""Keep one prospective UTC forecast per day for the new experimental model.
Offline only. Never reads a visitor's position, publishes probabilities, or alters official history.
"""
from datetime import datetime, timezone, timedelta
import argparse
import hashlib
import json
import os
from pathlib import Path
import time
from urllib.request import Request, urlopen

import numpy as np

if __package__:
    from .weather_model import data, VERSION, FEATURES, PROXIES, TARGETS, passes, truth, write
    from .weather_audit import infer
    from .issued_check import complete_day, EVENTS
    from . import predict
else:
    from weather_model import data, VERSION, FEATURES, PROXIES, TARGETS, passes, truth, write
    from weather_audit import infer
    from issued_check import complete_day, EVENTS
    import predict

H=3600000
DAY=24*H


def trial(bundle,outlook,private,now):
    """Forecast a future window with a minimum 15-minute lead, never backdate a trial."""
    captured=int(now())
    if (outlook['model']!=VERSION or bundle['model']!=VERSION or tuple(bundle['features'])!=FEATURES
            or outlook['start']!=outlook['at']//H*H or not 0<=captured-outlook['at']<H):
        raise ValueError('Missing or stale forecast')
    # Midnight is required for the state-day experiment. Prefer it when in the six saved slots.
    choices=[i for i in range(6) if outlook['start']+i*H>=captured+H//4]
    index=next((i for i in choices if (outlook['start']+i*H)%DAY==0),choices[0])
    start=outlook['start']+index*H
    approved={p['id']:p for p in data.points()}
    seen=set()
    result={}
    for point in outlook['points']:
        key=point['id']
        if key in seen:
            raise ValueError('Duplicate reference')
        seen.add(key)
        if key not in approved:
            continue
        if (point['lat'],point['lon'])!=(approved[key]['lat'],approved[key]['lon']):
            raise ValueError('Wrong trial coordinates')
        x=np.asarray(point['x'][index],dtype=float)
        if (x.shape!=(len(FEATURES),) or not np.isfinite(x).all() or
                abs(x[12]-abs(point['lat']))>1e-9):
            raise ValueError('Invalid trial inputs')
        weather={}
        for k,model in bundle['models'].items():
            if k not in TARGETS or not bundle['results'][k]['released'] or not passes(bundle['results'][k]):
                raise ValueError('Unverified weather model')
            a,b=model['support']
            if x[12]<=60 and a-1e-7<=x[model['primary']]<=b+1e-7:
                weather[k]=float(infer(x[None],model)[0])
        warnings={}
        if private and start%DAY==0 and key.startswith('us:'):
            warnings={k:float(infer(x[None],private[k])[0]) for k in PROXIES}
        result[key]=dict(weather=weather,archiveTrial=warnings)
    if set(result)!=set(approved):
        raise ValueError('Incomplete trial set')
    issued=int(now())
    if issued<captured or issued+H//4>start:
        raise ValueError('Missed prediction deadline')
    return dict(model=VERSION,weatherWeights=bundle['weightsDigest'],source=bundle['sourceDigest'],
                fetched=outlook['at'],issued=issued,start=start,end=start+DAY,points=result)


def record(folder,forecast):
    folder.mkdir(parents=True,exist_ok=True)
    if any(abs(json.loads(f.read_text())['start']-forecast['start'])<DAY for f in folder.glob('*.json')):
        raise ValueError('An overlapping forecast has already been saved')
    day=datetime.fromtimestamp(forecast['start']/1000,timezone.utc).date().isoformat()
    # Exclusive creation preserves the first saved estimate, including its acquisition time.
    filename=folder/(day+'.json')
    with filename.open('x') as f:
        json.dump(forecast,f,allow_nan=False,separators=(',',':'))
        f.flush()
        os.fsync(f.fileno())
    return filename


def completed(rows,now):
    last=None
    for row in sorted(rows,key=lambda item:item['start']):
        stamp=row['start']
        if (row['model']!=VERSION or not row['fetched']<=row['issued']<=stamp-H//4
                or row['end']!=stamp+DAY or (last is not None and stamp<last)):
            raise ValueError('Invalid or overlapping forecast evidence')
        last=row['end']
        if row['end']<=now:
            yield row


def scores(stats):
    return {k:dict(n=len(values),events=sum(y for p,y in values) if values else None,
             brier=sum((p-y)**2 for p,y in values)/len(values) if values else None)
            for k,values in stats.items()}


def resolved_warnings(rows,ledger,now):
    """Retrospectively pair only fully observed and pre-recorded UTC days with CAP labels."""
    stats={k:[] for k in PROXIES}
    for row in completed(rows,now):
        stamp=row['start']
        if stamp%DAY:
            continue
        for key,predictions in row['points'].items():
            for k,probability in predictions['archiveTrial'].items():
                if k not in PROXIES or not key.startswith('us:') or not 0<=probability<=1:
                    raise ValueError('Unknown prediction')
                observed=complete_day(ledger,key,k,stamp)
                if observed is not None:
                    stats[k].append((probability,observed))
    return scores(stats)


def observations(point,start,fetch=False):
    # Store outcomes separately from the immutable predictions. Recent ERA5 data can be revised.
    dt=datetime.fromtimestamp(start/1000,timezone.utc)
    period=(dt.date().isoformat(),(dt.date()+timedelta(days=1)).isoformat(),2)
    url=data.url(point,dt.year,'era5',period)
    key=point['id'].replace(':','-')
    target=data.DATA/'outcomes'/f'{start}-{key}.json'
    if not target.exists() and fetch:
        data.throttle(data.DATA,2)
        with urlopen(Request(url,headers={'User-Agent':data.UA}),timeout=45) as response:
            raw=response.read(200_000)
        values,grid=data.check(json.loads(raw),point,dt.year,'era5',period)
        window=values[:,dt.hour+1:dt.hour+25].astype(float).round(4)
        if not np.isfinite(window).all():
            return None
        write(target,dict(url=url,grid=grid,sha256=hashlib.sha256(raw).hexdigest(),
              retrieved=datetime.now(timezone.utc).isoformat(),window=window.tolist()))
    if not target.exists():
        return None
    item=json.loads(target.read_text())
    if item['url']!=url:
        raise ValueError('Unmatched ERA5 outcome')
    return truth(np.array([item['window']],dtype=float))[0]


def resolved_weather(rows,now,fetch=False,observe=observations):
    stats={k:[] for k in TARGETS}
    catalog={p['id']:p for p in data.points()}
    for row in completed(rows,now-8*DAY):
        for key,predictions in row['points'].items():
            values=observe(catalog[key],row['start'],fetch)
            if values is None:
                continue
            for k,p in predictions['weather'].items():
                if k not in TARGETS or not 0<=p<=1:
                    raise ValueError('Invalid model estimate')
                stats[k].append((p,int(values[TARGETS[k][0]])))
    return scores(stats)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--record',action='store_true')
    parser.add_argument('--fetch-observations',action='store_true')
    opts=parser.parse_args()
    def read(file):
        return json.loads(file.read_text())
    def now():
        return int(time.time()*1000)
    public=data.ROOT/'public-data'
    folder=data.DATA/'prospective'
    bundle=read(public/'weather-model.json')
    if opts.record:
        private=data.DATA/'warning-research-private.json'
        forecast=trial(bundle,read(public/'weather-outlook.json'),read(private) if private.exists() else None,now)
        record(folder,forecast)
        print(len(forecast['points']),'public reference locations, starts',datetime.fromtimestamp(forecast['start']/1000,timezone.utc))
    rows=[read(file) for file in folder.glob('*.json')]
    compatible=[r for r in rows if r['source']==bundle['sourceDigest'] and r['weatherWeights']==bundle['weightsDigest']]
    print('Completed weather checks',resolved_weather(compatible,now(),opts.fetch_observations))
    print('Completed CAP checks',resolved_warnings(compatible,predict.labels(public/'nws-history',EVENTS),now()))
