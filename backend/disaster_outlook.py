"""Public model guidance, isolated from the warning archives and all alert counts.

All times are UTC epoch milliseconds. Each series has its own issue/retrieval,
validity and cutoff. Fetch only fixed public reference points, never user inputs.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, urlencode
from urllib.request import urlopen, Request
import json
import math
import re
import sys
import tempfile
import time

DATA = Path(__file__).resolve().parents[1] / 'public-data/disaster-outlook.json'
HOUR = 3600000
DAY = HOUR * 24
FLOOD = 'https://flood-api.open-meteo.com/v1/flood?'
SEASON = 'https://seasonal-api.open-meteo.com/v1/seasonal?'
QUAKE = 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&producttype=oaf&orderby=time&limit=8'
RIVERS = [
    ('Wuhan', 30.55, 114.30), ('Nanjing', 32.11, 118.72), ('Tokyo', 35.71, 139.84),
    ('Dhaka', 23.62, 90.54), ('Varanasi', 25.31, 83.02), ('Bangkok', 13.74, 100.51),
    ('Cologne', 50.94, 6.97), ('Budapest', 47.5, 19.04), ('Paris', 48.86, 2.34),
    ('St. Louis', 38.63, -90.18), ('Sacramento', 38.58, -121.51), ('Montréal', 45.5, -73.52),
    ('Manaus', -3.15, -59.9), ('Rosario', -32.95, -60.61), ('Kinshasa', -4.29, 15.28),
    ('Brisbane', -27.47, 153.02)
]
CLIMATE = RIVERS + [
    ('Beijing', 39.9, 116.4), ('Shanghai', 31.23, 121.47), ('Guangzhou', 23.13, 113.27),
    ('Chengdu', 30.67, 104.07), ('Hong Kong', 22.31, 114.17), ('Taipei', 25.04, 121.56),
    ('Osaka', 34.69, 135.50), ('Seoul', 37.55, 126.98), ('Singapore', 1.35, 103.82),
    ('Manila', 14.6, 120.98), ('Jakarta', -6.21, 106.85), ('Mumbai', 19.08, 72.88),
    ('Sydney', -33.87, 151.21), ('Auckland', -36.85, 174.76), ('Dubai', 25.2, 55.27),
    ('London', 51.51, -.13), ('Berlin', 52.52, 13.4), ('Rome', 41.9, 12.5),
    ('Madrid', 40.42, -3.7), ('Istanbul', 41.01, 28.98), ('Cairo', 30.04, 31.24),
    ('Nairobi', -1.29, 36.82), ('Cape Town', -33.92, 18.42), ('Lagos', 6.52, 3.38),
    ('Mexico City', 19.43, -99.13), ('São Paulo', -23.55, -46.63), ('New York', 40.71, -74.01),
    ('Los Angeles', 34.05, -118.24), ('Miami', 25.76, -80.19), ('Seattle', 47.61, -122.33),
    ('Houston', 29.76, -95.37), ('Chicago', 41.88, -87.63)
]


def valid(v, low, high):
    return type(v) in (int, float) and low <= v <= high


def fetch(url, binary=False):
    req = Request(url, headers={'User-Agent': 'GeoWarning/1.0 (+https://geowarning.cn/)'})
    with urlopen(req, timeout=20) as response:
        data = response.read(10_000_001)
    if len(data) > 10_000_000:
        raise ValueError('response too large')
    return data if binary else json.loads(data)


def batch(url, sites, **params):
    values = fetch(url + urlencode(dict(latitude=','.join(str(r[1]) for r in sites),
                                        longitude=','.join(str(r[2]) for r in sites), **params), safe=','))
    if isinstance(values, dict):
        values = [values]
    if len(sites) != len(values):
        raise ValueError('misaligned point response')
    for (name, lat, lon), record in zip(sites, values):
        y, x = record['latitude'], record['longitude']
        if abs(y - lat) < .65 and abs(x - lon) < .65 and record.get('utc_offset_seconds') == 0:
            yield dict(name=name, lat=round(y, 4), lon=round(x, 4)), record


def monthly_p95(daily):
    """Nearest-rank seasonal threshold for the same GloFAS grid cell, 2011–2020."""
    months = [[] for _ in range(12)]
    seen = set()
    for sec, v in zip(daily['time'], daily['river_discharge']):
        dt = datetime.fromtimestamp(sec, timezone.utc)
        if 2011 <= dt.year <= 2020 and sec not in seen and valid(v, 0, 500000):
            months[dt.month - 1].append(v)
            seen.add(sec)
    if min(map(len, months)) < 278:
        raise ValueError('insufficient reference history')
    return [sorted(m)[math.ceil(.95 * len(m)) - 1] for m in months]


def river(now, previous):
    # Cache the climatology. Do not request 30 years every collection cycle.
    history = previous.get('baseline', {}).copy()
    # Historical downloads are manual and incremental. Scheduled refreshes
    # reuse the checked-in reference, never retrying large history requests.
    missing = [s for s in RIVERS if s[0] not in history]
    if '--baseline' in sys.argv and missing:
        for point, rec in batch(FLOOD, missing[:3], daily='river_discharge',
                                timeformat='unixtime', start_date='2011-01-01', end_date='2020-12-31'):
            if rec['daily_units']['river_discharge'] == 'm³/s':
                try:
                    history[point['name']] = [point['lat'], point['lon'], monthly_p95(rec['daily'])]
                except ValueError:
                    continue
    rows = []
    for point, r in batch(FLOOD, RIVERS, daily='river_discharge,river_discharge_p25,river_discharge_p75',
                          timeformat='unixtime', forecast_days=8):
        base = history.get(point['name'])
        if not base or base[:2] != [point['lat'], point['lon']]:
            history.pop(point['name'], None)
            continue
        d = r['daily']
        series = []
        if r['daily_units']['river_discharge'] != 'm³/s':
            continue
        for sec, q, a, b in zip(d['time'], d['river_discharge'], d['river_discharge_p25'], d['river_discharge_p75']):
            if now < sec * 1000 <= now + 7 * DAY and valid(q, 0, 500000):
                p95 = base[2][datetime.fromtimestamp(sec, timezone.utc).month - 1]
                band = [a, b] if valid(a, 0, 500000) and valid(b, a, 500000) else []
                series.append([sec*1000, q, p95, *band])
        if series:
            rows.append(dict(point, series=series))
    return dict(baseline=history, rows=rows, until=now+36*HOUR)


def drought(now, previous):
    rows = []
    for point, r in batch(SEASON, CLIMATE, weekly='precipitation_anomaly', models='ecmwf_ec46'):
        d = r['weekly']
        if r['weekly_units']['precipitation_anomaly'] != 'mm':
            continue
        series = []
        for date, anomaly in zip(d['time'], d['precipitation_anomaly']):
            at = int(datetime.fromisoformat(date).replace(tzinfo=timezone.utc).timestamp()*1000)
            if now < at <= now + 28 * DAY and valid(anomaly, -5000, 5000):
                series.append([at, anomaly])
        if len(series) == 4 and all(y[0]-x[0] == 7*DAY for x, y in zip(series, series[1:])):
            rows.append(dict(point, series=series))
    return dict(rows=rows, until=now+3*DAY)


def usgs(url):
    if urlsplit(url).netloc != 'earthquake.usgs.gov' or not url.startswith('https://'):
        raise ValueError('unexpected product host')
    return fetch(url)


def aftershock(q, now):
    if not re.fullmatch(r'[A-Za-z0-9_-]+', q['id']):
        return
    lon, lat = q['geometry']['coordinates'][:2]
    if not valid(lat, -90, 90) or not valid(lon, -180, 180):
        return
    props = q['properties']
    product = usgs(props['detail'])['properties']['products']['oaf'][0]
    if product['status'] != 'UPDATE':
        return
    oaf = usgs(product['contents']['forecast.json']['url'])
    issued, expires = oaf['creationTime'], oaf['expireTime']
    if not 0 < issued <= now < expires:
        return
    series = []
    for f in oaf['forecast']:
        if f['timeEnd'] <= now or f['timeStart'] >= f['timeEnd']:
            continue
        for b in f['bins']:
            if b['magnitude'] == 3 and valid(b['probability'], 0, 1):
                series.append([f['timeStart'], b['probability'], f['timeEnd']])
                break
    if series:
        return dict(name=props['place'] or q['id'], lat=lat, lon=lon, id=q['id'],
                    issued=issued, until=expires, series=series)


def quake(now, previous):
    rows = []
    for q in fetch(QUAKE)['features'][:8]:
        try:
            value = aftershock(q, now)
            if value:
                rows.append(value)
        except (OSError, ValueError, TypeError, IndexError, KeyError):
            continue
    return dict(rows=rows, until=now+12*HOUR)


def track(issue, periods, lat, lon, sig, speed):
    # WMO BUFR 3-16-082 and ecCodes bufr_read_tropical_cyclone. The paired
    # positions are the centre and the maximum wind, not consecutive positions.
    series = []
    for i, hours in enumerate(periods, start=1):
        pos = i*2 + 1
        if not 0 < hours <= 120 or sig[pos] != 1 or sig[pos+1] != 3:
            continue
        y, x, ms = float(lat[pos]), float(lon[pos]), float(speed[i])
        if valid(y, -90, 90) and valid(x, -180, 180) and valid(ms, 0, 160):
            series.append([issue+int(hours)*HOUR, round(ms*3.6), round(y, 2), round(x, 2)])
    return series


def cyclone(now, previous):
    import eccodes as ec
    # Only one deterministic trajectory per candidate. Avoid treating ensemble
    # members or overlapping tracker identifiers as separate active disasters.
    latest = (now-7*HOUR) // (12*HOUR) * (12*HOUR)
    for issue in [latest, latest-12*HOUR]:
        date = datetime.fromtimestamp(issue/1000, timezone.utc)
        url = date.strftime('https://data.ecmwf.int/forecasts/%Y%m%d/%Hz/ifs/0p25/oper/%Y%m%d%H0000-360h-oper-tf.bufr')
        try:
            raw = fetch(url, True)
            if raw.startswith(b'BUFR') and raw.rstrip().endswith(b'7777'):
                break
        except OSError:
            pass
    else:
        raise ValueError('no recent cycle')
    rows = []
    seen = set()
    with tempfile.TemporaryFile() as f:
        f.write(raw)
        f.seek(0)
        while msg := ec.codes_bufr_new_from_file(f):
            try:
                ec.codes_set(msg, 'unpack', 1)
                get = lambda k: ec.codes_get(msg, k)
                array = lambda k: ec.codes_get_array(msg, k)
                if get('numberOfSubsets') != 1 or any(get(k) != getattr(date, k) for k in ('year','month','day','hour')):
                    continue
                name = get('stormIdentifier').strip()
                if not re.fullmatch('[0-9A-Z]{2,6}', name):
                    continue
                values = track(issue, *map(array, ['timePeriod', 'latitude', 'longitude',
                                                   'meteorologicalAttributeSignificance', 'windSpeedAt10M']))
                values = [v for v in values if v[0] > now]
                if not values or tuple(values[0]) in seen:
                    continue
                seen.add(tuple(values[0]))
                rows.append(dict(name=name, lat=values[0][2], lon=values[0][3], series=values,
                                 issued=issue, until=values[-1][0]))
            except (ec.CodesInternalError, IndexError, ValueError):
                continue
            finally:
                ec.codes_release(msg)
    return dict(rows=rows, until=issue+36*HOUR)


def collect(now, old, sources):
    data = dict(version=1, feeds=old.get('feeds', {}).copy())
    def run(key):
        prev = data['feeds'].get(key, {})
        if prev.get('checked', 0) >= now or (key == 'drought' and now-prev.get('checked', 0) < 20*HOUR):
            return
        try:
            value = sources[key](now, prev)
            if not value['rows'] or value['until'] <= now:
                raise ValueError('no usable outlook')
            json.dumps(value, allow_nan=False)
            return dict(value, checked=now)
        except Exception as err:
            print(key, type(err).__name__, 'unavailable, retaining original timestamps')
    with ThreadPoolExecutor(4) as pool:
        for key, result in zip(sources, pool.map(run, sources)):
            if result:
                data['feeds'][key] = result
    return data


if __name__ == '__main__':
    old = json.loads(DATA.read_text()) if DATA.exists() else {}
    data = collect(int(time.time()*1000), old, dict(river=river, drought=drought, cyclone=cyclone, quake=quake))
    print('Reference locations / tracks:', {k: len(v['rows']) for k,v in data['feeds'].items()})
    if not data['feeds']:
        raise SystemExit(1)
    if old != data:
        dest = DATA.with_suffix('.json.pending')
        dest.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n')
        dest.replace(DATA)
