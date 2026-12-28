"""Find unresolved French campaign budget lines with itemized costs and exact native identities."""
import gzip
import json
from pathlib import Path
import re
import sys
from ulule_production import clean, RED_FLAGS
from ulule_defined_formats import LANG_RISK
from ulule_explicit_work_and_cost import ADJACENT

root = Path(sys.argv[1])
cache = json.load(gzip.open(root/"prior-replay-cache.json.gz","rt"))
legacy = json.load(gzip.open(root/"legacy-other-credited-native.json.gz","rt"))
credited={str(n) for k,n in cache["native_keys"] if k=="Ulule"}|set(map(str,legacy.get("Ulule",[])))
euro = re.compile(r"\b\d[\d .,]* *(?:€|eur\b|euros\b)|€ *\d[\d .,]*",re.I)
funded = re.compile(r"\b(?:achat\w*|acquisition\w*|frais|cout\w*|prix|payer|budget|materiel|location)\b")
records={}
for file in map(Path,sys.argv[2:]):
    for i,raw in enumerate(map(json.loads,file.open()),1):
        key = str(raw.get("native_id") or "")
        if raw.get("status") != "retrieved" or not key or key in credited or not raw.get("launch_utc") or not (raw.get("body_hash") or raw.get("body_sha256")):
            continue
        if not raw.get("archive") and not raw.get("previous_source"):
            continue
        story=clean(raw.get("campaign_description") or raw.get("project_description"))
        uses=clean(raw.get("campaign_uses") or raw.get("project_uses"))
        title,pitch=clean(raw.get("title")),clean(raw.get("pitch"))
        joined=" ".join((title,pitch,story,uses))
        if len(story)<100 or len(uses)<40 or any(rule.search(joined) for rule in (RED_FLAGS,LANG_RISK,ADJACENT)):
            continue
        witnesses=[]
        for span in euro.finditer(uses):
            benefit=uses[max(0,span.start()-65):span.end()+53]
            if funded.search(benefit):
                witnesses.append(benefit)
        if not witnesses:
            continue
        case=records.setdefault(key,{"native_id":key,"title":raw["title"],"pitch":raw["pitch"],"sources":{}})
        locator={k:raw.get(k) for k in ("body_sha256","body_hash","canonical_url","launch_utc","archive","previous_source","offset","source_url")}
        signature=raw.get("body_sha256") or raw["body_hash"]
        case["sources"][signature]={**locator,"file":str(file),"row":i,"budget_items":witnesses[:4]}
ordered=sorted(records.values(),key=lambda x:(-max(len(s["budget_items"]) for s in x["sources"].values()),int(x["native_id"])))
with (root/"ulule-itemized-candidates.ndjson").open("w") as stream:
    for position,row in enumerate(ordered):
        print(json.dumps({"position":position,**row},ensure_ascii=False),file=stream)
print(len(records))
