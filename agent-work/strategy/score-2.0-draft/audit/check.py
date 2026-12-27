"""Audit the archived snapshot in memory and perturb only disposable copies."""
from pathlib import Path
from decimal import Decimal as D
from collections import defaultdict, Counter
from tempfile import TemporaryDirectory
import sys, shutil, subprocess, json, re
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
base=here.parent
sys.path.insert(0,str(base))
from score import score
from E.measure import run
from C.field import collect
def load(path):return json.loads(path.read_text(),parse_float=D)
def cmd(*args,work=base):
    return subprocess.run([sys.executable,'-B',*args],cwd=work,check=True,stdout=subprocess.PIPE,text=True)
for path in 'ABCDE':cmd(path+'/measure.py','--check')
for path in ['C/test_field.py','E/test_e.py']:cmd(path)
cmd('score.py','--test')
snap=load(base/'snapshot.json')
rows=snap['observations']
parts=[load(base/b/'snapshot.json') for b in 'ABCDE']
assert {s['release'] for s in parts}=={snap['release']} and rows==sum([s['observations'] for s in parts],[])
# Independently reconstruct the caps, weights, and totals from the published schedule.
caps={}
for letter,weights in zip('ABCD',[[20,20,35,30,25,20],[35,20,35,30,30,25,20,25,15,25,25,15],[25]*6,[10]*20]):
    for i,w in enumerate(weights,1):
        for j in range(1,6):caps[f'{letter}{i:02}.{j}']=D(w)/5
caps.update({f'E{i:02}':D(25) for i in range(1,9)})
assert len(caps)==228 and sum(caps.values())==1000
assert len(rows)==len(set(r['fact'] for r in rows))
p=defaultdict(lambda:[D(0)]*3)
def weight(r):return caps[r['id']]*r['weight']
for r in rows:
    a=p[r['id']];q=weight(r);v=r['value']
    if v is None:a[2]+=q
    else:a[0]+=q*v;a[1]+=q*(1-v)
assert {k:sum(a) for k,a in p.items()}==caps
def summarize(b):
    aa=[a for k,a in p.items() if k.startswith(b)]
    return dict(points=[round(float(sum(col)),8) for col in zip(*aa)],unseen=sum(a[2]==sum(a) for a in aa),partial=sum(0<a[2]<sum(a) for a in aa),full=sum(a[2]==0 for a in aa))
totals={b or 'total':summarize(b) for b in ['A','B','C','D','E','']}
assert list(score(rows)['total'].values())==[sum(col) for col in zip(*p.values())]
stats={'rows':len(rows),'totals':totals,'release':snap['release']}
def pts(cond):
    return float(sum(weight(r)*(r['value'] or 0) for r in rows if cond(r)))
stats['A_v44']=[sum(r.get('test','').startswith('campaign inventories transfer') for r in rows),pts(lambda r:r.get('test','').startswith('campaign inventories transfer'))]
stats['B07_name']=pts(lambda r:r.get('condition')=='Игрок регистрирует собственное имя')
stats['profile_hero']=pts(lambda r:'/sheet' in r['fact'])
stats['common_D_nonmap']=pts(lambda r:r['id'][0]=='D' and r['id'][-1] in '235')
stats['panel']=pts(lambda r:r['fact'].endswith('/panel') and r['id']=='C02.4')
stats['C_touch']=pts(lambda r:'phone-' in r['fact'] and r['id'].startswith('C'))
stats['C_touch_access']=pts(lambda r:'phone-' in r['fact'] and r['id'] in ['C05.1','C05.3'])
stats['B_04_05_10']=pts(lambda r:r['id'][:3] in ['B04','B05','B10'])
stats['A05']=pts(lambda r:r['id'].startswith('A05'))
stats['B09.3']=float(caps['B09.3'])
review=[l.split() for l in (base/'D/map.tsv').read_text().splitlines()]
grades=[[int(re.match(r'\d+',k)[0]) for k in line[1:]] for line in review]
assert sum(map(len,grades))==206
def geo(fn):return round(sum(sum(fn(x) for x in group)/len(group)*.02 for group in grades),6)
levels=[0,5,25,50,75,100]
stats['map']={'current':geo(lambda x:x),'down_one_partial':geo(lambda x:levels[levels.index(x)-1] if 0<x<100 else x),'no_low':geo(lambda x:x if x>25 else 0),'only_full':geo(lambda x:100 if x==100 else 0),'counts':dict(Counter(sum(grades,[])))}
assert set(load(here/'paired.json'))=={'before-ru','before-en','after-ru','after-en'}
for case,data in load(here/'paired.json').items():
    assert data['start']==[0,454] and data['end']==data['reopened']==([909,454] if case.startswith('after') else [0,454])
stats['C04_all_ties']=round(25*.5/.7,4)
with TemporaryDirectory() as tmp:
    t=Path(tmp)
    for name in ['starts','sessions','campaigns','market']:shutil.copy(base/'E'/f'{name}.csv',t)
    cfg=load(base/'E/study.json');cfg.update(starts_source='test',survey_method='test',survey_start='2026-12-01',survey_end='2026-12-10',campaign_source='test',reach_coverage='test')
    (t/'study.json').write_text(json.dumps(cfg))
    def put(name,lines):
        f=name+'.csv';(t/f).write_text((base/'E'/f).read_text().splitlines()[0]+'\n'+'\n'.join(lines)+'\n')
    def start(sec,assist=0):
        put('starts',[f'g{i},CROWS,pc,3,2026-12-01,{sec},1,1,1,0,1,0,{assist},,0,0,1' for i in range(30)])
        return round(sum(r['value']*5 for r in run(t)[0] if r['id']=='E01'),4)
    stats['E01']={str(x):start(x) for x in [300,301,600,601,1800,1801]}
    stats['E01_assisted']=start(300,1)
    put('market',[f'g{i},ch{i%2},2026-12-03,2026-11-30,0,'+('hexcrawl' if i==0 else 'rival' if i==1 else 'paper') for i in range(100)])
    stats['E08_1_1_98']=run(t)[1]['E08']['value']*25
    put('campaigns',[f'g{i},c{i},2026-09-11,1' for i in range(30)])
    put('sessions',[f'g{i},c{i},2026-09-11,s{j}' for i in range(30) for j in range(5)])
    stats['E04_same_day_5ids']=run(t)[1]['E04']['value']*25
    def panel(n):
        (t/'field.csv').write_text((base/'C/field.csv').read_text().splitlines()[0]+'\n'+'\n'.join(f'C06.2,p{i},{"pc" if i%2 else "phone"},panel,1,,,,synthetic' for i in range(n)))
        return next(r['value'] for r in collect(t/'field.csv')[0] if r['id']=='C06.2')
    stats['C06.2_panel_30_no_widgets']=panel(30)
    # Isolate all changes. No files outside the temporary directory are modified.
    copy=t/'strategy'/'model'
    shutil.copytree(base,copy,ignore=shutil.ignore_patterns('audit','__pycache__'))
    shutil.copytree(base.parents[1]/'research/top20-l1/games',t/'research/top20-l1/games')
    shutil.copy(base.parents[1]/'research/top20-l1/index.json',t/'research/top20-l1')
    shutil.copytree(base.parents[1]/'score/rules',t/'score/rules')
    for block in ['A','B','C','D','E']:cmd(block+'/measure.py','--check',work=copy)
    f=copy/'D/catalog.json';o=json.loads(f.read_text());o['draws']=[]
    f.write_text(json.dumps(o))
    cmd('D/measure.py','--check',work=copy)
    stats['D_empty_draws_check']='passed'
    f=copy/'D/hero20.json';old=f.read_text();o=json.loads(old)
    o['CROWS']['fields'].append('effort')
    f.write_text(json.dumps(o))
    trial=subprocess.run([sys.executable,'-B','D/measure.py'],cwd=copy,capture_output=True,text=True)
    assert trial.returncode!=0 and 'AssertionError' in trial.stderr and 'fields' in trial.stderr
    stats['D_added_field']='requires recalibration'
    f.write_text(old)
    f=copy/'C/browser.json';o=json.loads(f.read_text())
    for r in o['results'].values():r['keyboard'][1]=55
    f.write_text(json.dumps(o))
    cmd('C/measure.py','--check',work=copy)
    assert 'десять нажатий' in (copy/'C/result.md').read_text()
    stats['C_report_10_Tabs_despite_55']='passed'
    for r in o['results'].values():r['move']=2
    f.write_text(json.dumps(o))
    cmd('C/measure.py',work=copy)
    assert 'Три действия при цели два' in (copy/'C/result.md').read_text()
    stats['C_stale_after_improvement']=float(score(load(copy/'C/snapshot.json')['observations'])['C']['confirmed'])
    shutil.copytree(base/'C',copy/'C',dirs_exist_ok=True)
    f=copy/'A/vttA.tap';s=f.read_text();f.write_text(s.replace('ok 44 - ','ok 44 - unrelated # '))
    cmd('E/measure.py','--check',work=copy)
    stats['E_check_without_rebuilding_A']='passed'
    trial=subprocess.run([sys.executable,'-B','A/measure.py','--check'],cwd=copy,capture_output=True)
    assert trial.returncode!=0
    f=copy/'A/vttA.tap';f.write_text(s)
    f=copy/'B/snapshot.json';old=f.read_text();o=json.loads(old)
    for r in o['observations']:
        if r['id']=='B09.3':r.update(value=1,evidence='missing.txt')
    f.write_text(json.dumps(o))
    cmd('E/measure.py',work=copy)
    stats['missing_proof_gain']=float(score(load(copy/'snapshot.json')['observations'])['total']['confirmed']-score(rows)['total']['confirmed'])
    f.write_text(old)
out=json.dumps(stats,ensure_ascii=False,indent=2)+'\n'
if '--check' in sys.argv:assert (here/'results.json').read_text()==out
else:(here/'results.json').write_text(out)
print(out)
