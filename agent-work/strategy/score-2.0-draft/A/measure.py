"""Build the frozen pilot snapshot from its archived tests. No network or registry writes."""
import json
from pathlib import Path
import re
import sys
root = Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score, CAP

sha='7b5569a3437d1faa0d18a3ca1cf13003cc7aaf75'
def read(name):
    return (root/name).read_text(encoding="utf-8")
def require(ok, msg):
    if not ok:
        raise ValueError(msg)
def lines(name):
    return [json.loads(row) for row in read(name).splitlines()]

# Test numbers refer only to these TAP files, not a future node --test run.
tests={}
for file, total in [('vttA',44),('mapA',4),('saveA',6),('roundtrip',1),('truncate',1)]:
    s=read(file+'.tap')
    matches=re.findall(r'^ok (\d+) - (.+)$',s,re.M)
    require(len(matches)==total and '# fail 0\n' in s and '# skipped 0\n' in s and
            '# cancelled 0\n' in s, file)
    for num,name in matches:
        tests[file[0]+num]=(file+'.tap',name)
claims={
'A03.1':['r1','v32','v18','v44'],
'A03.2':['s4','s3'],
'A03.4':['s1','s5','v14','v34','t1'],
'A03.5':['m3','s4','s6'],
'A04.4':['v44','v44'],
'A04.5':['v44'],
'A05.1':['v13','v33','v38','v44'],
'A05.2':['v30','v38','v44'],
'A05.3':['v38','v38','v44'],
'A05.4':['v19']*4,
'A05.5':['v18','v44','v44','v37'],
'A06.2':['seeds']}
seeds=lines('seeds.ndjson')
require(seeds==[[s,['mainland','coast','auto'][(s-1)%3],'ok'] for s in range(1,1001)],"seed corpus")
tests['seeds']=('seeds.ndjson','Classic 1–200, контроль 201–1000')
from evidence import apply
anchors={'A03.1/4':'732-739','A04.4/1':'694-700','A04.4/2':'720-723',
         'A04.5/1':'715-723','A05.1/4':'689','A05.2/3':'749-752',
         'A05.3/3':'753-754','A05.5/2':'740-741','A05.5/3':'742-743'}
items=[]
report=['# Пилот A · 13 декабря 2026','',
        f'[Код {sha[:8]}](https://github.com/YuriyEmelyanov/Hexcrawl/tree/{sha}) · [Методика и нумерация](README.md) · [Протоколы](reproduce.md)','',
        'Номера после знака «№» соответствуют частям в методике. Для времени С это 10 сочетаний, для П — 5. Максимум строки равен пятой части веса направления. Пропуски не трактуются как нарушения.','',
        '| ID | Подтверждено | Не достигнуто | Неизвестно | Проверено, № | Осталось, № |',
        '|---|---:|---:|---:|---|---|']
rows=re.findall(r'^\| (A\d\d\.\d) \|',read('README.md'),re.M)
require(rows==[f'A{i:02}.{j}' for i in range(1,7) for j in range(1,6)],'30 IDs')
for k in rows:
    n=2 if k in ('A03.2','A06.1') else 10 if k.startswith('A01.') or k in ('A04.1','A04.2','A04.3') else 5
    proofs=claims.get(k,[])
    for i in range(1,n+1):
        m=dict(id=k,fact=f'{k}/{i}',weight=1/n,value=None)
        if i<=len(proofs):
            t=proofs[i-1]
            filename,title=tests[t]
            m.update(value=1,evidence=filename,test=title)
            if t=='v44':m['lines']='test/vttStaticRoomService.test.mjs#'+anchors[m['fact']]
        items.append(m)
apply(items,root,sha)
for k in rows:
    group=[r for r in items if r['id']==k]
    part=score(group)['A']
    a=part['confirmed']
    nums=lambda x: ', '.join(map(str,x)) or '—'
    report.append(f"| {k} | {a:g} | {part['unmet']:g} | {CAP[k]-a-part['unmet']:g} | {nums(i for i,r in enumerate(group,1) if r['value'] is not None)} | {nums(i for i,r in enumerate(group,1) if r['value'] is None)} |")
tot=score(items)['A']
require(sum(tot.values())==150 and all(k in rows for k in claims),'weights')
a=tot['confirmed']
report.insert(4,f'**Подтверждено {a:g} из 150. Недобор {tot["unmet"]:g}. Неизвестно {tot["unknown"]:g}.** Доля покрытия {100*(150-tot["unknown"])/150:.1f}%. Смешанный результат браузерного восстановления описан в [протоколе](reproduce.md). Общую надёжность по этому числу оценивать рано.\n')
report+=['', '## Изменение весов\n\nНа тех же 184 частях рост с 39 до 46,2 (+7,2) объясняется только весами. Не включать в результат разработки. [До пересчёта](https://github.com/YuriyEmelyanov/Hexcrawl/blob/89775e53d28ffc4b9f21f7be693eb80e65c9c27b/agent-work/strategy/score-2.0-draft/A/result.md).\n\n## Локальный прогон без начисления баллов','',
         'Новый контекст Chromium, локальная сборка, ограничение через CDP. p95 — 29-й из 30. Время в миллисекундах.','',
         '| Мбит/с и latency | Открытие p95 | Максимум | Первый регион p95 | Максимум |',
         '|---|---:|---:|---:|---:|']
records=lines('time.ndjson')[1:]
require(len(records)==60,'time samples')
for speed,latency in [(50,40),(10,150)]:
    g=[x for x in records if (x['mbps'],x['latency'])==(speed,latency)]
    require([r['seed'] for r in g]==list(range(1,31)) and not any('error' in r for r in g),'timing')
    o,p=[sorted(x[k] for x in g) for k in ('open','region')]
    report.append(f"| {speed} / {latency} мс | {o[28]} | {o[-1]} | {p[28]} | {p[-1]} |")
report+=['','Источник — [60 измерений](time.ndjson). Отдельно проверены [1000 входов](seeds.ndjson) начального региона Classic. В оценку вошло только первое семейство A06.2.','']
snapshot=dict(model='2.0-draft-A2',release=sha,observations=items)
for file,data in [('result.md','\n'.join(report)),('snapshot.json',json.dumps(snapshot,ensure_ascii=False,indent=2)+'\n')]:
    if '--check' in sys.argv:
        require(data==read(file),file)
    else:
        (root/file).write_text(data,encoding='utf-8')
print(tot)
