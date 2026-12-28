"""Independent research labels. No inferred active warnings or CAP feed replacement."""
import argparse
from calendar import monthrange
from collections import defaultdict
import csv
from datetime import date, datetime, timedelta, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen

if __package__:
    from .weather_data import ROOT, END, YEARS, UA
else:
    from weather_data import ROOT, END, YEARS, UA

FOLDER = ROOT / 'backend/data/issued24'
EVENTS = ('SV','FF','TO')


def endpoint(start, end):
    return ('https://mesonet.agron.iastate.edu/cgi-bin/request/gis/watchwarn.py?accept=csv'
            f'&sts={start}T00:00Z&ets={end}T00:00Z&limitps=1&phenomena=FF,SV,TO&significance=W,W,W')


def aggregate(raw, start, end):
    # Product polygons have the NEW action. County rows carry the most recent
    # action and can say CAN/EXP, so use them only to locate the original ID.
    if not raw.endswith(b'\n'):
        raise ValueError('Incomplete response')
    rows = csv.DictReader(io.StringIO(raw.decode('utf-8-sig')), strict=True)
    new = {}
    states = defaultdict(set)
    gaps = set()
    count = 0
    for row in rows:
        if None in row or None in row.values():
            raise ValueError('Incomplete product')
        count += 1
        stamp = datetime.strptime(row['utc_prodissue'], '%Y-%m-%d %H:%M')
        day = stamp.date()
        if not start <= day < end:
            continue
        kind = row['phenomena']
        key = row['product_id']
        if (not key or kind not in EVENTS or row['significance'] != 'W'
                or not key.startswith(stamp.strftime('%Y%m%d%H%M-'))):
            gaps.add(day)
            continue
        if row['gtype'] == 'P' and row['status'] == 'NEW':
            if new.setdefault(key, (stamp,kind)) != (stamp,kind):
                gaps.add(day)
        elif row['gtype'] == 'C':
            if not re.fullmatch('[A-Z]{2}C[0-9]{3}',row['ugc']):
                gaps.add(day)
            else:
                states[key].add(row['ugc'][:2])
        else:
            gaps.add(day)
    if not new or not count:
        raise ValueError('Empty IEM response')
    for key in set(states) ^ set(new):
        gaps.add(datetime.strptime(key[:8], '%Y%m%d').date())
    dates = defaultdict(lambda:defaultdict(set))
    for key,(at,kind) in new.items():
        if at.date() in gaps:
            continue
        for state in states[key]:
            dates[at.date().isoformat()][kind].add(state)
    # No report anywhere is insufficient evidence of archive activity. This
    # target is presence in the IEM export on observed days, not verified absence.
    labels={d:{k:sorted(v) for k,v in entry.items()} for d,entry in dates.items()}
    return dict(start=start.isoformat(),end=end.isoformat(),days=labels, rows=count,
                products=len(new),unmatchedDays=sorted(map(str,gaps)),sha256=hashlib.sha256(raw).hexdigest())


def months():
    for year in YEARS:
        for month in range(1,13):
            first = date(year,month,1)
            if str(first) > END:
                return
            yield first, first + timedelta(days=monthrange(year,month)[1])


def collect(folder):
    folder.mkdir(exist_ok=True,parents=True)
    errors=0
    for first,last in months():
        path = folder / (first.strftime('%Y-%m')+'.json')
        if path.exists():
            continue
        url=endpoint(first,last)
        try:
            with urlopen(Request(url,headers={'User-Agent':UA}), timeout=65) as f:
                raw=f.read(30_000_000)
            result=aggregate(raw, first, last)
        except (OSError,ValueError,csv.Error) as e:
            print(first,'deferred',e,flush=True)
            errors+=1
            if errors>=3 or getattr(e,'code',0) in (401,403,429):
                raise
            time.sleep(3)
            continue
        errors=0
        result.update(url=url, retrieved=datetime.now(timezone.utc).isoformat())
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(result,sort_keys=True,separators=(',',':'))+'\n')
        os.replace(tmp,path)
        print(first, result['rows'], 'rows',result['products'],'products',len(result['days']),
              'active days',len(result['unmatchedDays']),'gaps',flush=True)
        time.sleep(1)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder',type=Path,default=FOLDER)
    cli.add_argument('--fetch',action='store_true')
    cfg=cli.parse_args()
    if cfg.fetch:
        collect(cfg.folder)
    else:
        print('Supply --fetch to query IEM. No publication or official feed changes.')
