"""Cross-language replay of all complete holdout windows. Runs entirely offline."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np

if __package__:
    from . import issued_archive
    from .weather_model import data, prepare, load_point, brier, TARGETS
    from .weather_audit import infer
else:
    import issued_archive
    from weather_model import data, prepare, load_point, brier, TARGETS
    from weather_audit import infer

NODE=r"""
const fs=require('node:fs');
const core=require('./js/weather-model.js');
const {start,sites,bundle}=JSON.parse(fs.readFileSync(0,'utf8'));
const probabilities=[];
for(const {lat,rows,slots} of sites) {
  for(const i of slots) {
    const raw=rows.map(v=>v.slice(i+1,i+25));
    const x=core.transform(raw,lat,start+i*core.hour);
    const p=core.predict(bundle,x);
    probabilities.push(core.keys.map(k=>p[k]));
  }
}
process.stdout.write(JSON.stringify(probabilities));
"""


def verify(folder,archive,bundle):
    b,_=prepare(folder,archive)
    epoch=data.utc('2026-01-01')
    test=b['year']==2026
    sites=[]
    for point in data.points():
        values,_=load_point(folder,point,2026,'gfs')
        rows=[np.where(np.isfinite(v),v,None).tolist() for v in values]
        matched=(b['site']==point['id']) & test
        slots=(b['date'][matched]-epoch//86400)*24+b['offset'][matched]
        sites.append(dict(lat=point['lat'],rows=rows,slots=slots.tolist()))
    payload=json.dumps(dict(start=epoch*1000,sites=sites,bundle=bundle),allow_nan=False)
    result=subprocess.run(['node','-e',NODE],input=payload,text=True,check=True,
                          stdout=subprocess.PIPE,cwd=data.ROOT,timeout=160)
    actual=np.array(json.loads(result.stdout),dtype=float)
    x=b['x'][test]
    if actual.shape!=(len(x),len(TARGETS)):
        raise ValueError('Row count mismatch')
    for i,name in enumerate(TARGETS):
        p=actual[:,i]
        if name not in bundle['models']:
            if np.isfinite(p).any():
                raise ValueError('Gated probability exposed')
            continue
        spec=bundle['models'][name]
        allowed=(x[:,i]>=spec['support'][0]-1e-7)&(x[:,i]<=spec['support'][1]+1e-7)&(x[:,12]<=60)
        if not np.array_equal(allowed,np.isfinite(p)):
            raise ValueError('Input support mismatch')
        reference=infer(x,spec)
        err=np.abs(p-reference)
        print(name,'windows',len(p),'withheld',int((~allowed).sum()),'max difference',float(np.nanmax(err)),
              'different',int((err>1e-9).sum()),flush=True)
        if (err>1e-9).any():
            j=np.nanargmax(err)
            raise ValueError((name,j,p[j],reference[j],b['site'][test][j],x[j]))
        scored=allowed & (b['offset'][test]==0)
        print('  midnight:',scored.sum(),brier(b['y'][test][scored,i],p[scored]))


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--folder',type=Path,default=data.DATA)
    cli.add_argument('--archive',type=Path,default=issued_archive.FOLDER)
    cli.add_argument('--bundle',type=Path,default=data.ROOT/'public-data/weather-model.json')
    options=cli.parse_args()
    verify(options.folder,options.archive,json.loads(options.bundle.read_text()))
