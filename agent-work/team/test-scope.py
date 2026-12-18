import copy, runpy
from pathlib import Path
m=runpy.run_path(str(Path(__file__).with_name("check-scope.py")))
task={"task_id":"A","scope_items":[{"source_task_id":"B","requirements":["old"]}],"product_cycle":{"category":"interface"}}
v=["a"*40,"b"*40,"c"*40]
rows=m["source_rows"](task,["shared"],["AC"])
a={"task_id":"A","version":v,"rows":{k:dict(source=t,test="see",location="x",observed="y",evidence_ref="z",status="existing",technical="pass",technical_ref="t",product="pass",product_ref="p") for k,t in rows.items()}}
def run(r):
    return m["check"](task,["shared"],["AC"],r,v,"stand")
assert run(a)==3
for change in [lambda r:r["rows"].pop("B/requirements/1"),lambda r:r["rows"].pop("shared/1"),lambda r:r["rows"]["AC"].update(source="short"),lambda r:r.update(version=v[::-1]),lambda r:r["rows"]["AC"].update(status="partial"),lambda r:r["rows"]["AC"].pop("product_ref"),lambda r:r["rows"]["AC"].pop("technical"),lambda r:r["rows"]["AC"].update(status="excluded_by_owner")]:
    r=copy.deepcopy(a)
    change(r)
    try: run(r)
    except ValueError: continue
    raise AssertionError("invalid scope accepted")
print("valid + 8 negative cases OK")
