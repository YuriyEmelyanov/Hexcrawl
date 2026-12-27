"""Find new replay duplicates using exact credit lists of the archived baseline."""
from collections import Counter
import csv
import json
from pathlib import Path
import sys
import reconcile

def normalized_rows(data):
    if isinstance(data, list):
        return data
    for key in ("rows", "verdicts", "decisions", "records"):
        if isinstance(data.get(key), list):
            return data[key]
    return None

def batches(repo, summary):
    for item in summary.get("batch_refs", []):
        if isinstance(item, str):
            item = reconcile.read(repo/item)
        paths = list(reconcile.manifest_paths(item))
        for key in ("decisions","verdicts"):
            if isinstance(item.get(key),str):
                paths.append(item[key])
        paths.extend(reconcile.manifest_paths(item.get("refs",{})))
        if item.get("refs",{}).get("verdicts"):
            paths.append(item["refs"]["verdicts"])
        for path in dict.fromkeys(paths):
            yield path, item

def results(repo, end):
    selected, report = {}, []
    ref = reconcile.STOCKED.as_posix()
    while ref:
        stop = reconcile.read(repo/ref)
        paths = {}
        removed = {(r.get("platform"),r.get("native_id"),r.get("old_decision_ref"))
                   for r in stop.get("decision_overlay",{}).get("rows",[])}
        for path, batch in batches(repo, stop):
            exists = (repo/path).exists()
            if not exists or path in paths:
                continue
            rows = normalized_rows(reconcile.read(repo/path))
            if rows is None:
                continue
            declared = next((batch[k] for k in ("delta","new_reviewed_unique","new_reviewed_unique_this_batch") if k in batch),None)
            if declared != len(rows):
                continue
            paths[path] = len(rows)
            for i, row in enumerate(rows,1):
                try:
                    key,url = reconcile.record_identity(row,path)
                except ValueError:
                    continue
                if key[0] != "Kickstarter" or isinstance(row,dict) and str(row.get("status","")).lower().startswith(("u:","unresolved","hold","pending")):
                    continue
                if (*key,path) not in removed:
                    selected[key] = (path,i,ref)
        report.append({"summary":ref,"credited_paths_matching_row_counts":len(paths),"credited_rows":sum(paths.values())})
        ref = stop.get("baseline_ref") or stop.get("previous_checkpoint_ref")
    audit, old = reconcile.replay(repo,end)
    already = {(r["later_checkpoint"],r["later_ref"],r["later_row"]) for r in audit["corrections"]}
    corrections=[]
    encountered=set()
    for path,snapshot in reconcile.checkpoint_chain(repo,end):
        for ledger in reconcile.checkpoint_ledgers(repo,snapshot):
            rows = normalized_rows(reconcile.read(repo/ledger))
            if rows is None:
                continue
            for i,row in enumerate(rows,1):
                key,url = reconcile.record_identity(row,ledger)
                if key not in selected:
                    continue
                locator=(path.as_posix(),ledger,i)
                if locator in already or key in encountered:
                    continue
                encountered.add(key)
                first,position,summary = selected[key]
                corrections.append({"platform":"Kickstarter","native_id":key[1],"canonical_url":url,"first_ref":first,
                    "first_row":position,"first_credited_summary":summary,"duplicate_ref":ledger,"duplicate_row":i,
                    "duplicate_summary":path.as_posix()})
    return corrections,report,sorted(key[1] for key in selected)

if __name__ == "__main__":
    repo,end,out=map(Path,sys.argv[1:])
    matches,history,native=results(repo,end)
    import gzip
    (out/"legacy-credited-native.json.gz").write_bytes(gzip.compress(json.dumps(native,separators=(",",":")).encode(),mtime=0))
    (out/"legacy-credit-matches.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in matches))
    stats={"exact_credit_matches":len(matches),"by_later_stage":Counter(r["duplicate_summary"] for r in matches),"credited_stage_refs":history}
    (out/"legacy-credit-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
    print(len(matches))
