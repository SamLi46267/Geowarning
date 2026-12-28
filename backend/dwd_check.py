"""Independent geographic test of frozen GFS probabilities against DWD precipitation and gusts.
Uses Deutscher Wetterdienst CDC-OpenData, CC BY 4.0. Recent QC may still be updated.
"""
import argparse
import csv
from datetime import datetime,timezone
import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request,urlopen
import zipfile

import numpy as np
if __package__:
    from .weather_model import data, features, load_point, write, interval
    from .weather_audit import infer, compare
else:
    from weather_model import data, features, load_point, write, interval
    from weather_audit import infer, compare

# Nearest stations with both RR and FX series to 12 predetermined city centers.
# Frozen before scoring. Use the gauge coordinates themselves for GFS retrieval.
SITES="""01975 53.6332 9.9881 Hamburg
00691 53.0451 8.7981 Bremen
00433 52.4676 13.4020 Berlin
01303 51.4041 6.9677 Essen
07341 50.0900 8.7862 Offenbach
03379 48.1632 11.5429 Munich
02667 50.8645 7.1575 Cologne
04928 48.8281 9.2000 Stuttgart
02928 51.3151 12.4462 Leipzig
02014 52.4644 9.6779 Hannover
04271 54.1803 12.0808 Rostock
01048 51.1278 13.7543 Dresden"""
PATH='https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/'
SERIES={'RR':('precipitation','R1',1.),'FX':('extreme_wind','FX_911',3.6)}
YEAR=2026


def sites():
    for row in SITES.splitlines():
        key,lat,lon,city=row.split()
        yield dict(id='de:'+key,lat=float(lat),lon=float(lon),name=city)


def station_rows(content,code,key,year=YEAR):
    _,field,factor=SERIES[code]
    rows=csv.reader(io.StringIO(content),delimiter=';')
    names=[k.strip() for k in next(rows)]
    columns=[names.index(k) for k in ('STATIONS_ID','MESS_DATUM','QN_8',field,'eor')]
    n=data.years(year)[2]*24
    values=np.full(n,np.nan,dtype=np.float32)
    levels=np.zeros(n,dtype=np.uint8)
    seen=set()
    origin=datetime(year,1,1)
    for row in rows:
        if not row:
            continue
        site,stamp,q,v,end=[row[i].strip() for i in columns]
        if not stamp.startswith(str(year)):
            continue
        if end!='eor' or int(site)!=int(key) or len(stamp)!=10:
            raise ValueError('Wrong station or truncated observation')
        slot=int((datetime.strptime(stamp,'%Y%m%d%H')-origin).total_seconds()/3600)
        if not 0<=slot<n:
            continue
        if slot in seen:
            raise ValueError('Duplicate DWD hour')
        seen.add(slot)
        # QN 3 means automatic checks, QN 10 finalized. Reject untested or incomplete records.
        if int(q) in (3,10) and 0<=float(v)*factor<600:
            levels[slot]=int(q)
            values[slot]=round(float(v)*factor,3)
    return values,levels


def collect(folder):
    folder.mkdir(parents=True,exist_ok=True)
    for p in sites():
        key=p['id'][3:]
        for code,(series,field,factor) in SERIES.items():
            dest=folder/f'dwd-{key}-{code}.npz'
            if dest.exists():
                continue
            link=PATH+series+f'/recent/stundenwerte_{code}_{key}_akt.zip'
            with urlopen(Request(link,headers={'User-Agent':data.UA}),timeout=45) as res:
                raw=res.read(3000000)
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                def load(prefix):
                    name,=[k for k in z.namelist() if k.startswith(prefix) and k.endswith('.txt')]
                    if z.getinfo(name).file_size>3_000_000:
                        raise ValueError('Unexpected DWD table size')
                    return z.read(name).decode('latin1')
                info=load('Metadaten_Parameter')
                if not any(';'+field+';' in line and 'UTC' in line for line in info.splitlines()):
                    raise ValueError('Unconfirmed observation times')
                values,levels=station_rows(load('produkt_'),code,key)
            meta=dict(url=link,sha256=hashlib.sha256(raw).hexdigest(),point=p,
                      retrieved=datetime.now(timezone.utc).isoformat(),variable=field,scale=factor)
            with dest.with_suffix('.tmp').open('wb') as f:
                np.savez_compressed(f,values=values,levels=levels,source=json.dumps(meta))
            dest.with_suffix('.tmp').replace(dest)
            print(key,code,int(np.isfinite(values).sum()),'usable hours',flush=True)


def validate(folder,bundle):
    cases={'precip':[],'gust':[]}
    for p in sites():
        key=p['id'][3:]
        forecasts,_=load_point(folder,p,YEAR,'gfs')
        for name,code in zip(cases,SERIES,strict=True):
            with np.load(folder/f'dwd-{key}-{code}.npz',allow_pickle=False) as f:
                vals=f['values'].astype(float).round(3)
                if json.loads(str(f['source']))['point']!=p:
                    raise ValueError('Unmatched DWD metadata')
            for i in range(0,len(vals)-24,24):
                obs=vals[i+1:i+25]
                raw=forecasts[:,i+1:i+25]
                if not (np.isfinite(obs).all() and np.isfinite(raw).all()):
                    continue
                month=datetime.fromtimestamp(data.utc('2026-01-01')+i*3600,timezone.utc).month
                x=features(raw[None],p['lat'],np.array([month]))[0]
                label=round(obs.sum(),3)>=25 if code=='RR' else obs.max()>=60
                cases[name].append((key,i//24,x,int(label)))
    report={}
    for name,rows in cases.items():
        x=np.array([r[2] for r in rows])
        y=np.array([r[3] for r in rows])
        date=np.array([r[1] for r in rows])
        pred=infer(x,bundle['models'][name])
        direct=(x[:,0]>=np.log1p(25)-1e-8 if name=='precip' else x[:,1]>=60).astype(float)
        m=compare(y,pred,direct)
        m.update(skillDirectCI=interval(date,y,pred,direct),sites=len(set(r[0] for r in rows)))
        report[name]=m
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=data.DATA)
    parser.add_argument('--fetch-stations',action='store_true')
    parser.add_argument('--fetch-gfs',action='store_true')
    parser.add_argument('--score',action='store_true')
    args=parser.parse_args()
    if args.fetch_stations:
        collect(args.folder)
    if args.fetch_gfs:
        for point in sites():
            data.get(args.folder,point,YEAR,'gfs')
    if args.score:
        summary=validate(args.folder,json.loads((data.ROOT/'public-data/weather-model.json').read_text()))
        print(summary)
        write(args.folder/'dwd-check.json',summary)
