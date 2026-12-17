"""Run from the root of agent-operations to re-evaluate the earlier accepted package."""
import json,runpy
from pathlib import Path
base=Path('agent-work/evidence/HX-BL-094/20261217-PR561-21b25f0')
r=json.loads((base/'product-review.json').read_text())
r.update(version=3,mode='retrospective',verdict='rework',total=95,next_role='product_designer')
r['observations'][4].update(checks=[False,True],points=5,loss_reason='Повтор даты, отдельный вход и ручное перелистывание')
def item(need,test,ref,status='keep'):
    return dict(need=need,removal_test=test,evidence_ref=ref,verdict=status)
def state(ref,items):
    return dict(visible=list(items),decisions=items,evidence_ref=ref)
idle={
 'Поиск':item('Ввод','Без поля нет прямого ввода','acfin-touch-start.png'),
 'Дата':item('Игровая дата','Видна на карте и без повтора','acfin-touch-start.png','remove'),
 'Часы':item('Архив событий','История доступна прокруткой в проверяемой доработке','acfin-touch-start.png','remove')}
active={
 'Поиск':idle['Поиск'],
 'Стрелка':item('Ранние события','Та же цель достижима прокруткой','acfin-touch-many.png','remove'),
 'Фильтр':item('Личный архив','Пропадает выбор закрытой ленты','acfin-touch-many.png'),
 'Закрыть':item('Выход','Нет возврата одним касанием','acfin-touch-many.png')}
r['control_audit']=dict(scope='Строка поиска',regression_ref='browser.txt',states=dict(
    idle=state('acfin-touch-start.png',idle),active=state('acfin-touch-many.png',active),
    returned=state('acfin-pc-back.png',idle)))
result=runpy.run_path('agent-work/team/check-product-review.py')['verdict'](r,r['head_sha'],r['base_sha'],r['tree_sha'])
print('82',r['total'],result)
assert result=='rework'
