"""Score frozen models away from midnight and against METAR temperatures.
This script neither picks a model nor changes its weights or release gates.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.special import expit
from threadpoolctl import threadpool_limits

if __package__:
    from . import issued_archive
    from . import station_check
    from .weather_model import data, prepare, TARGETS, brier, write, seasonal, interval, splits, fit_candidates
else:
    import issued_archive
    import station_check
    from weather_model import data, prepare, TARGETS, brier, write, seasonal, interval, splits, fit_candidates


def infer(x, model):
    probs=[]
    for part in model['parts']:
        z=np.full(len(x),part['bias'],dtype=float)
        if 'weights' in part:
            z+=x@np.asarray(part['weights'])
        else:
            def walk(tree,node,rows):
                test=tree[node]
                if isinstance(test,list):
                    i,cut,left,right=test
                    below=x[rows,i]<=cut
                    walk(tree,left,rows[below])
                    walk(tree,right,rows[~below])
                else:
                    z[rows]+=test
            for tree in part['trees']:
                walk(tree,0,np.arange(len(x)))
        probs.append(expit(part['slope']*z+part['offset']))
    return np.mean(probs,axis=0)


def station_truth(b, folder):
    # Compare 01Z through next midnight, same timestamps as GFS and ERA5.
    at=(b['date']-data.utc('2026-01-01')//86400)*24
    t=np.full((len(at),24),np.nan)
    records=0
    metadata=[]
    for path,keys in station_check.batches(folder):
        with np.load(path,allow_pickle=False) as f:
            m=json.loads(str(f['meta']))
            if m['url']!=station_check.query(keys):
                raise ValueError('Unexpected station selection')
            metadata.append(m)
            for key,v in zip(keys,f['values'],strict=True):
                site=next(k for k,s in station_check.STATIONS.items() if s==key)
                idx=(b['site']==site) & (b['year']==2026) & (b['offset']==0)
                t[idx]=np.lib.stride_tricks.sliding_window_view(v,24)[at[idx]+1]
                records+=int(np.isfinite(v).sum())
    return t,records,metadata


def compare(y,p,raw):
    a=brier(y,p)
    ref=brier(y,raw.astype(float))
    return dict(n=int(len(y)),events=int(y.sum()),brier=a,direct=ref,mean=float(p.mean()),
                skillDirect=1-a/ref if ref else None)


def operating_points(y,p,eligible):
    """Post-selection diagnostics only. A suppressed result is neither a miss nor a negative."""
    y,p,eligible=map(np.asarray,(y,p,eligible))
    if (y.ndim!=1 or y.shape!=p.shape or eligible.shape!=p.shape or eligible.dtype!=bool or
            not np.isin(y,[0,1]).all() or not np.isfinite(p).all() or np.any((p<0)|(p>1))):
        raise ValueError('Unknown outcome or invalid probability')
    report=dict(withheld=int((~eligible).sum()),eventsWithheld=int(y[~eligible].sum()))
    for cutoff in (.2,.5):
        yes=p>=cutoff
        report[str(cutoff)]=dict(
            hits=int((eligible & yes & (y==1)).sum()),
            misses=int((eligible & ~yes & (y==1)).sum()),
            falsePositives=int((eligible & yes & (y==0)).sum()),
            trueNegatives=int((eligible & ~yes & (y==0)).sum()))
    return report


def audit(b,bundle,folder):
    t,n,metadata=station_truth(b,folder)
    ok=np.isfinite(t).all(1)
    report=dict(observations=n,locations=len(set(b['site'][ok])),stationDays=int(ok.sum()),
                stationSources=metadata,targets={})
    for name,spec in bundle['models'].items():
        primary,cut=TARGETS[name]
        y=b['y'][:,primary]
        p=infer(b['x'],spec)
        ref=b['x'][:,primary]>=cut-1e-8
        base=seasonal(b,y)
        m=dict(byHour={},bySite={})
        test=b['year']==2026
        day=test & (b['offset']==0)
        if abs(brier(y[day],p[day])-bundle['results'][name]['brier'])>1e-10:
            raise ValueError('Exported probabilities do not reproduce training code')
        lo,hi=spec['support']
        eligible=((b['x'][day,12]<=60) & (b['x'][day,primary]>=lo-1e-7) &
                  (b['x'][day,primary]<=hi+1e-7))
        m['operatingPoints']=operating_points(y[day],p[day],eligible)
        # Compare with a stronger probabilistic reference without revisiting selection.
        train,cal,_,_=splits(b)
        _,fitted=fit_candidates(b['x'],y,primary,train,cal)
        baseline=fitted['single'][day]
        m['single']=brier(y[day],baseline)
        m['skillSingle']=1-brier(y[day],p[day])/m['single']
        m['skillSingleCI']=interval(b['date'][day],y[day],p[day],baseline)
        for h in [0,6,12,18]:
            part=test & (b['offset']==h)
            m['byHour'][h]=compare(y[part],p[part],ref[part])
        for site in sorted(set(b['site'][day])):
            part=day & (b['site']==site)
            item=compare(y[part],p[part],ref[part])
            item['seasonal']=brier(y[part],base[part])
            m['bySite'][site]=item
        if name in ('heat','cold'):
            yy=t[ok].max(1)>=35 if name=='heat' else t[ok].min(1)<=-10
            item=compare(yy,p[ok],ref[ok])
            if item['direct']:
                item['skillDirectCI']=interval(b['date'][ok],yy.astype(int),p[ok],ref[ok].astype(float))
            item['gridDisagreements']=int((y[ok]!=yy).sum())
            m['stations']=item
        report['targets'][name]=m
    return report


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder',type=Path,default=data.DATA)
    cli.add_argument('--archive',type=Path,default=issued_archive.FOLDER)
    cli.add_argument('--bundle',type=Path,default=data.ROOT/'public-data/weather-model.json')
    args=cli.parse_args()
    with threadpool_limits(limits=1):
        data_block,_=prepare(args.folder,args.archive)
        output=audit(data_block,json.loads(args.bundle.read_text()),args.folder)
    write(args.folder/'external-check.json',output)
    print(output['observations'],'hourly values',output['locations'],'stations',output['stationDays'],'days')
    for key,m in output['targets'].items():
        print(key,m['operatingPoints'])
        print(key,'vs simple calibrated',m['single'],m['skillSingle'],m['skillSingleCI'])
        print(key,{h:round(v['skillDirect'],4) for h,v in m['byHour'].items()},m.get('stations',''))
