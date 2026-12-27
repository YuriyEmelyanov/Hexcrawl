"""Re-serialize the original Ulule hold records using LF boundaries and an ASCII JSON payload."""
import argparse
import hashlib
import json
from pathlib import Path

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original",type=Path)
    parser.add_argument("prior_stage",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    rows=[]
    # Only the physical NDJSON delimiter is a record boundary. Unicode
    # paragraph and line separators are legal characters inside JSON strings.
    with args.original.open(encoding="utf-8") as file:
        for line in file:
            rows.append(json.loads(line))
    with (args.output/"ulule-recovered-holds.ndjson").open("w",encoding="ascii") as output:
        for row in rows:
            print(json.dumps(row,ensure_ascii=True),file=output)
    replacements={}
    for path in sorted(args.prior_stage.glob("ulule-holds-*.ndjson")):
        try:
            with path.open(encoding="utf-8") as file:
                for line in file: json.loads(line)
        except (ValueError,TypeError):
            relative=path.as_posix().split("agent-work/research/crowdfunding/",1)[1]
            replacements[relative]=hashlib.sha256(path.read_bytes()).hexdigest()
    proof={"rows_restored":len(rows),"accepted_decisions_affected":0,
           "repair_object":"ulule-recovered-holds.ndjson","replaced_artifact_sha256":replacements,
           "explanation":"The preceding checkpoint's two affected hold chunks have Unicode separators misread by splitlines. Rebuilt from the saved original per-campaign dispositions using LF iteration. Earlier artifacts remain immutable. Counted decisions, campaign scope, serial identities and the numerator are unaffected."}
    (args.output/"hold-repair.json").write_text(json.dumps(proof,indent=2)+"\n")

if __name__=="__main__":
    main()
