"""Find new replay duplicates using exact credit lists of the archived baseline."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys
import reconcile

def normalized_rows(data):
    if isinstance(data, list):
        return data
    if "native_id" in data and ("canonical_url" in data or "source_url" in data):
        return [data]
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

def prior_credits(repo):
    """Expand only authoritative manifests with an exact number of credited rows."""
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
            declared = next((batch[k] for k in ("delta","new_reviewed_unique","new_reviewed_unique_this_batch","new_unique") if k in batch),None)
            if declared != len(rows):
                continue
            paths[path] = len(rows)
            for i, row in enumerate(rows,1):
                try:
                    key,url = reconcile.record_identity(row,path)
                except ValueError:
                    continue
                if key[0] == "Kickstarter" or isinstance(row,dict) and str(row.get("status","")).lower().startswith(("u:","unresolved","hold","pending")):
                    continue
                if (*key,path) not in removed:
                    selected[key] = (path,i,ref)
        report.append({"summary":ref,"credited_paths_matching_row_counts":len(paths),"credited_rows":sum(paths.values())})
        ref = stop.get("baseline_ref") or stop.get("previous_checkpoint_ref")
    return selected, report


def results(repo, end):
    selected, report = prior_credits(repo)
    audit, _ = reconcile.replay(repo,end)
    already = {(r["later_checkpoint"],r["later_ref"],r["later_row"]) for r in audit["corrections"]}
    for ref, summary in reconcile.checkpoint_chain(repo, end):
        marker = summary.get("coverage_adjustment",{}).get("ref")
        if marker and (repo / marker).exists():
            for previous in reconcile.read(repo / marker):
                already.add((previous["duplicate_summary"],previous["duplicate_ref"],previous["duplicate_row"]))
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
                if key in encountered:
                    continue
                if locator in already:
                    encountered.add(key)
                    continue
                encountered.add(key)
                first,position,summary = selected[key]
                corrections.append({"platform":key[0],"native_id":key[1],"canonical_url":url,"first_ref":first,
                    "first_row":position,"first_credited_summary":summary,"duplicate_ref":ledger,"duplicate_row":i,
                    "duplicate_summary":path.as_posix()})
    return corrections, report, selected

if __name__ == "__main__":
    repo, end, out = map(Path, sys.argv[1:])
    matches, history, credited = results(repo, end)
    by_platform = {}
    for platform,native in credited:
        by_platform.setdefault(platform, []).append(native)
    guard={platform:sorted(ids,key=str) for platform,ids in by_platform.items()}
    located_dedup=[(row["platform"],row["native_id"]) for row in matches]
    assert len(located_dedup)==len(set(located_dedup))
    with (out/"legacy-other-credited-native.json.gz").open("wb") as stream:
        stream.write(gzip.compress(json.dumps(guard,separators=(",",":")).encode(),mtime=0))
    corrections = "".join(json.dumps(r,ensure_ascii=False)+"\n" for r in matches)
    (out/"legacy-credit-matches.ndjson").write_text(corrections)
    (out/"legacy-credit-matches.ndjson.gz").write_bytes(gzip.compress(corrections.encode(),mtime=0))
    stats={
        "exact_credit_matches":len(matches),
        "exact_predecessor_ids_by_platform":{platform:len(ids) for platform,ids in guard.items()},
        "corrected_duplicates_by_platform":dict(Counter(r["platform"] for r in matches)),
        "by_later_stage":dict(Counter(r["duplicate_summary"] for r in matches)),
        "record_locations":"legacy-credit-matches.ndjson.gz",
        "credited_stage_refs":history,
    }
    (out/"legacy-credit-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
    print({k:v for k,v in stats.items() if k != "credited_stage_refs"})
