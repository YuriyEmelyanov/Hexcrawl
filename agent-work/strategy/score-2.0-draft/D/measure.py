"""Recalculate the implementation review against the pinned researcher cohort."""
from pathlib import Path
from decimal import Decimal as D
from fractions import Fraction as F
import sys,json,re,hashlib
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score,CAP
release='7b5569a3437d1faa0d18a3ca1cf13003cc7aaf75'
def read(p):return (root/p).read_text()
def load(p):return json.loads(read(p))
ref='../../../research/top20-l1/'
games=sorted(load(ref+'index.json')['games'],key=lambda x:x['create_rank'])
assert [g['create_rank'] for g in games]==list(range(1,21))
cards=load('hero20.json');catalog=load('catalog.json')
marks={};keys={}
for line in read('map.tsv').splitlines()[1:]:
    game,key,rid,tag=line.split('\t')
    assert keys.setdefault(game,key)==key and rid not in marks.setdefault(game,{})
    marks[game][rid]=tag
assert len(set(keys.values()))==20
assert {g['game_id'] for g in games}==set(cards)==set(marks) and len(cards)==20
def tests(path):return {int(n):s for n,s in re.findall(r'^ok (\d+) - (.+)$',read(path),re.M)}
G,V,K=map(tests,['map-pass.txt','allv.tap','target.tap'])
assert (len(G),len(V),len(K))==(147,91,17)
assert all(x in V for x in [57,1,13,35,88])
assert catalog["seers"]==catalog["myth"]==catalog['material']==72 and len(catalog['knave'])==4
assert all(x==dict(size=100,filled=100) for x in catalog['knave'].values())
assert {x['seed'] for x in catalog['draws']}=={0,5,42} and len(catalog['draws'])==3
assert all(x['table'] in catalog['knave'] and 1<=x['row']<=100 and 1<=x['d100']<=100 for x in catalog['draws'])
browser=load('browser.json')
assert browser['crows'] and browser['grid']==6 and browser['home']==browser['later']
assert len(browser['home'])==1 and browser['home'][0][1]['prosperity']==0 and len(browser['home'][0][1]['buildings'])==6
assert browser['range']=={'4,-2':'clear','3,-2':'clear','2,-2':'present'} and 'beacon' in K[4]
assert load('environment.json')[-1][-1]==['coast','forest','highlands']
assert {'assigned-hero-name','assigned-hero-description'}<=set(browser['fields']) and 'Создать героя' in browser['options']
assert 'kingdom quotas' in read('tests.txt')
extra={'S':('tests.txt','Масштаб и детализация 1 миля, геометрия конкретной системы отдельно'),
'M':('tests.txt','Королевство, квоты, барьеры и сохранение на трёх seed'),
'T':('catalog.json','Провидец у святилища, проверены 72 пары d6 и d12. Цепочка с рыцарем отдельно'),
'C':('browser.json','Classic с Crows, базовый шаг 6'),
'H':('browser.json','Домашняя деревня, нулевое процветание и шесть построек при расширении'),
'E':('environment.json','Пересекающиеся признаки среды на пяти примерах'),
'B':('browser.json','Граница отдельного маяка I и тест №4 для деревни'),
'X':('','Соответствие не подтверждено')}
def evidence(tag):
    if tag in extra:return extra[tag]
    t,path={'G':(G,'map-pass.txt'),'V':(V,'allv.tap'),'K':(K,'target.tap')}[tag[0]]
    return path,t[int(tag[1:])]
def fmt(a):return str((D(a.numerator)/a.denominator if isinstance(a,F) else D(a)).quantize(D("0.01"),rounding="ROUND_HALF_UP"))
def clean(s):return ' '.join(str(s).split()).replace('|','/').replace('<','&lt;')
def fraction(x):return round(float(x),12)
def output(file,body):
    if '--check' in sys.argv:assert read(file)==body+'\n',file
    else:(root/file).write_text(body+'\n')
ledger=['# Сопоставление правил и реализации', '', 'Первый столбец содержит ID исследователя. Ссылка над таблицей ведёт к полным входам и ожидаемым результатам. Процент — экспертная доля закрытой операции. Код ведёт к наблюдению, общей проверке или компоненту. [Шкала и ограничения](README.md).']
rows=[];summary=[];count=excluded=0;hashes={};levels={}
for g in games:
    game=g['game_id'];rank=g['create_rank']
    key=keys[game]
    file=ref+g['ref'];source=load(file)
    hashes[game]=hashlib.sha256(read(file).encode()).hexdigest()
    assert source['game_id']==game
    rules=[x for x in source['rows'] if x['disposition']=='keep_L1']
    excluded+=len(source['rows'])-len(rules)
    assert set(marks[game])=={x['id'] for x in rules}
    tags=[marks[game][x['id']] for x in rules]
    assert len(tags)==len(rules)>0,(game,len(tags),len(rules))
    assert set(['description','id','name','revision'])<=set(cards[game]['fields']) and cards[game]['quantity']==2
    ledger+=['',f"## {key} · [{g['name']}]({file})",'',f"После повторного подключения сохранена запись «{cards[game]['description']}» и две единицы запаса. [Данные](hero20.json).",'',
    '| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |','|---|---|---:|---|']
    parts=[F(0)]*5
    def add(j,label,weight,pct,link,failed=False):
        parts[j-1]+=F(weight)*pct/50
        rows.append(dict(id=key+'.'+str(j),fact=f'{key}.{j}/{game}/{label}',weight=fraction(weight),value=0 if failed else 1 if pct else None,evidence=link))
    for x,tag in zip(rules,tags):
        pct,code=re.fullmatch(r'(100|75|50|25|5|0)([A-Z]+[0-9]*)',tag).groups()
        pct=int(pct);levels[pct]=levels.get(pct,0)+1
        path,why=evidence(code)
        op=x['operational_requirement']
        title=op.get('trigger_or_user_action') or op.get('product_operation') or x['source']['recorded_facts']
        link=f'[{code}]({path})' if path else '—'
        ledger.append(f"| {x['id']} | {clean(title)[:135]} | {str(pct)+'%' if pct else '—'} | {link} {clean(why)} |")
        parts[0]+=F(2*pct,100*len(rules))
        count+=1
    # Allocate the repeating fractions at direction level to preserve exactly 2 points.
    confirmed=D(str(fraction(parts[0]/2)))
    for suffix,w,v in [('supported',confirmed,1),('open',1-confirmed,None)]:
        if w:rows.append(dict(id=key+'.1',fact=key+'.1/'+game+'/'+suffix,weight=float(w),value=v,evidence='operations.md#'+key))
    def slot(j,name,share,pct,proof,miss=False):
        w=F(share,100)
        if pct:add(j,name,w*pct/100,100,proof)
        if pct<100:add(j,name+'-rest',w*(100-pct)/100,0,"browser.json#form" if miss else '',miss)
    slot(2,'move',20,5,'allv.tap#57')
    slot(2,'time',20,5,'allv.tap#1')
    slot(2,'other',60,0,'')
    slot(3,'sheet',10,5,'hero20.json#'+game,game=='CROWS' and len(browser['fields'])==2 and len(cards[game]['fields'])==4)
    slot(3,'gear',10,5,'hero20.json#'+game)
    slot(3,'roll',20,5,'allv.tap#13')
    slot(3,'other',60,0,'')
    slot(4,'sites',20,50 if game in ('KNAVE2','MB') else 0,'catalog.json')
    slot(4,'details',20,50 if game in ('KNAVE2','MB') else 0,'catalog.json')
    slot(4,'other',60,0,'')
    slot(5,'resume',20,5,'hero20.json#'+game)
    slot(5,'other',80,0,'')
    summary.append([rank,key,g['name'],len(tags),*parts,sum(parts)])
assert count==206 and excluded==6
for k in CAP:
    if k.startswith('D'):assert sum(D(str(r['weight'])) for r in rows if r['id']==k)==1,k
prior=[]
for b in 'ABC':
    data=load('../'+b+'/snapshot.json')
    assert data['release']==release
    prior+=data['observations']
t=score(prior+rows)
assert abs(float(t['D']['confirmed'])-float(sum(x[-1] for x in summary)))<1e-9
out=['# Поддержка 20 НРИ · срез #554','','[Методика](README.md) · [206 операций с доказательствами](operations.md) · [Повтор](reproduce.md) · [Снимок](snapshot.json)','',
'Порядок исследователя. У каждой игры пять направлений по 2. Прочерк означает отсутствие зачётного наблюдения. Итог округлён после сложения.','','| № | ID | Игра | Операций карты | Карта | Вылазка | Механики | Материалы | Связность | Из 10 |','|---:|---|---|---:|---:|---:|---:|---:|---:|---:|']
for rank,k,name,n,*values in summary:
    out.append(f'| {rank} | {k} | {name} | {n} | '+' | '.join(fmt(v) if v else '—' for v in values)+' |')
out+=['| | | **Итого** | 206 | '+' | '.join(fmt(sum(x[i] for x in summary)) for i in range(4,10))+' |','','## Пересчёт','','| Блоки | Подтверждено | Не выполнено | Неизвестно | Вес |','|---|---:|---:|---:|---:|']
for blocks in ['ABC','D','ABCD','ABCDE']:
    vals=[sum(t[b][f] for b in blocks) for f in ('confirmed','unmet','unknown')]
    out.append('| '+blocks+' | '+' | '.join(fmt(v) for v in vals)+f' | {sum(vals):.0f} |')
out+=['','Разметка операций карты по уровням поддержки','','| Доля | Операций |','|---|---:|']+[f'| {str(p)+"%" if p else "Без зачёта"} | {levels.get(p,0)} |' for p in (100,75,50,25,5,0)]
out+=['','Общая карточка героя даёт 0,01 на игру и 0,20 на все двадцать. Недобор по листу Crows подтверждается только для проверенного состава формы. По остальным играм отсутствие автоматизации не объявляется доказанным провалом без профильного прогона.',
'','[Предыдущий пилот](https://github.com/YuriyEmelyanov/Hexcrawl/blob/823f2bb58239a76ad04718152496fdc4096f1139/agent-work/strategy/score-2.0-draft/D/result.md) учитывал только Crows и другой состав проверок карты. Изменение вызвано охватом и методикой. Релиз тот же. [Сводка с блоком E](../E/result.md).']
output('operations.md','\n'.join(ledger))
output('result.md','\n'.join(out))
output('snapshot.json',json.dumps(dict(model='2.0-draft-D2',release=release,research=hashes,observations=rows),ensure_ascii=False,indent=2))
print(t['D'],t['total'])
