"""Reproduce the reweighted B2 snapshot. Uses only local, pinned evidence."""
from pathlib import Path
import json,re,sys
from fractions import Fraction as F
from decimal import Decimal as D
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score, CAP, B_WEIGHTS
def read(p): return (root/p).read_text(encoding="utf-8")
def check(cond,label):
    if not cond: raise ValueError(label)
def emit(p,s):
    if '--check' in sys.argv: check(read(p)==s,p)
    else: (root/p).write_text(s,encoding="utf-8")
def series(f):
    a=[json.loads(line) for line in read(f).splitlines()]
    check([x['seed'] for x in a]==list(range(1,31)),f)
    return a
refs={}
for group,path,n in [('T','b.tap',227),('R','../A/regression.tap',243)]:
    data=read(path)
    cases=re.findall(r'^ok (\d+) - (.+)$',data,re.M)
    check(len(cases)==n and '# fail 0\n' in data and '# skipped 0\n' in data and '# cancelled 0\n' in data,path)
    for num,name in cases: refs[group+num]=(path,name)
for code,path,test in [('I','vtt-inventory.txt','Inventory browser flow:'),('M','map-export.txt','isolated imports passed'),('X','mapPlus.txt','isolated imports passed')]:
    check(test in read(path),path)
    refs[code]=(path,test)
u=json.loads(read('union.json'))
check(u['seeds']==u['viable']==10000 and not any(u['counts'].values()) and not u['failures'],'union')
g=series('geo.ndjson')
check(all(x['same'] and x['valid'] and not x['duplicates'] for x in g),'geometry')
check(any(len(x['flows'])>1 for x in g) and {'road','trail'}=={t for x in g for t in x['types']},'variety')
k=series('contrast.ndjson')
check(all(x['plain']['size']>0 and (x['plain']['sites'] or x['plain']['center']) and x['land']['sea']==0 and x['coast']['coast'] and x['coast']['sea']>0 for x in k),'contrast')
d=json.loads(read('delta.json'))
check(len({d['fork'],d['mouth'],d['secondMouth']})==3,'delta')
for tag,p in [('U','union.json'),('G','geo.ndjson'),('K','contrast.ndjson'),('D','delta.json')]:
    refs[tag]=(p,tag)

# Case results are mapped to observations, not the number of tests.
check(min(json.loads(read('png.json'))['dimensions'])>100,'png')
refs['P']=('png.json','PNG decoded')
geoEvidence={
'REG-01':'U','REG-02':'U','REG-03':'U','REG-04':'U',
'RIV-001':'G','RIV-002':'T104','RIV-004':'T83 T103','RIV-005':'T103 T105 T106',
'RIV-007':'T91 T109','RIV-008':'T96 T110','RIV-009':'T111','RIV-010':'T112',
'RIV-012':'T80 T113','RIV-013':'T74 T77 T117','RIV-014':'T114 T73','RIV-015':'T91 T94',
'RIV-016':'G T86 T120','RIV-017':'T70 T71 T72 T84','RIV-018':'T97 T118',
'RIV-019a':'T90','RIV-019b':'D','WAT-05':'T24 T25 R41',
'PATH-01':'G','PATH-02':'T123 T124 T125 T126 T127','PATH-04':'T123 T124 T125 T126 T127',
'PATH-05':'G','PATH-07':'T67 T68 T69','PATH-08':'T18 T21 T22'}
names=['Регионы','Реки','Берега','Дороги','Биомы']
parts={}
for n in range(1,6):
    parts[f'B01.{n}']=(names[n-1],[])
    target=parts[f'B01.{n}'][1]
    source=read(f'../../../score/rules/S01-C0{n}.md')
    for line in source.splitlines():
        if not re.match(r'^\| (REG|RIV|WAT|PATH|BIO)-\d+ ',line):continue
        cells=[v.strip() for v in line.strip('|').split('|')]
        code=cells[0]
        if code in ('PATH-10','PATH-11','WAT-03'):continue
        label=cells[1] if n<3 else cells[1].split('. ')[0]
        if code=='WAT-02':label='Построение островов'
        if n==1:weight=F([2850,1900,2375,2375,900,700,400][int(code[-1])-1])
        else:weight=F(cells[3 if n==2 else 2].replace(',','.'))
        split={'REG-07':['выбор озера','граница после чтения'],'WAT-02':['ручной остров','остров в озере','остров у берега','архипелаг'],'RIV-019':['ручная','автоматическая'],'RIV-003':['спуск','долина']}.get(code)
        for i,suffix in enumerate(split or ['']):
            ident=code+('abcd'[i] if split else '')
            target.append((ident,label+(' — '+suffix if suffix else ''),weight/len(split or ['']),geoEvidence.get(ident,'')))
    check(sum(t[2] for t in target)==[11500,88,70,87,80][n-1],n)
for line in read('cases.txt').splitlines():
    k,name,*cases=line.split('|')
    if k in ('B03.3','B03.4','B03.5'):
        parts[k]=None
        continue
    check(len(cases)==5 and k not in parts,k)
    parts[k]=(name,[(str(i),v.partition('@')[0],F(1),v.partition('@')[2]) for i,v in enumerate(cases,1)])
# Detailed legacy cases replace the five flat examples for B03.3–5.
def legacy(n):
    return [[x.strip() for x in l.strip().strip('|').split('|')] for l in
            read(f'../../../score/rules/S03-C0{n}.md').splitlines() if l.startswith('| ')][1:]
locks=[]
edit=[]
proofs={'EDIT-01':'R10 R27','EDIT-03':'R10','EDIT-06':'T24 T25','EDIT-08':'T54','EDIT-09':'T5',
        'DEP-01':'R31','DEP-02':'R32','DEP-06':'T62','DEP-09':'T58',
        'DEP-10':'R34','DEP-12':'R50 R51','RER-16a':'R237','RER-16b':'R40 R67',
        'UNDO-01':'R10 R17 R26','UNDO-02':'R19 R21','UNDO-03':'R9 R10',
        'UNDO-04':'R16','UNDO-05':'R10'}
for code,category,label,w in legacy(1):
    edit.append((code,label,F(w)/4,proofs.get(code,'')))
for label,condition,_,_ in legacy(4):
    code='DEP-'+label[:2]
    edit.append((code,condition,F(2),proofs.get(code,'')))
for code,label,w,_ in legacy(2):
    k=int(code[-2:])
    variants={12:['пороги','водопады'],16:['новый вариант','внешние правки'],
              26:['путь','русло'],27:['POI','пути','реки','местность','названия']}.get(k,[''])
    for j,suffix in enumerate(variants):
        tag=code+('abcde'[j] if suffix else '')
        text=label.replace(': ',' — ')+(' / '+suffix if suffix else '')
        (edit if k<25 else locks).append((tag,text,F(w)/len(variants),proofs.get(tag,'')))
check(sum(t[2] for t in edit)==95 and sum(t[2] for t in locks)==5,'editor weights')
parts['B03.3']=('Защита объектов и слоёв',locks)
parts['B03.4']=('Правки, связи и перегенерация',edit)
parts['B03.5']=('Обратимость',[(code,label,F(w),proofs.get(code,'')) for code,_,label,w in legacy(5)])

check(list(parts)==[f'B{i:02}.{j}' for i in range(1,13) for j in range(1,6)],'60 positions')
block=['География','Рост карты','Авторство','Различие миров','Готовое место','Справочники','Совместная игра','Экспедиция','Герои','Живой мир','Память кампании','Переносимость']
a=json.loads(read('../A/snapshot.json'))
items=[]
index=['# B · Проверки и доказательства','',
       '[Методика](README.md) · [Результаты](result.md) · [Как повторить](reproduce.md)','',
       '«?» означает отсутствие зачётного доказательства. Код в правой колонке означает выполненную проверку. Суммы округлены только для показа. Полные названия проверок хранятся в [JSON](snapshot.json). Номера T и R соответствуют строкам ok в указанных протоколах.']
for key,(title,tests) in parts.items():
    if key.endswith('.1'):index+=['',f'## {key[:3]} · {block[int(key[1:3])-1]}','']
    index+=['',f'### {key} · {title}','','| № | Что требуется получить | Макс. | Протокол |','|---|---|---:|---|']
    total=sum(t[2] for t in tests)
    cum=F(0);prev=0
    for code,label,w,proof in tests:
        # Rounded cumulative endpoints avoid exceeding 1 for periodic fractions.
        cum+=w/total
        end=round(cum*10**12)
        value=(end-prev)/10**12
        prev=end
        sources=[refs[q] for q in proof.split()]
        obj=dict(id=key,fact=key+'/'+code,condition=label,weight=value,value=1 if sources else None)
        if sources:
            obj.update(evidence=', '.join(dict.fromkeys(x[0] for x in sources)),tests=[x[1] for x in sources])
        items.append(obj)
        links=' '.join(f'[{q}]({refs[q][0]})' for q in proof.split()) or '?'
        index.append(f'| {code} | {label} | {float(F(CAP[key])*w/total):.4f} | {links} |')
    check(end==10**12,key)
check(set(geoEvidence)=={r['fact'].split('/')[1] for r in items if r['id'].startswith('B01') and r['value']},'geography')
def summary(group):
    rows=[r for r in items if r['id'].startswith(group)]
    return score(rows)['B']['confirmed'],len(rows),sum(r['value'] is not None for r in rows)
points,count,verified=summary('B')
allscore=score(a['observations']+items)
check(count==375 and verified==134 and a['release']=='7b5569a3437d1faa0d18a3ca1cf13003cc7aaf75','pilot scope')
old=sum(D(str(r['weight']))*5*(r['value'] or 0) for r in items)
check(old==D('106.652235758410') and points==D('96.713130061774'),'B1 and B2')
check(allscore['A']['confirmed']==D('46.2') and sum(allscore['total'].values())==1000,'AB')
out=['# Пилот B · 13 декабря 2026','',f'**Подтверждено {points:.2f} из 300, без зачётных данных {300-points:.2f}.** Пройдено {verified} из {count} проверок с разными весами. В зачётном наборе B нет установленных провалов. Пустые позиции включают ещё не реализованные сценарии и функции без достаточного теста. Это нижняя граница.','',
'[Открыть все условия](checks.md) · [Методика](README.md) · [Пересчитать](reproduce.md)','',
f'На тех же данных [прежняя версия](https://github.com/YuriyEmelyanov/Hexcrawl/blob/8d4bbe4a149c1981600f428eba10a6707920d39a/agent-work/strategy/score-2.0-draft/B/result.md) давала {old:.2f}. Изменение {points-old:+.2f} вызвано только перераспределением весов. В разработку и регрессии эта разница не входит.','',
'| Раздел | Было из 25 | Новый максимум | Подтверждено | Изменение | Неизвестно | Проверок принято |','|---|---:|---:|---:|---:|---:|---:|']
for i,name in enumerate(block,1):
    k=f'B{i:02}'
    val,n,v=summary(k)
    cap=B_WEIGHTS[i-1]
    prev=val*25/cap
    out.append(f'| {k} {name} | {prev:.2f} | {cap} | {val:.2f} | {val-prev:+.2f} | {cap-val:.2f} | {v}/{n} |')
out.append(f'| **B** | **{old:.2f}** | **300** | **{points:.2f}** | **{points-old:+.2f}** | **{300-points:.2f}** | **{verified}/{count}** |')
combined=allscore['total']['confirmed']
out+=['', '## Сводка модели 2.0', '',f'В блоке A подтверждено 46,20 из 150. Сумма A и B изменилась с {old+D("46.2"):.2f} до **{combined:.2f} из 450**. Внутри этих блоков непроверенный вес равен {450-combined:.2f}. На этапе B до [пилота C](../C/result.md) оставались три блока весом 550. На тот момент без подтверждения было {1000-combined:.2f} из 1000. Итоги рассчитаны до округления.']
out+=['','## По позициям','', 'У каждой позиции одна пятая веса раздела. Номера перечислены в [каталоге](checks.md).','',
      '| ID | Позиция | Баллы / максимум | Осталось проверить |','|---|---|---:|---|']
for k,(name,tests) in parts.items():
    left=', '.join(code for code,_,_,proof in tests if not proof) or '—'
    out.append(f'| {k} | {name} | {summary(k)[0]:.2f} / {CAP[k]} | {left} |')
emit('result.md','\n'.join(out)+'\n')
emit('checks.md','\n'.join(index)+'\n')
emit('snapshot.json',json.dumps(dict(model='2.0-draft-B2',release=a['release'],observations=items),ensure_ascii=False,indent=2)+'\n')
print(points,count,verified)
