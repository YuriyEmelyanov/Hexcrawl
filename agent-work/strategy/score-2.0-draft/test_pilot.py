"""Counterexamples from the audit. No participant data or network access."""
from tempfile import TemporaryDirectory
from pathlib import Path
import json,shutil,subprocess,sys
from hashlib import sha256
from E.measure import run,root
from delta import delta

base=root.parent
with TemporaryDirectory() as tmp:
    t=Path(tmp)
    def put(k,rows):
        f=k+'.csv'
        (t/f).write_text((root/f).read_text().splitlines()[0]+'\n'+'\n'.join(rows)+'\n')
    cfg=dict(cutoff='2026-12-13',games=['CROWS'],starts_source='test',campaign_source='test',
             reach_coverage='test',survey_method='test',survey_start='2026-12-01',survey_end='2026-12-10')
    (t/'study.json').write_text(json.dumps(cfg))
    put('market',[f'g{i},ch{i%2},2026-12-03,2026-11-30,0,'+('hexcrawl' if i==0 else 'peer' if i==1 else 'paper') for i in range(100)])
    put('campaigns',[f'g{i},c{i},2026-09-11,1' for i in range(30)])
    put('sessions',[f'g{i},c{i},2026-09-11,s{j}' for i in range(30) for j in range(5)])
    def starts(sec,helped=0,exp='new',world='1'):
        return [f'n{i},CROWS,pc,3,2026-12-01,{sec},1,1,1,0,1,0,{helped},,0,0,1,,{exp},{world}' for i in range(30)]
    def test(ss,status):
        put('starts',ss)
        _,r,e=run(t)
        assert e['promise']['CROWS']['status']==status,e
        return r
    r=test(starts(301),'fail')
    assert r['E01/300']['value']==0 and r['E01/600']['value']==1
    assert r['E04']['value'] is None and r['E08']['value'] is None
    assert test(starts(300,1),'fail')['E01/300']['value']==0
    test(starts(300),'unknown')
    put('campaigns',[f'g{i},c{i},2024-12-01,1' for i in range(30)])
    put('sessions',[f'g{i},c{i},{day},s{j}' for i in range(30) for j,day in enumerate(
        ['2024-12-01','2024-12-02','2024-12-03','2024-12-04','2024-12-05','2025-11-30','2026-11-30'])])
    old=[f'g{i},CROWS,pc,3,2024-12-01,300,1,1,1,0,1,0,0,,0,0,1,c{i},new,1' for i in range(30)]
    test(starts(300)+old,'pass')
    test(starts(300,exp='experienced')+old,'unknown')
    test(starts(300,world='0')+old,'fail')
    test(starts(300)+[s.replace(',300,',',301,') for s in old],'fail')
    copy=t/'strategy'/'model'
    shutil.copytree(base,copy,ignore=shutil.ignore_patterns('audit','__pycache__'))
    shutil.copytree(base.parents[1]/'research/top20-l1/games',t/'research/top20-l1/games')
    shutil.copy(base.parents[1]/'research/top20-l1/index.json',t/'research/top20-l1')
    shutil.copytree(base.parents[1]/'score/rules',t/'score/rules')
    def check(name='E',write=False,ok=True):
        p=subprocess.run([sys.executable,'-B',name+'/measure.py']+([] if write else ['--check']),
                         cwd=copy,capture_output=True,text=True)
        assert (p.returncode==0)==ok,(name,p.stderr)
    def read(f):return json.loads((copy/f).read_text())
    def change(f,d):(copy/f).write_text(json.dumps(d,ensure_ascii=False))
    check()
    for path in ('A/vttA.tap','B/snapshot.json','D/catalog.json'):
        f=copy/path
        raw=f.read_text()
        if path.startswith('A'):f.write_text(raw.replace('ok 44 -','ok 44 - unrelated'))
        else:
            d=read(path)
            if path.startswith('D'):d['draws']=[]
            else:
                for r in d['observations']:
                    if r['id']=='B09.3':r.update(value=1,evidence='missing.txt')
            change(path,d)
        check(write=True,ok=False)
        f.write_text(raw)
    before=read('snapshot.json')
    for b,fact in [('A','A01.1/4'),('B','B09.3/4')]:
        p=copy/b/'reviews';p.mkdir()
        source=p/'run.log';source.write_text('scenario failed\n')
        change(b+'/reviews/fail.json',dict(fact=fact,status='fail',expected='ok',observed='failed',
            release=before['release'],source='reviews/run.log',reviewer='test',assertion='scenario failed',
            sha256=sha256(source.read_bytes()).hexdigest()))
    change('incidents.json',dict(release=before['release'],open=[dict(kind='data_loss',fact='A01.1/4')]))
    for b in 'ABCDE':check(b,True)
    after=read('snapshot.json')
    assert after['gates']['release_status']=='blocked'
    assert {r['fact'] for r in after['observations'] if r['value']==0} >= {'A01.1/4','B09.3/4'}
    assert not delta(before,after)['delta']['improvement']
    source.write_text('corrupt')
    check('B',ok=False)
    cards=read('D/hero20.json');cards['CROWS']['fields'].append('effort')
    change('D/hero20.json',cards);check('D',True)
    assert not any(r['value']==0 for r in read('D/snapshot.json')['observations'] if r['id']=='D01.3')
    browser=read('C/browser.json')
    for r in browser['results'].values():r['move']=2;r['keyboard'][1]=55
    change('C/browser.json',browser);check('C',True)
    assert (copy/'C/result.md').read_text().count('| 55 |')==4
    sample=dict(model='x',release='a',observations=[dict(id='B09.3',fact='x',weight=1,value=0,evidence='a')])
    newer=dict(sample,release='b',observations=[dict(sample['observations'][0],value=1)])
    assert delta(sample,newer,['x'])['delta']['improvement']==3
    assert delta(newer,sample,['x'])['delta']['regression']==-3
    assert delta(sample,newer)['delta']['evidence']==3
    assert delta(sample,dict(newer,model='y'))['delta']['method']==3
    assert delta(newer,dict(sample,observations=[dict(sample['observations'][0],value=None)]),expired=['x'])['delta']['expired']==-3
