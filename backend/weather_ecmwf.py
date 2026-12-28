"""Read ECMWF Open Data probability products for public reference points.

Optional operator command. Requires eccodes. Downloads one index and one
GRIB message per model, never the full global distribution files.
"""
import argparse
from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MODELS = ('aifs-ens','ifs')
BUCKET = 'https://storage.googleapis.com/ecmwf-open-data/'
PRODUCT = 'tpg25'


def window(now):
    """Most recent 12 UTC boundary with a 12 h lead from the previous cycle."""
    start = now.replace(hour=12*(now.hour//12),minute=0,second=0,microsecond=0)
    return start-timedelta(hours=12),start


def message_range(rows, model, cycle):
    # Index fragments can restart their offsets. Messages are packed consecutively.
    hits = []
    offset = 0
    for row in rows:
        size = row['_length']
        if type(size)!=int or size<16 or size>20_000_000:
            raise ValueError('Invalid GRIB index')
        if (row['param']==PRODUCT and row['step']=='12-36' and row.get('model','ifs')==model
                and row['class']==('od' if model=='ifs' else 'ai')
                and row['date']==cycle.strftime('%Y%m%d') and row['time']==cycle.strftime('%H%M')
                and row['type']=='ep' and row['stream']=='enfo' and row['levtype']=='sfc'):
            hits.append((offset,offset+size-1))
        offset += size
    if len(hits)!=1:
        raise ValueError('Ambiguous probability product')
    return hits[0]


def read(model,cycle):
    base = BUCKET+f'{cycle:%Y%m%d}/{cycle:%H}z/{model}/0p25/enfo/{cycle:%Y%m%d%H}0000-240h-enfo-ep'
    with urlopen(base+'.index',timeout=25) as response:
        rows = [json.loads(line) for line in response.read(2_000_000).splitlines()]
    begin,end = message_range(rows,model,cycle)
    request = Request(base+'.grib2',headers={'Range':f'bytes={begin}-{end}'})
    with urlopen(request,timeout=25) as response:
        if response.status!=206 or not response.headers.get('Content-Range','').startswith(f'bytes {begin}-{end}/'):
            raise ValueError('GRIB subset unavailable')
        content = response.read(end-begin+2)
        if (len(content)!=end-begin+1 or content[:4]!=b'GRIB' or content[-4:]!=b'7777'
                or int.from_bytes(content[8:16],'big')!=len(content)):
            raise ValueError('Incomplete GRIB message')
    return content


def decode(model,cycle,points,check=False):
    import eccodes as ec
    g = ec.codes_new_from_message(read(model,cycle))
    try:
        keys = ['shortName','paramId','units','dataDate','dataTime','startStep','endStep',
                'stepUnits','gridType','Ni','Nj','numberOfMissing']
        meta = {key:ec.codes_get(g,key) for key in keys}
        if check:
            print(model,meta)
            return []
        if (meta['shortName']!=PRODUCT or meta['paramId']!=131098 or meta['units']!='%' or
                meta['dataDate']!=int(cycle.strftime('%Y%m%d')) or meta['dataTime']!=cycle.hour*100 or
                int(meta['startStep'])!=12 or int(meta['endStep'])!=36 or meta['stepUnits']!=1 or
                meta['gridType']!='regular_ll' or (meta['Ni'],meta['Nj'])!=(1440,721) or meta['numberOfMissing']):
            raise ValueError('Wrong ECMWF field, grid or period')
        results = []
        for p in points:
            nearest = ec.codes_grib_find_nearest(g,p['lat'],p['lon'])[0]
            prob = nearest.value
            if not (math.isfinite(prob) and 0<=prob<=100 and 0<=nearest.distance<=21):
                raise ValueError('Invalid probability or grid distance')
            results.append([round(nearest.lat,4),round((nearest.lon+180)%360-180,4),round(prob,4)])
        return results
    finally:
        ec.codes_release(g)


def fetch(check):
    now = datetime.now(timezone.utc)
    cycle,start = window(now)
    points = json.loads((ROOT/'public-data/forecasts.json').read_text())['points']
    if len({p['id'] for p in points})!=len(points) or not 1<=len(points)<=250:
        raise ValueError('Unexpected public reference points')
    values = [decode(model,cycle,points,check) for model in MODELS]
    if check:
        return
    at = datetime.now(timezone.utc)
    if window(at)!=(cycle,start):
        raise ValueError('UTC cycle changed during extraction')
    rows = []
    for p,a,b in zip(points,*values,strict=True):
        if a[:2]!=b[:2]:
            raise ValueError('Ensemble probability grid mismatch')
        rows.append(dict(id=p['id'],lat=p['lat'],lon=p['lon'],grid=a[:2],percent=[a[2],b[2]]))
    doc = dict(version=1,product=PRODUCT,models=list(MODELS),cycle=int(cycle.timestamp()*1000),
               start=int(start.timestamp()*1000),at=int(at.timestamp()*1000),points=rows)
    path = ROOT/'public-data/weather-ecmwf.json'
    if path.exists() and json.loads(path.read_text())['cycle']>=doc['cycle']:
        raise ValueError('Keeping newer or matching ECMWF cycle')
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(doc,separators=(',',':'),allow_nan=False)+'\n')
    tmp.replace(path)
    print('ECMWF',cycle,start,len(rows),[r for r in rows if r['id']=='us:NC'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--fetch',action='store_true')
    group.add_argument('--check',action='store_true')
    fetch(parser.parse_args().check)
