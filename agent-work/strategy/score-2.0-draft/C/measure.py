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
impression={}
for k in sorted({r['id'] for r in rows if r['id'].startswith('C04')}):
    cells=[c[3] for c in report if c[0]==k and c[1] in ('old','peer')]
    counts={x:sum(cell.get(x,0) for cell in cells) for x in ('win','tie','loss')}
    margin=counts['win']-counts['loss']
    label='unknown' if len(cells)!=4 else 'parity' if not margin else 'more_wins' if margin>0 else 'more_losses'
    impression[k]=dict(counts,comparison=label)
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
out+=['','## Измерения Chromium','','| Окно | Поверхность видна | Действия до перехода | Старт | Tab до ввода | Панель | Передача жестом |','|---|---|---:|---:|---:|---|---|']
for k,r in raw.items():
    out.append('| '+' | '.join(('да' if x else 'нет') if isinstance(x,bool) else str(x) for x in [k,r['surface'],r['move'],r['start'],r['keyboard'][1],r.get('panel','—') if k.startswith('pc') else '—',r['dragged'] if all(r['transfer'][:2]) else '—'])+' |')
out+=['','Цель первого перехода ≤ 2 действий. [Полевые результаты по вариантам и устройствам](field-summary.json).',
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
out+=['','При пустой выборке полевой результат неизвестен. Открыты экранная клавиатура телефона и реальное увеличение до 200%. Проверка иконок ограничена пятью вкладками мастера. Для C05.1 и C05.3 на телефоне использована эмуляция. Независимый повтор не проводился.']
for name,body in [('field-summary.json',json.dumps({'cells':report,'impression':impression},ensure_ascii=False,indent=2)),('result.md','\n'.join(out)),('snapshot.json',json.dumps(dict(model='2.0-draft-C1',release=release,observations=rows),ensure_ascii=False,indent=2))]:
    path=root/name
    if '--check' in sys.argv:assert path.read_text()==body+'\n',name
    else:path.write_text(body+'\n')
print(totals['C'],report)
