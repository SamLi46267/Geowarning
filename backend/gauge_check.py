"""Check precipitation against quality-flagged, explicit 24-hour gauge totals.
Retain no negative examples inferred from silence. This is a diagnostic, never training.
"""
from collections import Counter,defaultdict
from datetime import datetime,timezone
import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
from urllib.request import Request,urlopen

import numpy as np

if __package__:
    from .weather_model import data, features, load_point, write
    from .weather_audit import infer, compare
else:
    from weather_model import data, features, load_point, write
    from weather_audit import infer, compare

STATIONS={'cn:230100':'CHM00050953','world:mumbai':'INM00043057','cn:650100':'CHM00051463',
          'world:london':'UKM00003770','world:lagos':'NIM00065203','world:buenos-aires':'ARM00087569',
          'cn:310100':'CHM00058362','world:london-airport':'UKI0000EGLL'}
BASE='https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/'


def read(raw,point,key):
    if not raw.endswith(b'\n'):
        raise ValueError('Truncated hourly records')
    rows=csv.reader(io.StringIO(raw.decode('utf-8-sig')),delimiter='|',strict=True)
    columns=next(rows)
    indices=[columns.index(k) for k in ['STATION','DATE','LATITUDE','LONGITUDE',
              'precipitation_24_hour','precipitation_24_hour_Quality_Code']]
    grouped=defaultdict(set)
    codes=Counter()
    for row in rows:
        if len(row)!=len(columns):
            raise ValueError('Incomplete observation row')
        station,stamp,lat,lon,total,quality=(row[i] for i in indices)
        if not total:
            continue
        codes[quality]+=1
        if quality not in ('1','5'):
            continue
        if key!=station:
            raise ValueError('Unexpected station')
        lat,lon=float(lat),float(lon)
        km=111.2*math.hypot(lat-point['lat'],(lon-point['lon'])*math.cos(math.radians(lat)))
        if not 0<=km<=35:
            raise ValueError('Unmatched station')
        moment=datetime.fromisoformat(stamp)
        if moment.minute or moment.second or not 0<=float(total)<=2000:
            continue
        j=(data.utc(stamp)-data.utc('2026-01-01'))//3600
        if 24<=j<data.years(2026)[2]*24:
            grouped[j].add(float(total))
    values={j:list(s)[0] for j,s in grouped.items() if len(s)==1}
    hours=Counter(j%24 for j in values)
    # Fix one daily reporting time by coverage alone, with a deterministic tie break.
    selected=min(hours,key=lambda h:(-hours[h],h)) if hours else None
    return dict(station=key,hour=selected,observations={int(j):v for j,v in values.items() if j%24==selected},
                hours=dict(hours),codes=dict(codes),sha256=hashlib.sha256(raw).hexdigest())


def download(folder):
    for point,key in stations():
        path=folder/('gauge-'+key+'.json')
        if path.exists():
            continue
        url=BASE+'GHCNh_'+key+'_2026.psv'
        with urlopen(Request(url,headers={'User-Agent':data.UA}),timeout=90) as res:
            raw=res.read(55_000_000)
            if len(raw)==55_000_000:
                raise ValueError('Gauge archive too large')
        result=read(raw,point,key)
        result.update(url=url,retrieved=datetime.now(timezone.utc).isoformat())
        print(key,result['hour'],len(result['observations']),result['codes'],flush=True)
        write(path,result)


def stations():
    for point in data.points():
        for location,key in STATIONS.items():
            if location.removesuffix('-airport')==point['id']:
                yield point,key


def assess(folder,bundle):
    cases=[]
    for point,key in stations():
        station=json.loads((folder/('gauge-'+key+'.json')).read_text())
        if station['station']!=key or len(station['observations'])<250:
            continue
        z,_=load_point(folder,point,2026,'gfs')
        for slot,total in station['observations'].items():
            i=int(slot)-24
            v=z[:,i+1:i+25]
            if v.shape!=(10,24) or not np.isfinite(v).all():
                continue
            month=datetime.fromtimestamp(data.utc('2026-01-01')+i*3600,timezone.utc).month
            x=features(v[None],point['lat'],np.array([month]))[0]
            cases.append((key,x,total>=25))
    result={}
    for k in ['combined',*sorted(set(v[0] for v in cases))]:
        subset=[c for c in cases if k=='combined' or c[0]==k]
        if not subset:
            continue
        x=np.array([v[1] for v in subset])
        y=np.array([int(v[2]) for v in subset])
        p=infer(x,bundle['models']['precip'])
        result[k]=compare(y,p,x[:,0]>=math.log1p(25)-1e-8)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=data.DATA)
    parser.add_argument('--fetch',action='store_true')
    cfg=parser.parse_args()
    if cfg.fetch:
        download(cfg.folder)
    metrics=assess(cfg.folder,json.loads((data.ROOT/'public-data/weather-model.json').read_text()))
    write(cfg.folder/'gauge-check.json',metrics)
    print(metrics)
