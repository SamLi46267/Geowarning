"""Opt-in public research data download. No credentials, no device coordinates.
Use a single process. Keeps local inputs and a rolling request ledger off Pages.
"""
import argparse
from datetime import date, datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'backend/data/gfs24'
# A geographically varied set of public reference points, fixed before evaluation.
POINTS = """cn:110100 world:tokyo us:OK world:mumbai us:TX cn:230100 us:IL
world:baghdad us:IA cn:440100 us:MS world:london us:NY cn:650100 world:lagos
us:AL cn:500100 us:MO world:buenos-aires us:NC
cn:310100 world:sydney world:moscow us:KS us:FL us:PA""".split()
UNSEEN = frozenset(POINTS[-6:])
YEARS = (2024, 2025, 2026)
END = '2026-11-30'
UNITS = dict(temperature_2m='°C', precipitation='mm', wind_gusts_10m='km/h',
             cape='J/kg', relative_humidity_2m='%')
LIMITS = [(-100,70), (0,1000), (0,600), (0,30000), (0,100)]
FIELDS = [f'{key}_previous_day{day}' for day in (1, 2) for key in UNITS]
OBS = list(UNITS)[:3]
UA = 'GeoWarning-research/1.0 (https://github.com/SamLi46267/Geowarning)'


def points():
    catalog = json.loads((ROOT / 'public-data/forecasts.json').read_text())['points']
    index = {p['id']: {k:p[k] for k in ('id','lat','lon','name')} for p in catalog}
    return [index[key] for key in POINTS]


def utc(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp())


def years(year):
    a = f'{year}-01-01'
    b = min(END, f'{year}-12-31')
    return a, b, (date.fromisoformat(b) - date.fromisoformat(a)).days+1


def url(point, year, kind, period=None):
    first, last, _ = period or years(year)
    pred = kind == 'gfs'
    base = 'previous-runs-api.open-meteo.com/v1/forecast' if pred else 'archive-api.open-meteo.com/v1/archive'
    return 'https://' + base + '?' + urlencode(dict(
        latitude=f"{point['lat']:.3f}", longitude=f"{point['lon']:.3f}",
        start_date=first, end_date=last, hourly=','.join(FIELDS if pred else OBS),
        models='gfs_global' if pred else 'era5', timeformat='unixtime', timezone='GMT'), safe=',')


def check(data, point, year, kind, period=None):
    first, _, days = period or years(year)
    n = days*24
    grid = [data[k] for k in ('latitude','longitude')]
    lat, lon = grid
    if (data['utc_offset_seconds'] != 0 or not -90 <= lat <= 90 or not -180 <= lon <= 180 or
            math.hypot(lat-point['lat'], (lon-point['lon'])*math.cos(math.radians(lat))) > .60):
        raise ValueError('Wrong grid or timezone')
    h = data['hourly']
    units = data['hourly_units']
    if units['time']!='unixtime' or h['time'] != list(range(utc(first),utc(first)+n*3600,3600)):
        raise ValueError('Incomplete hourly axis')
    cols = []
    for i, key in enumerate(FIELDS if kind == 'gfs' else OBS):
        if units[key] != UNITS[key.split('_previous_day')[0]] or len(h[key]) != n:
            raise ValueError('Wrong unit or length for '+key)
        lo, hi = LIMITS[i%5]
        values = np.asarray(h[key], dtype=np.float32)
        values[(values<lo) | (values>hi)] = np.nan
        cols.append(values)
    return np.array(cols), grid


def throttle(folder, units):
    # Conservative local limits. This never changes a collector's quota.
    log = folder / 'requests.jsonl'
    while True:
        now = time.time()
        usage = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []
        for window, limit in [(60,360), (3600,4300), (86400,8200)]:
            recent = [(at, n) for at,n in usage if now-at < window]
            if units + sum(n for _,n in recent) > limit:
                seconds = max(1, math.ceil(recent[0][0]+window-now+1))
                if seconds > 65:
                    raise SystemExit(f'Research budget reached. Resume in {seconds}s or later.')
                time.sleep(seconds)
                break
        else:
            with log.open('a') as f:
                f.write(json.dumps([now,units])+'\n')
            return


def file(folder, point, year, kind):
    return folder / ('%s-%d-%s.npz' % (point['id'].replace(':','-'), year, kind))


def get(folder, point, year, kind):
    dest = file(folder, point, year, kind)
    if dest.is_file():
        return
    endpoint = url(point, year, kind)
    throttle(folder, math.ceil(years(year)[2]/14)+1)
    with urlopen(Request(endpoint, headers={'User-Agent': UA}), timeout=80) as res:
        raw = res.read(5_000_000)
    data = json.loads(raw)
    matrix, grid = check(data, point, year, kind)
    if not np.isfinite(matrix).any(axis=1).all():
        raise ValueError('Missing variable')
    meta = dict(url=endpoint, sha256=hashlib.sha256(raw).hexdigest(), grid=grid,
                fetched=datetime.now(timezone.utc).isoformat(), source=kind, point=point)
    tmp = dest.with_suffix('.tmp')
    with tmp.open('wb') as out:
        np.savez_compressed(out, values=matrix, provenance=json.dumps(meta,ensure_ascii=False))
    os.replace(tmp, dest)
    print(dest.name, len(raw), 'bytes', np.isfinite(matrix).all(axis=0).sum(),'complete hours', flush=True)


def fetch(folder):
    from urllib.error import HTTPError, URLError
    folder.mkdir(parents=True,exist_ok=True)
    failures = 0
    for point in points():
        for year in YEARS:
            for kind in ('gfs','era5'):
                try:
                    get(folder,point,year,kind)
                    failures = 0
                except (HTTPError,URLError,TimeoutError) as ex:
                    print('Deferred', point['id'],year,kind,ex,flush=True)
                    failures += 1
                    if getattr(ex,'code',0) in (401,403,429) or failures>=3:
                        raise


if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder', type=Path, default=DATA)
    cli.add_argument('--fetch',action='store_true',help='Download missing annual inputs for noncommercial research')
    cfg=cli.parse_args()
    if cfg.fetch:
        fetch(cfg.folder)
    else:
        print(len(POINTS),'public places,', len(YEARS),'years ending',END,'• supply --fetch for network access')
