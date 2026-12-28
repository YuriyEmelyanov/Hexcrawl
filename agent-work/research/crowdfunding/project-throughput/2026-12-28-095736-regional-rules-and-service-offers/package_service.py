"""Preserve original civic offer decisions, independently checked in source text."""
from pathlib import Path
import json
import sys

folder=Path(sys.argv[1])
civic={
 107146:"The described new collection pays for a warm shelter for the group's real dogs and cats; the previous sterilisation effort is background.",
 84534:"The announced output is a retail shop distributing real produce from farms in the Tambov area.",
 194974:"The author's requested support is for real poultry and agricultural infrastructure and restoring the operation of an existing farm.",
 113539:"The original offer explicitly supports own farm equipment for the physical grain harvest; the earlier project is cited as already completed.",
 19957:"The promoter describes a named artist's physical painting exhibition and shortlisted exhibition venues.",
 23660:"The goal is the transport and venue costs of a real photographer's exhibit."
}

def read(name): return [json.loads(line) for line in (folder/name).open()]
def emit(name,rows):
    (folder/name).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
emit("boomstarter-civic-offer-decisions.ndjson",(
    {**row,"manual_qa_basis":civic[row["native_id"]]} for row in read("original-boomstarter-creator-decisions.ndjson") if row["native_id"] in civic
))
ulule=read("original-ulule-production-decisions.ndjson")
assert all(r["native_id"]==34807 for r in ulule)
emit("ulule-civic-offer-holds.ndjson",(
    {**r,"verdict":"unresolved","reason":"The original proposal mixes a cosplay workshop, a photography studio and a sewing workroom. The triggering cost concerns an adjacent workroom and the whole programme's scope warrants an independent reading."}
    for r in ulule
))
rules = json.loads((folder/"map-offer-evidence.json").read_text())
emit("verified-native-regional-decisions.ndjson", (
    {**r,"rule":"funded_core_edition_with_verified_hex_exploration"} for r in rules
    if r["native_id"] and r["verdict"]=="confirmed_regional_hex_creation_and_filling"
))
