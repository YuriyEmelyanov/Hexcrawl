"""Check the mixed-release A3, B3 and C3 baseline, including its initial task mapping."""
import json
from pathlib import Path
from decimal import Decimal as D
from score import score, CAP
root = Path(__file__).parent
def read(name):
    return json.loads((root/name).read_text(encoding="utf-8"), parse_float=D)
data = read("current.json")
previous = read("snapshot.json")
report = read("A/acceptance-2026-12-14/acceptance.json")
links = read("A/backlog.json")
tasks = {t["task_id"]:t for t in read("../../backlog.json")["tasks"]}
rows = data["observations"]
assert data["release_by_block"]["A"] == report["sha"]
assert all(data["release_by_block"][b] == previous["release"] for b in "DE")
other = lambda seq: [r for r in seq if not r["id"].startswith(("A","B","C","D01.","D04.","D06."))]
assert other(rows) == other(previous["observations"])
assert len(rows) == 1040 and len(report["items"]) == 30
assert set(tasks[links["epic_id"]]["feature_ids"]) >= {x["task_id"] for x in links["criteria"].values()}
unmet = set()
for item in report["items"]:
    key = item["id"]
    part = [r for r in rows if r["id"] == key]
    assert [r["check"] for r in part] == item["checks"]
    assert "".join(str(r["value"]) for r in part) == item["bits"]
    assert all(r["weight"]*len(part)==1 for r in part)
    assert CAP[key]*sum(r["value"] for r in part)/len(part) == item["score"]
    if "0" not in item["bits"]:
        assert key not in links["criteria"]
        continue
    link = links["criteria"][key]
    task = tasks[link["task_id"]]
    assert task["criterion_id"] == key and task["epic_id"] == links["epic_id"]
    missing = [key+"/"+str(i) for i,r in enumerate(part,1) if r["value"] == 0]
    assert missing == link["open"] == [x["id"] for x in task["open_checks"]]
    assert all(r["task_id"] == task["task_id"] for r in part if not r["value"])
    unmet.update(missing)
result = score(rows)
assert len(unmet)==88 and len(links["criteria"])==22
assert result["A"] == dict(confirmed=D("92.2"),unmet=D("57.8"),unknown=0)
assert round(result["total"]["confirmed"],2)==D("284.97")
b = read("B/acceptance-2026-12-14/acceptance.json")
index = read("B/backlog.json")
assert data["release_by_block"]["B"] == b["sha"] == report["sha"]
assert len(b['items']) == 60 and len(index['criteria']) == 45
br = [r for r in rows if r["id"].startswith("B")]
old = [r for r in previous["observations"] if r["id"].startswith("B")]
assert [(r['fact'],r['weight']) for r in br] == [(r['fact'],r['weight']) for r in old]
assert len(br)==375 and sum(r['value'] for r in br)==174
assert result['B']==dict(confirmed=b['total'],unmet=300-b['total'],unknown=0)
assert len(tasks)==len(read("../../backlog.json")["tasks"])
features = set(tasks[index['epic_id']]['feature_ids'])
assert len(features)==28
all_open=set()
for item in b['items']:
    key=item['id']
    part=[r for r in br if r['id']==key]
    assert all(r['value'] in (0,1) for r in part)
    assert sum(r['weight'] for r in part)==1
    assert sum(r['weight']*r['value']*CAP[key] for r in part)==item['score']
    assert [{k:r[k] for k in ('fact','value','weight','evidence','condition')} for r in part]==[{k:v for k,v in c.items() if k!='category'} for c in item['checks']]
    gaps=[r['fact'] for r in part if not r['value']]
    assert item['status']==('Полное выполнение' if not gaps else 'Не реализовано' if len(gaps)==len(part) else 'Частичное выполнение')
    if not gaps:
        assert key not in index['criteria']
        continue
    link=index['criteria'][key]
    assert link['open']==gaps and item['task_id']==link['task_id']
    assert all(r['task_id']==item['task_id'] for r in part if not r['value'])
    task=tasks[link['task_id']]
    if link['route']=='existing':
        assert any(z['criterion_id']==key and z['open']==gaps for z in task['model_B_followup'])
    else:
        assert task['task_id'] in features and task['epic_id']==index['epic_id']
        assert set(gaps) <= {c['id'] for c in task['open_checks']}
    all_open.update(gaps)
assert len(all_open)==201
print("OK",result['A'],result['B'],result['total'])

c = read("C/acceptance-2026-12-14/acceptance.json")
cx = read("C/backlog.json")
assert data["release_by_block"]["C"] == c["sha"] == report["sha"]
assert len(c["items"]) == 30 and len(cx["criteria"]) == 25
cr = [r for r in rows if r["id"].startswith("C")]
assert len(cr) == sum(len(i['checks']) for i in c['items'])
assert set(i['id'] for i in c['items']) == {k for k in CAP if k.startswith('C')}
assert result['C'] == dict(confirmed=D(54),unmet=D('18.5'),unknown=D('77.5'))
assert sum(5*r['weight'] for r in cr if r['kind']=='proxy')==24
assert sum(5*r['weight'] for r in cr if r['kind']=='field')==65
assert set(tasks[cx['epic_id']]['feature_ids']) == {a['task_id'] for a in cx['criteria'].values() if a['new']}
for i in c['items']:
    key=i['id']
    part=[r for r in cr if r['id']==key]
    assert part==i['checks'] and sum(v['weight'] for v in part)==1
    assert all(v['value']==dict(proxy=1,direct=1,failed=0,field=None,retest=None)[v['kind']] for v in part)
    assert sum(5*r['weight'] for r in part if r['value'])==i['score']
    if i['score']==5:
        assert key not in cx['criteria']
        continue
    a=cx['criteria'][key]
    t=tasks[a['task_id']]
    assert [r['fact'] for r in part if not r['value']]==a['open']
    assert all(r['task_id']==a['task_id'] for r in part if not r['value'])
    assert any(v['id']==key and v['open']==a['open'] for v in t['model_C_followup'])
raw=read("C/acceptance-2026-12-14/browser.json")['results']
ext=read("C/acceptance-2026-12-14/extended.json")['results']
assert set(raw)==set(ext)=={'pc-ru','phone-ru','pc-en','phone-en'}
for k,x in raw.items():
    assert x['generated']>0 and not x['surface'] and x['move']==3 and x['start']==3
    assert all(x['transfer'][:2]) and not x['dragged'] and x['sent']
    assert x['keyboard'][-1] and all(x['input']) and x['typed']=='Camp'
    if k.startswith('phone'):
        assert x['rotate']==[[True,True,844,'0,0'],[True,True,390,'0,0']]
    else:
        assert x['panel']
    y=ext[k]
    assert y['generated']==y['reopened']>0 and y['before']==y['after'] and y['guest']==[1,6,52]
    assert all(y[f] for f in ('received','consumed','resumed'))
    assert all(abs(y['marker'][0][n]-y['marker'][1][n])<D('.01') for n in range(2))
for device in ['pc','phone']:
    ru,en=[raw[device+'-'+lang]['tabs'] for lang in ['ru','en']]
    assert len(ru)==len(en)==5 and all(a[0]==b[0] and a[4]==b[4] and a[4] and a[1]==a[2] and b[1]==b[2] and a[1]!=b[1] for a,b in zip(ru,en))
for row in read('C/acceptance-2026-12-14/names.json')['results'].values():
    assert [row[f] for f in ['firstOwn','secondOwn','ownButtons','firstForeign','secondForeign']]==[1,1,1,0,0]
print('OK C3',result['C'])

d3=read('D/recount-2026-12-14/result.json')
assert set(d3['games'])==set(data['release_by_game'])=={'D01','D04','D06'}
assert sum(len(t['rules']) for t in d3['games'].values())==36
for key,g in d3['games'].items():
    assert data['release_by_game'][key]==d3['sha']==report['sha']
    grades=g['rules']
    fraction=round(sum(D(t['grade']) for t in grades)/100/len(grades),12)
    parts=[sum(D(2)*v['weight'] for v in rows if v['id']==key+'.'+str(i) and v['value']==1) for i in range(1,6)]
    assert parts[0]==2*fraction and parts==g['directions'] and sum(parts)==g['score']
    for t in grades:
        if t['previous']!=t['grade']:
            assert read('D/recount-2026-12-14/'+t['evidence'])
assert sum(g['score'] for g in d3['games'].values())==d3['points']
print('OK D3',d3['points'],result['D'])
