"""Use the compact archived hold cursor as the checkpoint's unresolved ledger."""
import json
from pathlib import Path
import sys
folder=Path(sys.argv[1])
pub=json.loads((folder/"publication.json").read_text())
summary=json.loads((folder/"summary.json").read_text())
stage=Path(pub["summary"]).parent.as_posix()
cursor=json.loads((folder/"variant-hold-cursor.json").read_text())
refs=[stage+"/"+x["file"] for x in cursor["parts"]]
pub["publish"]=list(dict.fromkeys([p for p in pub["publish"] if "-holds-" not in p]+refs))
summary["method_audit"]["hold_refs"]=refs
summary["method_audit"]["hold_schema_ref"]=stage+"/variant-hold-cursor.json"
(folder/"summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n")
(folder/"publication.json").write_text(json.dumps(pub,ensure_ascii=False,indent=2)+"\n")
