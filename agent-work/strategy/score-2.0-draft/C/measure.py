"""Rebuild pilot C and cross-check A, B and C at full precision."""
from pathlib import Path
import json,sys
from field import collect
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score, CAP
release='7b5569a3437d1faa0d18a3ca1cf13003cc7aaf75'
raw=json.loads((root/'browser.json').read_text())['results']
rows,report=collect(root/'field.csv')
def add(k,key,passed,w=.25):
    rows.append(dict(id=k,fact=k+'/'+key,weight=w,value=None if passed is None else int(passed),evidence='browser.json#results/'+key))
catalog={'hexcrawl':('Гекскроул','Hexcrawl'),'chat':('Чат','Chat'),
         'characters':('Персонажи','Characters'),'reference':('Справочник','Reference library'),
         'settings':('Настройки','Settings')}
for d in ['pc','phone']:
    icons=[]
    for lang in ['ru','en']:
        key=d+'-'+lang
        r=raw[key]
        assert r['locale']==lang.upper()
        add('C02.1',key,r['generated']>0)
        add('C02.2',key,all(r['info'][:2]) and r['surface'])
        add('C02.3',key,r['move']<=2)
        if d=='pc':add('C02.4',key+'/panel',r['panel'])
        eligible=all(r['transfer'][:2])
        add('C02.4',key+'/transfer',r['dragged'] if eligible else None,.125)
        add('C02.5',key,r['start']<=3)
        if d=='phone':add('C05.1',key,r['rotate']==[[True,True,844,'0,0'],[True,True,390,'0,0']],.5)
        add('C05.2',key,all(r['input']) and r['enabled'] and r['keyboard'][2] if d=='pc' else None)
        add('C05.3',key,r['keyboard'][2] and r['typed']=='Camp')
        add('C05.4',key,None)
        icons.append({a[0]:a for a in r['tabs']})
    for name,pair in catalog.items():
        a,b=[t[name] for t in icons]
        ok=a[4]==b[4] and bool(a[4]) and len({t[4] for t in icons[0].values()})==5
        add('C05.5',d+'-ru/tabs/'+name,ok and a[1]==a[2]==pair[0] and b[1]==b[2]==pair[1],.1)
prior=[]
for block in 'AB':
    data=json.loads((root.parent/block/'snapshot.json').read_text())
    assert data['release']==release
    prior.extend(data['observations'])
totals=score(prior+rows)
keys=sorted(k for k in CAP if k.startswith('C'))
assert len(keys)==30 and set(keys)=={r['id'] for r in rows}
out=['# Пилот C · 13 декабря 2026','','[Условия и пороги](README.md) · [Протокол браузера](browser.json) · [Повтор](reproduce.md) · [Снимок](snapshot.json)','',
     'Сборка [#554](https://github.com/YuriyEmelyanov/Hexcrawl/commit/'+release+'). Мастер и подключённый локально игрок. Chromium с двумя размерами окна и сенсорным вводом. Без физических телефонов и участников.','','| Блок | Подтверждено | Не выполнено | Неизвестно | Вес |','|---|---:|---:|---:|---:|']
for block in ['A','B','C','ABC','DE','ABCDE']:
    vals=[sum(totals[b][f] for b in block) for f in ('confirmed','unmet','unknown')]
    out.append('| '+block+' | '+' | '.join(f'{v:.2f}' for v in vals)+f' | {sum(vals):.0f} |')
out+=['','Это нижняя граница. Изменение суммы за счёт новых измерений не означает улучшения продукта. На момент этого среза D и E ещё не проходили оценку.','','## Что мешает мастеру','',
'1. **Описание.** Гекс 0/0 выбран, но свойство «Поверхность» ниже видимой области во всех четырёх случаях. В RU координаты начинаются на высоте 915 из 936 пикселей на ПК и 1517 из 844 на телефоне. [Экран ПК](info-pc-ru.jpg) · [Сенсорное окно](info-phone-ru.jpg).',
'2. **Первый переход.** Включить движение, выбрать соседа, подтвердить. Три действия при цели два. Последующие переходы здесь не измерялись.',
'3. **Вещь.** Перетаскивание не изменило общие запасы. Команда передачи, выбор получателя и сохранение сработали. Игрок увидел рацион. Перенос панели на ПК прошёл за один жест.',
'','Случайный регион получен одним нажатием, старт на готовой карте занял три действия. С клавиатуры сообщение отправлено во всех вариантах. После выбора чата потребовалось десять нажатий Tab до поля. Проверка оценивает возможность завершить задачу, длина пути остаётся отдельным наблюдением.',
'','## Все позиции','', 'В ячейке указаны подтверждённые баллы из пяти. В скобках указаны баллы без данных. Прочерк означает отсутствие измерений.','','| Раздел | .1 | .2 | .3 | .4 | .5 | Всего из 25 |','|---|---:|---:|---:|---:|---:|---:|']
for i,title in enumerate(['Знакомство','Короткий путь','Читаемость','Впечатление','Устройства','Внимание мастера'],1):
    cells=[];total=0;unknown=0
    for k in keys[(i-1)*5:i*5]:
        group=[r for r in rows if r['id']==k]
        assert abs(sum(r['weight'] for r in group)-1)<1e-8
        t=score(group)['C'];v=t['confirmed'];u=t['unknown']-145
        total+=v;unknown+=u
        cells.append('—' if u==5 else f'{v:.2f}'+(f' ({u:.2f})' if u else ''))
    out.append(f'| C0{i} {title} | '+' | '.join(cells)+' | '+('—' if unknown==25 else f'{total:.2f}')+' |')
out+=['','До исследования не оценены C01, C03, C04 и C06. Также открыты экранная клавиатура телефона и реальное увеличение до 200%. Проверка иконок ограничена пятью вкладками мастера. Для C05.1 и C05.3 на телефоне использована эмуляция. Независимый повтор не проводился.']
for name,body in [('result.md','\n'.join(out)),('snapshot.json',json.dumps(dict(model='2.0-draft-C1',release=release,observations=rows),ensure_ascii=False,indent=2))]:
    path=root/name
    if '--check' in sys.argv:assert path.read_text()==body+'\n',name
    else:path.write_text(body+'\n')
print(totals['C'],report)
