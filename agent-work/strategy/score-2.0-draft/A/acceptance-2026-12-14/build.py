from rows import out
from pathlib import Path
from html import escape as e
import json
from decimal import Decimal
root=Path(__file__).parent
repo='https://github.com/YuriyEmelyanov/Hexcrawl'
sha='855be0249ccd3ee8dac2ec02a751e285287736a5'
base=repo+'/blob/'+sha+'/'
old=repo+'/blob/6ba8f7fb79eff81f084d1f610943cd3aecb8359e/agent-work/strategy/score-2.0-draft/A/'
dst='agent-work/strategy/score-2.0-draft/A/acceptance-2026-12-14/'
art=repo+'/blob/agent-operations/'+dst
ci=repo+'/actions/runs/49173610253/job/'
sources={
 'B':('CI · Chromium',ci+'151270022516'),'C':('CI · 619 тестов',ci+'151270022606'),'R':('CI · миры',ci+'151270022305'),
 'G':('Генерация',base+'test/browser/generation.smoke.mjs'),'S':('200 проверок ядра',art+'seeds.txt'),'W':('WebRTC',base+'test/browser/vtt-static.mjs'),
 'P':('Протокол комнаты',art+'probe.txt'),'I':('Запасы',base+'test/browser/vtt-inventory.mjs'),'L':('Замеры мира',art+'scale.txt'),
 'K':('Камера',base+'scripts/profile-large-map.mjs'),'F':('Поиск',base+'src/VttPlaceFields.tsx'),'J':('Архив',base+'scripts/vtt-preview/confirmed-route.mjs'),
 'V':('60 тестов VTT',art+'vtt.txt'),'T':('Совместимость',base+'test/saveSafety.test.mjs'),'D':('Прерывание',art+'faults.txt'),
 'O':('Транзакции',base+'scripts/vtt-static/room-store.mjs'),'X':('Три обрыва',old+'truncate.tap'),'H':('Экспорт гостя',base+'test/browser/vtt-place-cards.mjs'),
 'M':('Исходные условия',old+'README.md'),'Y':('Выкладка',repo+'/actions/runs/49220824348'),'Z':('200 продолжений',art+'chain.txt'),'N':('Диагностика',base+'test/generationDiagnostics.test.mjs')}
def fmt(n):return f'{n:.1f}'.replace('.0','').replace('.',',')
groups=['Быстродействие','Рост мира','Сохранность данных','Синхронизация','Границы доступа','Эксплуатация']
status=['Не реализовано','Частичное выполнение','Полное выполнение']
for r in out:
 r['passed']=r['bits'].count('1')
 r['state']=0 if not r['passed'] else 2 if r['passed']==len(r['bits']) else 1
 r['pct']=round(100*r['score']/r['max'])
 r['status']=status[r['state']]
 r['sources']=[sources[s] for s in r['src']]
assert sum(Decimal(str(r['score'])) for r in out)==Decimal('92.2')
(root/'acceptance.json').write_text(json.dumps(dict(sha=sha,method='2.0-A3',items=out),ensure_ascii=False,indent=2))
summary='';cards='';md=[]
for i,title in enumerate(groups):
 rows=out[5*i:5*i+5]
 score=sum(x['score'] for x in rows);cap=sum(x['max'] for x in rows)
 summary+=f'<a class="group" href="#A0{i+1}"><b>A0{i+1}　{title}</b><span>{fmt(score)} / {cap}　<strong>{fmt(score/cap*100)}%</strong></span><i><u style="width:{100*score/cap}%"></u></i></a>'
 cards+=f'<section id="A0{i+1}"><h2>A0{i+1}　{title} <small>{fmt(score)} из {cap}</small></h2>'
 md+=['','## A0'+str(i+1)+' · '+title+' · '+fmt(score)+' / '+str(cap),'']
 for r in rows:
  links=' '.join(f'<a href="{url}">{name} ↗</a>' for name,url in r['sources'])
  checks=''.join(f'<li class="b{v}"><b>{"Принято" if v=="1" else "Осталось"}</b> {e(k)}</li>' for k,v in zip(r['checks'],r['bits']))
  cards+=f"""<article data-state="{r['state']}" id="{r['id']}"><header><b>{r['id']}</b><h3>{e(r['name'])}</h3><span>{r['status']}</span><strong>{r['pct']}%</strong></header>
  <div class="body"><div><h4>Что проверено</h4>{e(r['fact'])}</div><div><h4>{'Как сохранить результат' if r['state']==2 else 'Как довести до 100%'}</h4>{e(r['fix'])}</div></div>
  <details><summary>{r['passed']} из {len(r['bits'])} условий · {fmt(r['score'])} из {r['max']} баллов</summary><ol>{checks}</ol></details><footer>{links}</footer></article>"""
  md+=['### '+r['id']+' · '+r['name'],'',f"**{r['status']} · {r['pct']}% · {fmt(r['score'])} / {r['max']}**",'',r['fact'],'',r['fix'],'']
  md+=['- ['+('x' if v=='1' else ' ')+'] '+k for k,v in zip(r['checks'],r['bits'])]
  md+=['',' · '.join(f'[{name}]({url})' for name,url in r['sources']),'']
 cards+='</section>'
method="""Стоимость A01–A06 сохранена на уровне 20, 20, 35, 30, 25 и 20 баллов. В каждой группе пять равновесных пунктов. Внутри пункта условия равны. Зачёт даёт единицу, открытое условие даёт ноль. Полное выполнение означает зачёт всех условий, частичное — части, «не реализовано» — отсутствие требуемого результата по всем условиям. Готовность A равна сумме взвешенных долей, делённой на 150. Доля 96 из 184 имеет другой знаменатель.

По поручению владельца изменены критерии приёмки. В A01 и A04.1–3 пять условий проверяют ход операции и измерения, ещё пять требуют сквозного норматива на каждом устройстве сразу в двух сетях. Для A02 отдельно оценены модель и интерфейс. A03 разделяет логику транзакции и фактическую запись браузера. В A04.5 итог гонки зависит от порядка действий. В A06.3–4 часть условий относится к службе комнаты и эталонным операциям. В A06.1 и A06.5 проверяется наличие работающего контроля и воспроизводимого отчёта. Предыдущий пилот 46,2/150 имел другие правила. Сравнение двух сумм не показывает прирост продукта.

Непринятое условие указывает на конкретный недостающий результат или протокол. Оно не доказывает медленную работу либо дефект. Для сроков p95 берётся наблюдение с номером ceil(0,95 × N) после сортировки. Серия из 30 даёт 29-е значение. Время Node не является временем пользователя. Для браузерного зачёта нужны 30 повторов с двумя кадрами после готовности и проверкой следующей команды. Любой неверный результат исключает зачёт серии.

Профили включают Chromium и Firefox на Linux, Safari на macOS, физические Android с Chrome и iPhone с Safari. ПК 1363 × 936, телефон в портретной ориентации. Сети 50 Мбит/с при 40 мс и 10 Мбит/с при 150 мс с фактически измеренным RTT. Для загруженной карты A02 задержка сети исключается. Время до выполнения действия человеком не учитывается."""
intro="""# HexCrawl · Технологическое качество A · 14 декабря 2026

**92,2 / 150 · 61,47%%.** Полностью приняты 8 пунктов, частично 20, не реализованы 2 контрольные процедуры. Остаток 57,8. Принято 96 условий из 184. Оценка по уточнённой методике 2.0-A3. Действующий рейтинг проекта не изменён.

[Опубликованный код](%s/tree/%s) · [Check](%s/actions/runs/49173610253) · [Исходная методика](%sREADME.md) · [Все результаты JSON](acceptance.json) · [Протокол и повторение](reproduce.md)

Сначала проверить сохранность игры при закрытии вкладки и миграции, затем повторные команды и доставку в реальной сети. Следующий приоритет — приборные сценарии скорости на разных устройствах. Длительные измерения доступности следует вести параллельно после отдельного запуска.

"""%(repo,sha,repo,old)
(root/'README.md').write_text(intro+method+'\n'+'\n'.join(md))
template=(root/'template.html').read_text()
Path('HexCrawl-A-2026-12-14.html').write_text(template.replace('@@summary',summary).replace('@@cards',cards).replace('@@method',''.join('<p>'+e(x)+'</p>' for x in method.split('\n\n'))).replace('@@report',art+'README.md'))
