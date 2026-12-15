"""Reconcile two verified snapshots. Product attribution requires a paired observation."""
from decimal import Decimal as D
from score import score,CAP
import json,sys

def delta(before,after,paired=(),expired=()):
    old,new=[{r['fact']:r for r in x['observations']} for x in (before,after)]
    paired=set(paired);expired=set(expired)
    same=before['release']==after['release']
    revised=before['model']!=after['model']
    if (revised or same) and paired:raise ValueError('Need comparable builds')
    if not paired<=old.keys()&new.keys() or not expired<=old.keys() or paired&expired:
        raise ValueError('Unknown or conflicting attribution')
    def points(r):
        return CAP[r['id']]*D(str(r['weight']))*D(str(r['value'] or 0)) if r else D(0)
    out=dict.fromkeys(('improvement','regression','evidence','expired','method'),D(0))
    changes=[]
    for f in sorted(old.keys()|new.keys()):
        a,b=old.get(f),new.get(f)
        comparable=a and b and a['id']==b['id'] and a['weight']==b['weight']
        v=points(b)-points(a)
        if f in paired:
            if not comparable or None in (a['value'],b['value']):raise ValueError(f)
            kind='improvement' if v>0 else 'regression'
        elif f in expired:
            if not comparable or a['value'] is None or b['value'] is not None:raise ValueError(f)
            kind='expired'
        elif revised or not comparable:kind='method'
        else:kind='evidence'
        if v or (a and b and a['value']!=b['value']):
            changes.append(dict(fact=f,kind=kind,delta=v))
        out[kind]+=v
    x,y=[score(s['observations'])['total']['confirmed'] for s in (before,after)]
    if sum(out.values())!=y-x:raise ValueError('Unreconciled change')
    return dict(before=x,after=y,delta=out,changes=changes)

if __name__=='__main__':
    data=[json.load(open(p),parse_float=D) for p in sys.argv[1:]]
    print(json.dumps(delta(*data[:2],**(data[2] if len(data)>2 else {})),default=str,indent=2))
