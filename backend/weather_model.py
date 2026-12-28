"""Train and evaluate GeoWarning's 24 h weather screening models offline.
No live forecasts are necessary for training. See docs/weather-evaluation.md.
"""
from collections import defaultdict
from datetime import datetime, timezone
import argparse
import hashlib
import json
import math
import os
from pathlib import Path

import numpy as np
from scipy.special import expit
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

if __package__:
    from . import issued_archive as issued
    from . import weather_data as data
else:
    import issued_archive as issued
    import weather_data as data

VERSION = 'gfs-grid-24h-v1'
FEATURES = ('logTotal', 'peakGust', 'high', 'negativeLow', 'logPeakPrecip', 'logSixHour',
            'wetHours', 'meanGust', 'logCape', 'humidity', 'lowHumidity', 'logCapeGust',
            'absoluteLatitude', 'season', 'runPrecip', 'runGust', 'runTemperature')
# All transformed primary predictors increase in the direction of the event.
TARGETS = {'precip':(0,math.log1p(25)), 'gust':(1,60), 'heat':(2,35), 'cold':(3,10)}
PROXIES = {'SV':11,'FF':0,'TO':11}
PRIMARY = {**{k:v[0] for k,v in TARGETS.items()},**PROXIES}
BENCHMARK = {'precip':25,'gust':60,'heat':35,'cold':-10}
CANDIDATES = ('single','logistic','trees','blend')
ROUND = 9


def features(raw, latitude, months):
    """[windows, 10 variables, 24 hours]. Keep prior forecast vintages apart."""
    if raw.ndim != 3 or raw.shape[1:] != (10,24) or not np.isfinite(raw).all():
        raise ValueError('Incomplete weather features')
    if not -90 <= latitude <= 90:
        raise ValueError('Unknown latitude')
    # At h=12 the 24-hour vintage ends 12 hours before the start.
    # At h=24 the 48-hour vintage ends a full day before the start.
    a,b = raw[:,:5,:12], raw[:,5:,:12]
    t,precip,gust,cape,rh = np.concatenate((a,raw[:,5:,12:]),axis=2).transpose(1,0,2)
    wet6 = np.lib.stride_tricks.sliding_window_view(precip,6,axis=1).sum(2).max(1)
    # Canonicalize before fitting. JS and NumPy may use a different summation
    # order; sub-ULP noise must not become a tree split between identical values.
    return np.column_stack((
        np.log1p(precip.sum(1)), gust.max(1), t.max(1), -t.min(1),
        np.log1p(precip.max(1)), np.log1p(wet6), (precip>=.1).sum(1),
        gust.mean(1), np.log1p(cape.max(1)), rh.mean(1), rh.min(1), np.log1p((cape*gust).max(1)),
        np.full(len(t),abs(latitude)), np.cos((months-7)*math.pi/6)*np.sign(latitude),
        np.abs(np.log1p(a[:,1].sum(1))-np.log1p(b[:,1].sum(1))),
        np.abs(a[:,2].max(1)-b[:,2].max(1)), np.abs(a[:,0]-b[:,0]).mean(1))).round(ROUND)


def truth(raw):
    if raw.ndim!=3 or raw.shape[1:]!=(3,24) or not np.isfinite(raw).all():
        raise ValueError('Incomplete analysis')
    # Avoid a machine-rounding change of label on the threshold itself.
    t,p,g = raw.transpose(1,0,2)
    return np.column_stack((p.sum(1).round(4)>=25, g.max(1)>=60, t.max(1)>=35, t.min(1)<=-10))


def load_archive(folder):
    labels = {}
    info = dict(products=0, rows=0, matchedDays=0, unmatchedDays=0, manifests=[])
    for first, last in issued.months():
        m = json.loads((folder / (first.strftime('%Y-%m')+'.json')).read_text())
        if (m['start'] != str(first) or m['end'] != str(last) or
                m['url'] != issued.endpoint(first,last) or not m['products']):
            raise ValueError('Wrong warning period')
        for day, flags in m['days'].items():
            if not str(first)<=day<str(last) or day in m['unmatchedDays'] or not flags or day in labels:
                raise ValueError('Ambiguous warning date')
            if not set(flags).issubset(PROXIES) or any(not states for states in flags.values()):
                raise ValueError('Unmapped warning')
            labels[day] = flags
        for key in ('products','rows'):
            info[key]+=m[key]
        info['unmatchedDays']+=len(m['unmatchedDays'])
        info['manifests'].append({k:m[k] for k in ('start','sha256','url','retrieved')})
    info['matchedDays']=len(labels)
    return labels,info


def load_point(folder, point, year, kind):
    with np.load(data.file(folder,point,year,kind), allow_pickle=False) as payload:
        values=payload['values'].astype(np.float64)
        meta=json.loads(str(payload['provenance']))
    expected=(10 if kind=='gfs' else 3,data.years(year)[2]*24)
    if (values.shape != expected or meta['url']!=data.url(point,year,kind) or
            meta['point']!=point or meta['source']!=kind or len(meta['sha256'])!=64):
        raise ValueError('Unmatched weather input')
    # Published decimal values were stored as float32. Undo its tiny noise.
    return values.round(4),meta


def prepare(folder, issued_folder):
    labels,notice=load_archive(issued_folder)
    info=dict(hours=0,completeHours=0,weather=[],warnings=notice)
    blocks=defaultdict(list)
    for point in data.points():
        station=point['id']
        for year in data.YEARS:
            gfs,pm=load_point(folder,point,year,'gfs')
            era,om=load_point(folder,point,year,'era5')
            info['weather'].extend([pm,om])
            # t+1..t+24. Do not let a label cross a data or split boundary.
            both=np.vstack((gfs,era))
            ok=np.isfinite(both).all(axis=0)
            info['hours']+=len(ok)
            info['completeHours']+=int(ok.sum())
            slots=np.arange(0,len(ok)-24,6)
            slots=slots[np.lib.stride_tricks.sliding_window_view(ok,24)[slots+1].all(axis=1)]
            if year==2025:
                cut=(data.utc('2025-08-01')-data.utc('2025-01-01'))//3600
                slots=slots[(slots>=cut) | (slots+24<cut)]
            datetimes=np.datetime64(str(year)+'-01-01T00','h')+slots
            days=datetimes.astype('datetime64[D]')
            months=days.astype('datetime64[M]').astype(int)%12+1
            windows=np.lib.stride_tricks.sliding_window_view(both,24,axis=1)[:,slots+1,:].transpose(1,0,2)
            x=features(windows[:,:10],point['lat'],months)
            y=truth(windows[:,10:]).astype(int)
            warnings=np.full((len(slots),len(PROXIES)),-1)
            if station.startswith('us:'):
                for i,d in enumerate(days.astype(str)):
                    if d in labels and slots[i]%24==0:
                        flags=labels[d]
                        warnings[i]=[int(station[3:] in flags.get(k,[])) for k in PROXIES]
            for k,v in dict(x=x, y=np.hstack((y,warnings)), date=days.astype(int),
                            offset=slots%24, month=months, year=np.full(len(x),year),
                            site=np.repeat(station,len(x)), new=np.full(len(x),station in data.UNSEEN)).items():
                blocks[k].append(v)
    return {k:np.concatenate(v) for k,v in blocks.items()},info


def splits(b):
    development=~b['new']
    return (development & (b['year']==2024),
            development & (b['year']==2025) & (b['month']<=7),
            development & (b['year']==2025) & (b['month']>7),
            (b['year']==2026) & (b['offset']==0))


def seasonal(b,y):
    # Historical frequencies for the same place and three-month season only.
    out=np.full(len(y),np.nan)
    for yr in (2025,2026):
        for site in np.unique(b['site']):
            match=(b['site']==site) & (b['offset']==0) & (y>=0)
            for season in range(4):
                m=match & ((b['month']%12)//3==season)
                past=y[m & (b['year']<yr)]
                if len(past):
                    out[m & (b['year']==yr)]=(past.sum()+1)/(len(past)+2)
    return out


def fit_candidates(x,y,feature,train,cal):
    """Train only on earlier labels. Calibrate log-odds on later unseen dates."""
    estimators, scores = {}, {}
    for name in ('single','logistic','trees'):
        if name=='trees':
            signs=np.zeros(x.shape[1],dtype=int)
            signs[feature]=1
            model=HistGradientBoostingClassifier(max_iter=75, max_leaf_nodes=7, learning_rate=.085,
                l2_regularization=3., min_samples_leaf=55, random_state=207, early_stopping=False,
                monotonic_cst=signs).fit(x[train],y[train])
            raw=model.decision_function(x)
            rules=[]
            for tree, in model._predictors:
                rules.append([float(n['value']) if n['is_leaf'] else
                   [int(n['feature_idx']),float(n['num_threshold']),int(n['left']),int(n['right'])]
                   for n in tree.nodes])
            spec=dict(bias=float(model._baseline_prediction[0,0]),trees=rules)
        else:
            cols = [feature] if name=='single' else list(range(x.shape[1]))
            z=x[:,cols]
            scale=StandardScaler().fit(z[train])
            model=LogisticRegression(max_iter=500,C=1.).fit(scale.transform(z[train]),y[train])
            weights=np.zeros(x.shape[1])
            weights[cols]=model.coef_[0]/scale.scale_
            spec=dict(bias=float(model.intercept_[0]-weights[cols]@scale.mean_),weights=weights.tolist())
            raw=x@weights+spec['bias']
        calibration=LogisticRegression(C=10.,max_iter=500).fit(raw[cal,None],y[cal])
        a,c=float(calibration.coef_[0,0]),float(calibration.intercept_[0])
        if a<=0:
            continue
        spec.update(slope=a,offset=c)
        estimators[name]=spec
        scores[name]=expit(raw*a+c)
    if 'logistic' in scores and 'trees' in scores:
        scores['blend']=(scores['logistic']+scores['trees'])/2
    return estimators,scores


def brier(y,p):
    return float(np.mean((y-p)**2))


def interval(days,y,p,base):
    # Resample seven-day blocks jointly across sites, retaining regional dependence.
    idx=days-days.min()
    err=np.bincount(idx,weights=(p-y)**2)
    ref=np.bincount(idx,weights=(base-y)**2)
    generator=np.random.default_rng(1719)
    start=generator.integers(len(err),size=(2000,math.ceil(len(err)/7)))
    rows=(start[:,:,None]+np.arange(7))%len(err)
    rows=rows.reshape(2000,-1)[:,:len(err)]
    num,den=err[rows].sum(1),ref[rows].sum(1)
    return np.quantile(1-num[den>0]/den[den>0],[.025,.975]).tolist()


def score(y,p,base):
    bins=[]
    error=0
    for i in range(10):
        use=np.minimum((p*10).astype(int),9)==i
        if not use.any():
            continue
        pred,obs=float(p[use].mean()),float(y[use].mean())
        bins.append([i,int(use.sum()),pred,obs])
        error+=abs(pred-obs)*use.mean()
    a,b=brier(y,p),brier(y,base)
    return dict(n=len(y),events=int(y.sum()),brier=a,seasonal=b,skill=1-a/b,ece=float(error),
                meanForecast=float(p.mean()),observed=float(y.mean()),bins=bins,
                ap=float(average_precision_score(y,p)),auc=float(roc_auc_score(y,p)),logLoss=float(
                    -np.mean(y*np.log(np.maximum(p,1e-12))+(1-y)*np.log(np.maximum(1-p,1e-12)))))


def passes(m):
    return (m['events']>=100 and m['spatial']['events']>=20 and m['skill']>0 and
            m['skillCI'][0]>0 and m['spatial']['skill']>0 and m['ece']<=.05 and
            m['brier']<m['direct'])


def run_target(b, name, selection_only=False):
    j=list(PRIMARY).index(name)
    x,y=b['x'],b['y'][:,j]
    train,cal,select,test=[m & (y>=0) for m in splits(b)]
    base=seasonal(b,y)
    if not np.isfinite(base[test]).all() or min(y[train].sum(),y[cal].sum(),y[select].sum()) < 10:
        raise ValueError('Insufficient labels for '+name)
    models,ps=fit_candidates(x,y,PRIMARY[name],train,cal)
    select=select & (b['offset']==0)
    scoreboard={k:brier(y[select],p[select]) for k,p in ps.items()}
    chosen=min(scoreboard,key=scoreboard.get)
    parts=['logistic','trees'] if chosen=='blend' else [chosen]
    report=dict(method=chosen,selection=scoreboard,training=int(train.sum()),calibration=int(cal.sum()),
                selectionDays=int(select.sum()),released=False)
    if selection_only:
        return report,None
    p=ps[chosen]
    new=test & b['new']
    report.update(score(y[test],p[test],base[test]))
    report.update(spatial=score(y[new],p[new],base[new]),
                  skillCI=interval(b['date'][test], y[test],p[test],base[test]),
                  places=sorted(set(b['site'][test].tolist())))
    if name in TARGETS:
        primary,cut=TARGETS[name]
        report['direct']=brier(y[test],(x[test,primary]>=cut-1e-8).astype(float))
        # Secondary benchmarks are reported after selection. They do not
        # influence the fixed release decision or individual predictions.
        if 'single' in ps:
            report['single']=brier(y[test],ps['single'][test])
            report['singleCI']=interval(b['date'][test],y[test],p[test],ps['single'][test])
        report['local']={}
        for place in report['places']:
            mask=test & (b['site']==place)
            report['local'][place]=dict(n=int(mask.sum()),events=int(y[mask].sum()),
              brier=brier(y[mask],p[mask]),seasonal=brier(y[mask],base[mask]))
        report['released']=passes(report)
    model=dict(parts=[models[key] for key in parts],primary=PRIMARY[name],
               support=[float(np.min(x[train,PRIMARY[name]])),float(np.max(x[train,PRIMARY[name]]))])
    return report,model


def write(path, obj):
    path.parent.mkdir(exist_ok=True,parents=True)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'))+'\n')
    os.replace(tmp,path)


def run(folder, archive, selection_only=False):
    b,info=prepare(folder,archive)
    results, models, private = {},{},{}
    with threadpool_limits(limits=1):
        for name in PRIMARY:
            m,spec=run_target(b,name,selection_only)
            results[name]=m
            if m['released']:
                models[name]=spec
            elif name in PROXIES and spec:
                private[name]=spec
            print(name,m['method'], {k:round(v,5) for k,v in m['selection'].items()},
                {k:m.get(k) for k in ('n','events','released')},flush=True)
    digest=hashlib.sha256(''.join(item['sha256'] for item in info['weather']+info['warnings']['manifests']).encode()).hexdigest()
    weights=hashlib.sha256(json.dumps(models,sort_keys=True,allow_nan=False).encode()).hexdigest()
    bundle=dict(version=1,model=VERSION,features=FEATURES,rows=info['completeHours'],
                begin='2026-01-01',end=data.END,sourceDigest=digest,weightsDigest=weights,
                results=results,models=models)
    return bundle,private,info


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder',type=Path,default=data.DATA)
    cli.add_argument('--archive',type=Path,default=issued.FOLDER)
    cli.add_argument('--select-only',action='store_true')
    cli.add_argument('--write',action='store_true',help='Publish qualified grid models and historical scores locally')
    args=cli.parse_args()
    if args.write and args.select_only:
        cli.error('Selection is not an evaluation')
    bundle,private,info=run(args.folder,args.archive,args.select_only)
    if args.write:
        write(args.folder/'warning-research-private.json',private)
        write(args.folder/'manifest.json',info)
        write(data.ROOT/'public-data/weather-model.json',bundle)
