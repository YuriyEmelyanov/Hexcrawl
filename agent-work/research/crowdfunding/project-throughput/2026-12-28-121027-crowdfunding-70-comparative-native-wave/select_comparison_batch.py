"""Reopen the saved comparison cursor and suppress completed routes and native IDs."""
import argparse
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path


def source_rows(path):
    with gzip.open(path,"rt") as source:
        yield from map(json.loads,source)


def main(args):
    record=json.loads((args.previous/"public-warc-cursor.json").read_text())
    known=set()
    for path in args.previous.glob("*-decisions-*.ndjson.gz"):
        for row in source_rows(path):
            if row["platform"]=="Kickstarter":
                known.add(int(row["native_id"]))
    used=set()
    for key in ("analyzed-priority-warc",):
        for ref in record["transport_and_next_refs"][key]["refs"]:
            path=args.previous/Path(ref).name
            for row in source_rows(path):
                used.add(row["route"])
    eligible,excluded,seen_native=[],Counter(),set()
    decisions=Counter()
    for key in ("comparison-priority-warc","next-priority-warc"):
        for ref in record["transport_and_next_refs"][key]["refs"]:
            for row in source_rows(args.previous/Path(ref).name):
                hint=row.get("frame_native_id")
                if row["route"] in used:
                    excluded["used_route"]+=1
                    continue
                if hint and (hint in known or hint in seen_native):
                    excluded["credited_or_duplicate_joined_native_hint"]+=1
                    continue
                used.add(row["route"])
                if hint:
                    seen_native.add(hint)
                eligible.append(row)
                decisions[key]+=1
    selected=eligible[:args.count]
    for name,pool in (("overlap-cursor.ndjson",selected),
                      ("unstarted-comparison-queue.ndjson",eligible[args.count:])):
        with (args.local/name).open("w") as stream:
            for row in pool:
                print(json.dumps(row,ensure_ascii=False),file=stream)
    with (args.local/"overlap-cursor.ndjson").open("rb") as stream:
        sha=file_digest(stream,"sha256").hexdigest()
    stats={"replayed_exclusions":dict(excluded),"eligible":len(eligible),"queue_by_origin":dict(decisions),
           "selected":len(selected),"selected_sha256":sha,"selected_exact_hints":sum(bool(r.get("frame_native_id")) for r in selected)}
    (args.local/"selection-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
    print(stats,flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("previous",type=Path)
    cli.add_argument("local",type=Path)
    cli.add_argument("count",type=int)
    main(cli.parse_args())
