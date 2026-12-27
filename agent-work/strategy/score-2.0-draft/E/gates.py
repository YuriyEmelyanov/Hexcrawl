"""Non-compensating promise checks. Never add points."""
from datetime import date,timedelta

def combine(states):
    if 'fail' in states:return 'fail'
    if not states or any(s!='pass' for s in states):return 'unknown'
    return 'pass'

def metric(values,percent):
    hits=values.count(True)
    missing=values.count(None)
    n=len(values)
    status='unknown'
    if n>=30:
        if (hits+missing)*100<n*percent:status='fail'
        elif not missing:status='pass'
    return dict(n=n,hits=hits,missing=missing,target=percent,status=status)

def assess(starts,reg,played,end,anniversary,games):
    result={}
    for game in games:
        current=[];new=[];mature=[];old_new=[]
        for r in starts:
            if r['game']!=game:continue
            day=date.fromisoformat(r['day'])
            fast=(r['decision']==r['all_in']==r['heroes']=='1' and
                  r['prep']==r['help']==r['external']=='0' and
                  bool(r['seconds']) and int(r['seconds'])<=300)
            complete=fast and r['cycle']=='1'
            world={'1':True,'0':False,'':None}[r['world']]
            experience=r['experience']
            if experience not in ('new','experienced',''):raise ValueError('experience')
            ok=complete and world
            if (end-day).days<=180:
                current.append((fast,complete,ok))
                if experience=='new':new.append(ok)
            key=r['campaign']
            if key and (key not in reg or reg[key][:2]!=(r['gm'],day)):
                raise ValueError('campaign linkage')
            marks=[anniversary(day,y) for y in (1,2)]
            if not end-timedelta(days=90)<=marks[1]<end:continue
            if experience=='new':old_new.append(ok)
            days=played.get(key,[])
            if not key or not reg[key][2]:
                stages=[False if ok is False else None]*3
            else:
                passed=ok and sum(d<day+timedelta(days=90) for d in days)>=5
                stages=[passed]
                for mark in marks:
                    passed=passed and any(mark-timedelta(days=90)<=d<mark for d in days)
                    stages.append(passed)
            mature.append([ok]+stages)
        checks={name:metric([x[i] for x in current],90)
                for i,name in enumerate(('fast','cycle','world'))}
        checks['new']=metric(new,90)
        checks['original_new']=metric(old_new,90)
        for i,(name,goal) in enumerate(zip(('original','fifth','year1','year2'),(90,50,30,15))):
            checks[name]=metric([x[i] for x in mature],goal)
        result[game]=dict(status=combine([v['status'] for v in checks.values()]),checks=checks)
    return result
