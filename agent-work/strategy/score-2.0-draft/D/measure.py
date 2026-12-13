from pathlib import Path
import json,sys
from decimal import Decimal as D
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score,CAP
def read(path):
    return json.loads((root/path).read_text())
release='7b5569a3437d1faa0d18a3ca1cf13003cc7aaf75'
raw=read('browser.json')
env=read('environment.json')
tap=(root/'target.tap').read_text()
assert '# pass 17\n' in tap and '# fail 0\n' in tap
assert raw['crows'] and raw['center']=={'q':3,'r':-2}
owner,home=raw['home'][0]
buildings=home['buildings']
types={b['type'] for b in buildings}
assert raw['standalone']['poi:1:4,-2']==dict(type='beacon',level=1)
checks={}
def case(name,ok,source):
    assert name not in checks
    checks[name]=(int(ok),source)
case('1/1a',len(raw['home'])==1 and owner=='poi:1:3,-2' and raw['kind']=='village' and home['home']
     and home['prosperity']==0 and len(types)==len(buildings)==6
     and {'smithy','crypt','shop','inn','temple'}<=types and 'crowsGuild' in types
     and all(b['level']==1 for b in buildings),'browser.json#home')
case('1/1b',raw['regions']>=2 and raw['later']==raw['home'],'browser.json#later')
case('1/2a',raw['grid']==6,'browser.json#grid')
case('1/2b',env==[['open_plains',1,False,['plains']],['snow_mountains',3,False,['cold','highlands']],
     ['semi_desert',1,False,['desert']],['swamp_forest',1,False,['forest','swamp']],
     ['hilly_woodland',2,True,['coast','forest','highlands']]],'environment.json')
for k,n,prefix in [('1/3a',5,'Crows generates distinct'),('1/3b',6,'Crows building replacement'),('1/4b',4,'Crows village beacon')]:
    assert f'ok {n} - {prefix}' in tap
    case(k,True,'target.tap#'+str(n))
case('1/4a',raw['range']=={'4,-2':'clear','3,-2':'clear','2,-2':'present'},'browser.json#range')
if 'Создать героя' in raw['options'] and raw['fields']==['assigned-hero-name','assigned-hero-description'] and not any('генерир' in s.lower() for s in raw['options']):
    case('3/1a',False,'browser.json#options,fields,form')
rows=[]
for i in range(1,21):
    for j in range(1,6):
        k=f'D{i:02}.{j}'
        for suffix in ([str(n)+v for n in range(1,6) for v in 'ab'] if i==1 else ['open']):
            value,evidence=checks.get(str(j)+'/'+suffix,(None,''))
            rows.append(dict(id=k,fact=k+'/'+suffix,weight=.1 if i==1 else 1,value=value,evidence=evidence))
assert len(rows)==145 and len(checks)==sum(r['value'] is not None for r in rows)
for k in CAP:
    if k.startswith('D'):assert sum(D(str(r['weight'])) for r in rows if r['id']==k)==1
prior=[]
for b in 'ABC':
    data=read('../'+b+'/snapshot.json')
    assert data['release']==release
    prior+=data['observations']
totals=score(prior+rows)
out=['# Пилот D · 13 декабря 2026','','[Профиль Crows и 50 случаев](README.md) · [Прогон](reproduce.md) · [Данные](snapshot.json) · [Сборка](https://github.com/YuriyEmelyanov/Hexcrawl/commit/'+release+')','',
'| Профиль | Подтверждено | Не выполнено | Неизвестно | Вес |','|---|---:|---:|---:|---:|']
def line(name,a,b,c):
    out.append(f'| {name} | {a:.2f} | {b:.2f} | {c:.2f} | {a+b+c:.0f} |')
for i,name in enumerate(['Подготовка','Вылазка','Механики','Материалы','Связность'],1):
    t=score([r for r in rows if r['id']==f'D01.{i}'])['D']
    line(f'D01.{i} {name}',t['confirmed'],t['unmet'],t['unknown']-198)
t=totals['D']
line('D01 Crows PT3',t['confirmed'],t['unmet'],t['unknown']-190)
line('D02–D20 свободны',0,0,190)
for blocks in ['D','ABCD','ABCDE']:
    line(blocks,*(sum(totals[b][f] for b in blocks) for f in ('confirmed','unmet','unknown')))
out+=['','## Расшифровка D01','','| Случай | Баллы из 0,2 | Свидетельство |','|---|---:|---|']
for k,(v,ref) in sorted(checks.items()):
    out.append(f'| D01.{k} | {v*.2:.1f} | [{ref}]({ref.split("#")[0]}) |')
out+=['','Сохранены контрольные примеры подготовки карты. У игрока после команды создания открылись имя и описание. Полный герой одним действием не появился. Содержимое 36 строк и переход к вылазке отдельно не оценены.','',
'Свободные места и непроверенные процедуры не считаются провалами. E пока не оценён. Обновление нижней границы связано с расширением проверки на той же сборке. Готовность Crows 1.0 определяется [отдельным протоколом](../../crows-1.0/acceptance.md).']
for name,body in [('result.md','\n'.join(out)),('snapshot.json',json.dumps(dict(model='2.0-draft-D1',release=release,observations=rows),ensure_ascii=False,indent=2))]:
    if '--check' in sys.argv:assert (root/name).read_text()==body+'\n'
    else:(root/name).write_text(body+'\n')
print(totals['D'],totals['total'])
