"""Acquire matched earlier-run forecasts for offline fitting. No automatic downloads."""
import argparse
from datetime import date, datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np

if __package__:
    from . import weather_data as data
else:
    import weather_data as data

MODELS = {
    'aifs': 'ecmwf_aifs025_single',
    'aifsEns': 'ecmwf_aifs025_ensemble_mean',
    'ifs': 'ecmwf_ifs025',
    'wn2': 'google_weathernext2_ensemble_mean',
    'icon': 'icon_global',
    'gem': 'gem_global',
    'cma': 'cma_grapes_global',
}
GUST = ('icon','gem','cma')
WINTER = ('aifs','ifs','icon','gem')
PERIODS = {'main': ('2026-06-02','2026-11-30'), 'winter': ('2026-01-01','2026-02-11')}
CACHE = data.DATA/'multi'
ENDPOINT = 'https://previous-runs-api.open-meteo.com/v1/forecast?'
VARS = ('temperature_2m','precipitation','wind_gusts_10m')


def fields(key):
    return VARS if key in GUST else VARS[:2]


def params(points, key, period):
    first,last = PERIODS[period]
    return ENDPOINT + urlencode(dict(
        latitude=','.join(f"{p['lat']:.3f}" for p in points),
        longitude=','.join(f"{p['lon']:.3f}" for p in points),
        models=MODELS[key],timezone='GMT',timeformat='unixtime',
        hourly=','.join(f'{v}_previous_day{d}' for d in (1,2) for v in fields(key)),
        start_date=first,end_date=last),safe=',')


def days(period):
    a,b = map(date.fromisoformat, PERIODS[period])
    return (b-a).days+1


def reduce_response(r, point, key, first, length):
    lat,lon = r['latitude'],r['longitude']
    delta=abs(lon-point['lon'])
    dist=math.hypot(lat-point['lat'],min(delta,360-delta)*math.cos(math.radians(lat)))
    if not (-90<=lat<=90 and -180<=lon<=180 and dist<=.60 and r['utc_offset_seconds']==0):
        raise ValueError('Unmatched location or timezone')
    h,u = r['hourly'],r['hourly_units']
    if u['time']!='unixtime' or h['time']!=list(range(first,first+length*3600,3600)):
        raise ValueError('Misaligned valid hours')
    slots=np.arange(0,length-24,6)
    summaries=[]
    for j,var in enumerate(fields(key)):
        both=[]
        for d in (1,2):
            name=f'{var}_previous_day{d}'
            if u[name]!=data.UNITS[var] or len(h[name])!=length:
                raise ValueError('Incompatible unit or truncated values')
            values=np.array([v if type(v) in (int,float) else np.nan for v in h[name]],dtype=float)
            lo,hi=data.LIMITS[j]
            values[(values<lo)|(values>hi)]=np.nan
            offset=0 if d==1 else 12
            both.append(np.lib.stride_tricks.sliding_window_view(values,12)[slots+1+offset])
        row=np.concatenate(both,axis=1)
        if j==0:
            summaries.extend([row.max(1),row.min(1)])
        elif j==1:
            summaries.append(np.round(row.sum(1),4))
        else:
            summaries.append(row.max(1))
    if key not in GUST:
        summaries.append(np.full(len(slots),np.nan))
    # Correct order is precipitation, gusts, high temperature, low temperature.
    return np.array(summaries)[[2,3,0,1]].T.astype(np.float32),[lat,lon]


def path(folder, point, key, period):
    return folder/(point['id'].replace(':','-')+'-'+key+'-'+period+'.npz')


def ingest(points,key,period,folder):
    url = params(points,key,period)
    data.throttle(data.DATA, (math.ceil(days(period)/14)+1)*len(points))
    with urlopen(Request(url,headers={'User-Agent':data.UA}),timeout=40) as response:
        if response.status!=200:
            raise ValueError('Unexpected status')
        payload=response.read(5_000_000)
    raw=json.loads(payload)
    rows=raw if isinstance(raw,list) else [raw]
    if len(rows)!=len(points) or any(row.get('location_id',0)!=i for i,row in enumerate(rows)):
        raise ValueError('Incomplete or reordered location batch')
    sha=hashlib.sha256(payload).hexdigest()
    for i,p in enumerate(points):
        values,grid=reduce_response(rows[i],p,key,data.utc(PERIODS[period][0]),days(period)*24)
        meta=dict(point=p,model=MODELS[key],period=PERIODS[period],grid=grid,url=url,index=i,
                  sha256=sha,received=datetime.now(timezone.utc).isoformat())
        dest=path(folder,p,key,period)
        if dest.exists():
            raise ValueError('Research input already exists')
        with dest.with_suffix('.tmp').open('wb') as fp:
            np.savez_compressed(fp,meta=json.dumps(meta),values=values)
        dest.with_suffix('.tmp').replace(dest)
        print(period,key,p['id'],np.isfinite(values).sum(0).tolist(),flush=True)


def load(folder, point, key, period):
    with np.load(path(folder,point,key,period),allow_pickle=False) as f:
        meta=json.loads(str(f['meta']))
        x=f['values'].astype(float).round(4)
    if (meta['point']!=point or meta['model']!=MODELS[key] or meta['period']!=list(PERIODS[period])
        or not meta['url'].startswith(ENDPOINT) or len(meta['sha256'])!=64 or
        x.shape!=((days(period)-1)*4,4)):
        raise ValueError('Inconsistent weather archive')
    return x,meta


def fetch(folder=CACHE):
    folder.mkdir(exist_ok=True,parents=True)
    for period,models in [('main',MODELS),('winter',WINTER)]:
        for k in models:
            pending=[p for p in data.points() if not path(folder,p,k,period).exists()]
            for i in range(0,len(pending),3):
                ingest(pending[i:i+3],k,period,folder)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--fetch',action='store_true',help='Reserve research budget before every batch')
    if cli.parse_args().fetch:
        fetch()
