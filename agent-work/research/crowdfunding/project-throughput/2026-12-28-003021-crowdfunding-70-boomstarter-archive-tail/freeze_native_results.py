"""Freeze complete archive results and normalize archived English terminal layouts."""
from pathlib import Path
import json
import re
import sys
from urllib.parse import urlsplit


def normalize(row):
    statuses={state for _,classes in row.get("public_state",[]) for state in classes.split() if state in {"failed","successful"}}
    is_english=any(re.match(r"^Ended(?: at)?\b",text,re.I) for text in row.get("timer_text",[]))
    if not is_english:
        return row
    row={**row,"pledged_rub":None,"goal_rub":None,
         "amount_extraction_status":"English archive grouping separators require a separate numeric read"}
    if statuses=={"failed"} or statuses=={"successful"}:
        row["outcome_evidence"]="failed_explicit_final_state" if "failed" in statuses else "successful"
        row["positive_launch_witness"]="final_platform_status"
        if row.get("title") and (row.get("pitch") or row.get("story")) and row.get("native_id"):
            row["status"]="ready_to_review"
    return row


def main(source, destination):
    status_counts={}
    with destination.open("w") as file:
        for line in source.read_bytes().splitlines(keepends=True):
            if not line.endswith(b"\n"):
                continue
            row=normalize(json.loads(line))
            assert all(not urlsplit(row.get(key,"")).query for key in ("original_url","archive_url","final_url"))
            if row.get("amount_extraction_status"):
                outcome=row["outcome_evidence"]
                status_counts[outcome]=status_counts.get(outcome,0)+1
            file.write(json.dumps(row,ensure_ascii=False)+"\n")
    print(json.dumps({"normalized_english_outcomes":status_counts}))


if __name__=="__main__":
    main(Path(sys.argv[1]),Path(sys.argv[2]))
