"""Remove already credited native campaigns from the archived text input before screening."""
import argparse
from collections import Counter
import json
from pathlib import Path

import reconcile

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("sources",nargs="+",type=Path)
    args=parser.parse_args()
    _, reviewed=reconcile.replay(args.repo,args.checkpoint)
    pool={}
    years={str(year) for year in range(2010,2027)}
    admitted=set()
    with (args.out/"guarded-input.ndjson").open("w") as out:
        for path in args.sources:
            counts=Counter()
            with path.open() as stream:
                for i,line in enumerate(stream,1):
                    r=json.loads(line)
                    counts["input_rows"]+=1
                    key,_=reconcile.record_identity(r,path)
                    if key in reviewed:
                        counts["already_decided_native"]+=1
                        continue
                    if not r.get("title") or not r.get("pitch") or not r.get("canonical_url") or not r.get("launch_utc"):
                        counts["missing_name_pitch_date_or_route"]+=1
                        continue
                    if r["launch_utc"][:4] not in years:
                        counts["outside_period"]+=1
                        continue
                    admitted.add(key)
                    counts["eligible_rows"]+=1
                    r["original_frame"]=str(path)
                    r["original_frame_row"]=i
                    print(json.dumps(r,ensure_ascii=False),file=out)
            pool[str(path)]=dict(counts)
    with (args.out/"prefilter-audit.json").open("w") as out:
        json.dump({"baseline_ref":str(args.checkpoint),"native_ids_previously_reviewed":len(reviewed),
                   "native_ids_in_input_after_exclusions":len(admitted),"by_frame":pool},out,indent=2)
        out.write("\n")

if __name__=="__main__":
    main()
