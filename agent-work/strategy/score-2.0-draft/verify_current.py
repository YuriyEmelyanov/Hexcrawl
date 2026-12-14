"""Check the mixed-release A3 baseline, including its initial task mapping."""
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
assert all(data["release_by_block"][b] == previous["release"] for b in "BCDE")
other = lambda seq: [r for r in seq if not r["id"].startswith("A")]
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
assert round(result["total"]["confirmed"],2)==D("231.05")
print("OK",result["A"],result["total"])
