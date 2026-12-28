"""Reproduce the exact original-context review of named archival format edge cases."""
import gzip
import json
from pathlib import Path
import re
import sys

from adjudicate_retained_creator_stories import NATIVE_FIELDS
from reconcile import replay

PATTERN = re.compile(r"\b(?:full[ -]length feature film|author bio|comic book series|short film|new album|"
                     r"music album|a children.s book|photo exhibition)\b",re.I)


def main(root, corpus, repo, previous):
    context=json.loads((root/"selected-original-context.json").read_text())
    _,reconciled=replay(repo,previous)
    with gzip.open(root/"legacy-credited-native.json.gz","rt") as s:
        historic={int(native) for native in json.load(s)}
    observed={}
    for line in corpus.open():
        row=json.loads(line)
        n=int(row["native_id"])
        if n in historic or ("Kickstarter", n) in reconciled:
            continue
        evidence=PATTERN.search(" ".join((row["title"],row.get("blurb") or "",(row.get("story") or "")[:900])))
        if evidence:
            observed[str(n)]=({k:row.get(k) for k in NATIVE_FIELDS}, evidence.group())
    media= {str(row["native_id"]) for row in map(json.loads,(root/"original-linear-media-decisions.ndjson").open())}
    assert observed.keys()==context.keys() | (observed.keys() & media)
    all_rows=[]
    with (root/"selected-original-context-decisions.ndjson").open("w") as stream:
        for native,(row,mention) in observed.items():
            detail=context.get(native)
            if not detail:
                continue
            result={**row, **detail, "observed_archive_term":mention, "verdict":detail["status"]}
            all_rows.append(result)
            if detail["status"]=="excluded" and native not in media:
                print(json.dumps(result,ensure_ascii=False),file=stream)
    (root/"selected-original-context-evidence.json").write_text(json.dumps(all_rows,ensure_ascii=False,indent=2)+"\n")
    print("Manually examined original edge cases:",len(all_rows))


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
