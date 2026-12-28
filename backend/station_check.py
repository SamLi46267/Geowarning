"""Secondary, out-of-sample check only. Observations never train the model."""
from collections import defaultdict
from datetime import datetime, timezone
import argparse
import csv
import hashlib
import io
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

# Public airports close to reference points. Skip points >35 km from the chosen airport.
STATIONS = dict(zip(data.POINTS, (
    'ZBAA','RJTT','TIK','VABB',None,'ZYHB',None,'ORBI','MIW','ZGGG',None,'EGLL',
    'ELM','ZWWW','DNMM','MGM','ZUCK',None,'SABE','EQY','ZSSS','YSSY','UUWW',None,None,'UNV'
),strict=True))
BASE='https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?'


def query(stations):
    return BASE + urlencode(dict(station=stations, data='tmpc', year1=2026, month1=1, day1=1,
        year2=2026, month2=12, day2=1, tz='Etc/UTC', format='onlycomma', latlon='yes',
        elev='yes', missing='M', trace='T', direct='no', report_type=3), doseq=True)


def read(raw, stations):
    """Use the closest routine report within 15 min of the hour. Reject conflicting ties."""
    n = data.years(2026)[2]*24
    start = data.utc('2026-01-01')
    values = np.full((len(stations),n),np.nan,dtype=np.float32)
    delta = np.full((len(stations),n),10000)
    sites={STATIONS[p['id']]:p for p in data.points() if STATIONS[p['id']]}
    locations={}
    if not raw.endswith(b'\n'):
        raise ValueError('Interrupted station download')
    rows=csv.DictReader(io.StringIO(raw.decode()),strict=True)
    for row in rows:
        if None in row or None in row.values():
            raise ValueError('Partial METAR record')
        if row['tmpc'] in ('M','','null'):
            continue
        station=row['station']
        point=sites[station]
        lat,lon=float(row['lat']),float(row['lon'])
        km=111.2*math.hypot(point['lat']-lat,(point['lon']-lon)*math.cos(math.radians(lat)))
        if not 0<=km<=35 or locations.setdefault(station,[lat,lon,round(km,2)])[:2]!=[lat,lon]:
            raise ValueError('Station too distant or moved '+station)
        i=stations.index(station)
        at=int(datetime.strptime(row['valid'],'%Y-%m-%d %H:%M').replace(tzinfo=timezone.utc).timestamp())
        j=round((at-start)/3600)
        diff=abs(at-start-j*3600)
        c=float(row['tmpc'])
        if not (0<=j<n and diff<=900 and -95<=c<=65):
            continue
        if diff<delta[i,j]:
            values[i,j]=c
            delta[i,j]=diff
        elif diff==delta[i,j] and values[i,j]!=np.float32(c):
            values[i,j]=np.nan
    return values,locations


def batches(folder):
    selected=[s for s in STATIONS.values() if s]
    for i in range(0,len(selected),4):
        yield folder/('station-%02d.npz'%i),selected[i:i+4]


def collect(folder):
    folder.mkdir(exist_ok=True,parents=True)
    for path,stations in batches(folder):
        if path.exists():
            continue
        link=query(stations)
        with urlopen(Request(link,headers={'User-Agent':data.UA}),timeout=100) as response:
            raw=response.read(8000000)
        values,locations=read(raw,stations)
        meta=dict(url=link,created=datetime.now(timezone.utc).isoformat(),sites=locations,
                  sha256=hashlib.sha256(raw).hexdigest())
        with path.with_suffix('.tmp').open('wb') as out:
            np.savez_compressed(out,values=values,meta=json.dumps(meta))
        path.with_suffix('.tmp').replace(path)
        print(stations,np.isfinite(values).sum(1),flush=True)
        time.sleep(1)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=data.DATA)
    parser.add_argument('--fetch',action='store_true')
    cfg=parser.parse_args()
    if cfg.fetch:
        collect(cfg.folder)
