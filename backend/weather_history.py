"""Frozen weather forecasts vs. the reference grid. No official warning probabilities.
Score all start hours separately. Only midnight UTC days enter the public replay.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from threadpoolctl import threadpool_limits

if __package__:
    from .weather_model import load_point, TARGETS, data, write, features, truth
    from .weather_audit import infer
else:
    from weather_model import load_point, TARGETS, data, write, features, truth
    from weather_audit import infer


def summarize(temp,precip,gust):
    return np.column_stack((precip.sum(1),gust.max(1),temp.max(1),temp.min(1))).round(4)


def evaluate(folder,bundle):
    start=data.utc('2026-01-01')
    public=[]
    statistics={k:np.zeros((24,5)) for k in bundle['models']}
    for point in data.points():
        raw,_=load_point(folder,point,2026,'gfs')
        obs,_=load_point(folder,point,2026,'era5')
        whole=np.vstack((raw,obs))
        segments=np.lib.stride_tricks.sliding_window_view(whole[:,1:],24,axis=1)
        idx=np.isfinite(segments).all(axis=(0,2)).nonzero()[0]
        slots=segments[:,idx,:].transpose(1,0,2)
        days=np.datetime64('2026-01-01T00','h')+idx
        x=features(slots[:,:10],point['lat'],days.astype('datetime64[M]').astype(int)%12+1)
        y=truth(slots[:,10:]).astype(int)
        # One midnight case per day, regardless of how many overlapping starts are checked.
        pick=idx%24==0
        actual=summarize(*slots[pick,10:13].transpose(1,0,2))
        gfs=summarize(*np.concatenate([slots[pick,:3,:12],slots[pick,5:8,12:]],axis=2).transpose(1,0,2))
        cases=[[int(day/24),[],a,b] for day,a,b in zip(idx[pick],gfs.tolist(),actual.tolist(),strict=True)]
        for i,(kind,(feature,threshold)) in enumerate(TARGETS.items()):
            if kind not in bundle['models']:
                for case in cases:
                    case[1].append(None)
                continue
            spec=bundle['models'][kind]
            p=infer(x,spec)
            direct=x[:,feature]>=threshold-1e-8
            errors=(p-y[:,i])**2
            naive=(direct.astype(int)-y[:,i])**2
            for h in range(24):
                m=idx%24==h
                statistics[kind][h]+=[m.sum(),y[m,i].sum(),errors[m].sum(),naive[m].sum(),p[m].sum()]
            keep=(x[:,feature]>=spec['support'][0]-1e-7)&(x[:,feature]<=spec['support'][1]+1e-7)&(x[:,12]<=60)
            for case,value,allowed in zip(cases,p[pick],keep[pick],strict=True):
                case[1].append(int(round(10000*value)) if allowed else None)
        public.append({**point,'days':cases})
    if not public:
        raise ValueError('No archive coverage')
    reports={}
    for k,table in statistics.items():
        check=bundle['results'][k]
        if np.any(table[:,0]<=0) or np.any(table[:,3]<=0):
            raise ValueError('No suitable comparison')
        if (int(table[0,0])!=check['n'] or int(table[0,1])!=check['events'] or
            abs(table[0,2]/table[0,0]-check['brier'])>1e-10):
            raise ValueError('Replay does not match published evaluation')
        reports[k]=[dict(n=int(n),events=int(e),brier=err/n,direct=direct/n,skillDirect=1-err/direct,mean=mean/n)
                    for n,e,err,direct,mean in table]
    payload=dict(version=1,model=bundle['model'],sourceDigest=bundle['sourceDigest'],weightsDigest=bundle['weightsDigest'],
                 fields=list(TARGETS),start=start*1000,points=public)
    return payload,reports


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder',type=Path,default=data.DATA)
    cli.add_argument('--write',action='store_true')
    cfg=cli.parse_args()
    frozen=json.loads((data.ROOT/'public-data/weather-model.json').read_text())
    with threadpool_limits(limits=1):
        replay,results=evaluate(cfg.folder,frozen)
    for name,rows in results.items():
        a=[v['skillDirect'] for v in rows]
        print(name,sum(v['n'] for v in rows),'overlapping windows, skill range',min(a),max(a))
    if cfg.write:
        write(cfg.folder/'all-hours.json',results)
        write(data.ROOT/'public-data/weather-history.json',replay)
