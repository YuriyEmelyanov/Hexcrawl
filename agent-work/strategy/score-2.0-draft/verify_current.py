"""Check the mixed-release A3 and B3 baseline, including its initial task mapping."""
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
assert all(data["release_by_block"][b] == previous["release"] for b in "CDE")
other = lambda seq: [r for r in seq if not r["id"].startswith(("A","B"))]
assert other(rows) == other(previous["observations"])
assert len(rows) == 1047 and len(report["items"]) == 30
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
assert round(result["total"]["confirmed"],2)==D("260.60")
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
