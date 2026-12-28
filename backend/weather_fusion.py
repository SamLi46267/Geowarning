"""Frozen multi-provider weather blend. Offline only. See docs/forecast-combination.md."""
import argparse
import hashlib
import json
import subprocess

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit
from threadpoolctl import threadpool_limits

if __package__:
    from . import weather_model as base, weather_sources as src, weather_audit
else:
    import weather_model as base, weather_sources as src, weather_audit

data = src.data
MODEL = 'weather-combination-v1'
PUBLIC = data.ROOT/'public-data'
PROVIDERS = tuple(k for k in src.MODELS if k!='wn2')
GROUPS = (PROVIDERS, src.GUST, PROVIDERS, src.WINTER)
KEYS = tuple(base.TARGETS)
SCALE = (1.,10.,5.,5.)


def day(s):
    return data.utc('2026-'+s)//86400


def masks(b, i):
    """Keep a full day between windows in development and verification."""
    d, offset = b['date'], b['offset']
    if i == 3:
        fit = (d>=day('01-01')) & (d<day('01-21'))
    else:
        fit = (d>=day('06-02')) & (d<day('07-31'))
    test = (d>=day('08-01')) & (d<=day('11-29'))
    if i == 3:
        test |= (d>=day('01-23')) & (d<=day('02-10'))
    return fit & ~b['new'], test & (offset==0), test & (offset!=0)


def data_rows(folder):
    b,_ = base.prepare(data.DATA, base.issued.FOLDER)
    b = {k:v[b['year']==2026] for k,v in b.items()}
    values = np.full((len(b['date']),len(src.MODELS),4),np.nan)
    manifests = []
    for p in data.points():
        for period, (start,_) in src.PERIODS.items():
            dates = b['date'] - data.utc(start)//86400
            rows = (b['site']==p['id']) & (dates>=0) & (dates<src.days(period)-1)
            indices = dates[rows]*4 + b['offset'][rows]//6
            for j, key in enumerate(src.MODELS):
                if period=='winter' and key not in src.WINTER:
                    continue
                x,meta = src.load(folder,p,key,period)
                values[rows,j] = x[indices]
                manifests.append(meta)
    return b,values,manifests


def design(p0, raw, i):
    x = np.log1p(raw) if i==0 else -raw if i==3 else raw
    x = (x-base.TARGETS[KEYS[i]][1])/SCALE[i]
    return np.column_stack((np.ones(len(x)),logit(np.clip(p0,1e-6,1-1e-6)),x))


def fit(x, y):
    prior = np.zeros(x.shape[1])
    prior[1] = 1.
    def objective(w):
        z = x@w
        delta = w-prior
        loss = np.sum(np.logaddexp(0,z)-y*z)*.25 + (delta@delta)*.5
        return loss, .25*x.T@(expit(z)-y)+delta
    result = minimize(objective,prior,method='L-BFGS-B',jac=True,
                      bounds=[(None,None),(.35,1.2)]+[(0,None)]*(len(prior)-2),
                      options={'ftol':1e-12,'maxiter':500})
    if not result.success:
        raise ValueError(result.message)
    return result.x.round(9)


def summarize(y,p,original):
    if not len(y):
        return None
    before,after = base.brier(y,original),base.brier(y,p)
    def calibration(prob):
        bucket = np.minimum((prob*10).astype(int),9)
        return float(np.abs(np.bincount(bucket,weights=prob-y,minlength=10)).sum()/len(y))
    bucket = np.minimum((10*p).astype(int),9)
    bins = [[int(j),int((bucket==j).sum()),float(p[bucket==j].mean()),float(y[bucket==j].mean())]
            for j in np.unique(bucket)]
    return dict(n=len(y),events=int(y.sum()),before=before,after=after,bins=bins,
                skill=1-after/before if before else None,
                ece=calibration(p),originalECE=calibration(original))


def passes(r):
    spatial = r.get('unseen')
    return bool(r['events']>=40 and r['n']>=.9*r['eligible'] and spatial and
                spatial['after']<spatial['before'] and r['ci'][0]>0 and
                r['ece']<=r['originalECE']+.01)


def estimate(b, archive, bundle, i, group):
    k = KEYS[i]
    y = b['y'][:,i]
    spec = bundle['models'][k]
    lo,hi = spec['support']
    x = b['x']
    supported = (x[:,12]<=60) & (x[:,i]>=lo-1e-7) & (x[:,i]<=hi+1e-7)
    p0 = weather_audit.infer(x,spec)
    raw = archive[:,[tuple(src.MODELS).index(m) for m in group],i]
    complete = np.isfinite(raw).all(axis=1) & supported
    train,test,other = masks(b,i)
    eligible = int((test & supported).sum())
    train &= complete
    test &= complete
    other &= complete
    r = dict(group=list(group),windows=int(train.sum()),fitEvents=int(y[train].sum()),
             eligible=eligible,released=False,n=int(test.sum()),events=int(y[test].sum()))
    if r['fitEvents']<20 or not r['n'] or not r['events']:
        return r, None
    z = design(p0,raw,i)
    w = fit(z[train],y[train])
    prediction = .2*p0+.8*expit(z@w)
    def metrics(mask):
        return summarize(y[mask],prediction[mask],p0[mask])
    r.update(metrics(test))
    r.update(unseen=metrics(test & b['new']),offHour=metrics(other),
             ci=base.interval(b['date'][test],y[test],prediction[test],p0[test]))
    r['released'] = passes(r) and 'wn2' not in group
    if 'wn2' not in group:
        r['weights'] = w.tolist()
    return r,(prediction,test)


def parity(b,archive,cases,bundle):
    # Check every matched retrospective row, including combinations withheld from display.
    js = """
    const fs = require('node:fs'), fusion = require('./js/weather-fusion.js'), core = require('./js/weather-model.js');
    const {mix,rows} = JSON.parse(fs.readFileSync(0,'utf8'));
    const base=core.validate(JSON.parse(fs.readFileSync('public-data/weather-model.json')));
    fusion.validate(mix,base);
    for (const [x,values,expected] of rows) {
      const initial=core.predict(base,x);
      for (const [i,k] of core.keys.entries()) if(expected[i]!==null) {
        const prediction=fusion.calculate(mix.results[k],i,initial[k],values);
        if (!Number.isFinite(prediction) || Math.abs(prediction-expected[i])>1e-8)
          throw Error('Cross-runtime mismatch '+k);
      }
    }
    console.log('Verified Python/JS probabilities for '+rows.length+' location-days.');
    """
    rows = []
    for row in np.flatnonzero(np.logical_or.reduce([test for _,test in cases.values()])):
        values = {k:[float(v) if np.isfinite(v) else None for v in archive[row,j]]
                  for j,k in enumerate(src.MODELS) if k in PROVIDERS}
        expected = [float(cases[k][0][row]) if k in cases and cases[k][1][row] else None for k in KEYS]
        rows.append([b['x'][row].tolist(),values,expected])
    subprocess.run(['node','-e',js],cwd=data.ROOT,check=True,text=True,
                   input=json.dumps(dict(mix=bundle,rows=rows),allow_nan=False))


def station_checks(b,cases,bundle):
    """Secondary check only. METAR is a point measurement, distinct from ERA5."""
    temperatures,_,_=weather_audit.station_truth(b,data.DATA)
    for k in ('heat','cold'):
        if k not in cases:
            continue
        pred,test=cases[k]
        matched=test & np.isfinite(temperatures).all(1)
        if not matched.any():
            continue
        t=temperatures[matched]
        y=(t.max(1)>=35 if k=='heat' else t.min(1)<=-10).astype(int)
        original=weather_audit.infer(b['x'][matched],bundle['models'][k])
        check=summarize(y,pred[matched],original)
        check.update(locations=int(len(np.unique(b['site'][matched]))),
                     mean=float(pred[matched].mean()),observed=float(y.mean()),
                     ci=base.interval(b['date'][matched],y,pred[matched],original))
        print('METAR',k,json.dumps({a:v for a,v in check.items() if a!='bins'}))


def run(folder=src.CACHE, verify=False, save=False, stations=False):
    base_bundle = json.loads((PUBLIC/'weather-model.json').read_text())
    if hashlib.sha256(json.dumps(base_bundle['models'],sort_keys=True,allow_nan=False).encode()).hexdigest()!=base_bundle['weightsDigest']:
        raise ValueError('The original model changed')
    b,archive,manifests = data_rows(folder)
    digest = hashlib.sha256(''.join(row['sha256'] for row in manifests).encode()).hexdigest()
    results, research, cases = {}, {}, {}
    for i,k in enumerate(KEYS):
        r,case = estimate(b,archive,base_bundle,i,GROUPS[i])
        results[k] = r
        if case is not None:
            cases[k] = case
        if i in (0,2):
            research[k],_ = estimate(b,archive,base_bundle,i,tuple(src.MODELS))
        print(k,json.dumps(r,allow_nan=False))
    print('Historical only',json.dumps(research,allow_nan=False))
    bundle = dict(version=1,model=MODEL,baseDigest=base_bundle['weightsDigest'],sourceDigest=digest,
                  providers={k:src.MODELS[k] for k in PROVIDERS},results=results,historical=research)
    if verify:
        parity(b,archive,cases,bundle)
    if stations:
        station_checks(b,cases,base_bundle)
    if save:
        # Keep the daily replay out of the initial homepage request.
        points = {}
        for p in data.points():
            days = {}
            for k,(pred,test) in cases.items():
                if not results[k]['released']:
                    continue
                for row in np.flatnonzero(test & (b['site']==p['id'])):
                    index = str(int(b['date'][row]-day('01-01')))
                    days.setdefault(index,[None]*4)[KEYS.index(k)] = int(round(pred[row]*10000))
            points[p['id']] = dict(lat=p['lat'],lon=p['lon'],days=days)
        base.write(PUBLIC/'weather-fusion-replay.json',dict(model=MODEL,sourceDigest=digest,
                   baseDigest=base_bundle['weightsDigest'],points=points))
        base.write(folder/'manifest.json',manifests)
        base.write(PUBLIC/'weather-fusion.json',bundle)
    return bundle


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Write the local model and research manifest')
    parser.add_argument('--verify',action='store_true',help='Verify probabilities with the browser code')
    parser.add_argument('--stations',action='store_true',help='Check the matched METAR temperatures independently')
    args=parser.parse_args()
    with threadpool_limits(limits=1):
        run(verify=args.verify,save=args.write,stations=args.stations)
