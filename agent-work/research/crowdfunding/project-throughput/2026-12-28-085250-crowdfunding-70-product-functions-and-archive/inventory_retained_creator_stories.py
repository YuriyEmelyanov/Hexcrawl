"""Measure primary text and reward availability after replay of the released checkpoint chain."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from reconcile import CROWDFUNDING, checkpoint_chain, read, replay

def ndjson(path):
    opener=gzip.open if path.suffix==".gz" else open
    with opener(path,"rt",encoding="utf-8") as s:
        for index,line in enumerate(s,1):
            if line.endswith("\n"):
                yield index,json.loads(line)

def public_path(link):
    url=urlsplit(link or "")
    return url.path.rstrip("/").removesuffix("/description") if url.hostname in ("www.kickstarter.com","kickstarter.com") else None

def releases(repo, previous, local):
    released={p.parent.name:p for p,_ in checkpoint_chain(repo,previous)}
    for directory in sorted(local.glob("next*")):
        if not directory.is_dir() or not (directory/"retrieved-results.ndjson").exists() or not (directory/"summary.json").exists():
            continue
        managed=json.loads((directory/"summary.json").read_text())
        ref=managed.get("checkpoint_ref","")
        key=Path(ref).parent.name
        if key not in released or ref!=released[key].as_posix():
            continue
        cursor=directory/"archive-cursor.json"
        if not cursor.exists():
            continue
        data=json.loads(cursor.read_text())
        refs=data["attempt_ref_counts"].get("source-attempts",[])
        attempt_files=[directory/Path(ref).name for ref in refs]
        if all(p.exists() for p in attempt_files) and attempt_files:
            yield directory, ref, tuple(refs), attempt_files

def collapse(source_results):
    if len({(public_path(r["canonical_url"]),r["launch_utc"]) for r,_,_ in source_results})!=1:
        return None
    return max(source_results,key=lambda x:(len(x[0].get("story") or ""),len(x[0].get("rewards") or []),len(x[0].get("blurb") or "")))

def known_inventory(repo, previous):
    root = repo / CROWDFUNDING
    base = read(root / "2026-12-20-172507-launch-summary.json")
    census = {}
    for year in range(2010, 2026):
        population = set()
        for path in root.glob(f"*/ks-*-{year}.tsv.gz"):
            with gzip.open(path, "rt") as source:
                population.update(line.split("\t", 1)[0] for line in source)
        assert len(population) == base["kickstarter"]["years"][str(year)]["observed_unique"]
        census[str(year)] = population
    named = [path for summary, _ in checkpoint_chain(repo, previous)
             for path in sorted((repo / summary.parent).glob("population-novel-*.ndjson.gz"))]
    named.append(root / "2026-12-25-082912-crowdfunding-60/known-launches-kickstarter-2025.ndjson")
    named.extend(sorted((root / "2026-12-27-115105-crowdfunding-70").glob("kickstarter-native-population-*.json.gz")))
    for path in named:
        for record in read(path):
            year = record["launch_utc"][:4]
            census.setdefault(year, set()).add(str(record["native_id"]))
    return census


def inventory(repo,previous,local,out):
    _, reviewed=replay(repo,previous)
    with gzip.open(out/"legacy-credited-native.json.gz","rt") as s:
        credited={str(n) for n in json.load(s)}
    credited.update(str(native) for platform,native in reviewed if platform=="Kickstarter")
    census = known_inventory(repo, previous)
    residual=defaultdict(list)
    counters={}
    manifests={}
    for folder, checkpoint, refs, transports in releases(repo,previous,local):
        allowed={(str(r.get("native_id")),r.get("archive_url"),r.get("source_sha256"))
                 for path in transports for _,r in ndjson(path) if r.get("native_id")}
        counts=Counter()
        for filename in ("retrieved-results.ndjson","parser-recovery-results.ndjson","pilot-results.ndjson","strict-results.ndjson"):
            path=folder/filename
            if not path.exists():
                continue
            for line,r in ndjson(path):
                native=str(r.get("native_id") or "")
                counts["attempt_rows_in_local_frame"]+=1
                if not native:
                    continue
                if native in credited:
                    counts["already_decided_native_rows"]+=1
                    continue
                if (native,r.get("archive_url"),r.get("source_sha256")) not in allowed:
                    counts["unjoined_to_published_attempt"]+=1
                    continue
                if not r.get("launch_utc") or not "2010-01-01"<=r["launch_utc"][:10]<"2026-12-04":
                    continue
                if native not in census.get(r["launch_utc"][:4], set()):
                    counts["not_in_named_population"] += 1
                    continue
                if not public_path(r.get("canonical_url")) or public_path(r.get("canonical_url"))!=public_path(r.get("original_url")):
                    continue
                if not (r.get("story") or r.get("rewards") or len(r.get("blurb") or "")>=45):
                    counts["no_useful_primary_copy"]+=1
                    continue
                residual[native].append((r,checkpoint,f"{filename}:{line}"))
                counts["remaining_with_primary_copy"]+=1
        counters[folder.name]=counts
        manifests[folder.name]={"checkpoint":checkpoint,"attempt_refs":refs}
    verified=[]
    conflicts=0
    for native,versions in residual.items():
        best=collapse(versions)
        if not best:
            conflicts+=1
            continue
        row,checkpoint,location=best
        record=dict(row,prior_source_checkpoint=checkpoint,retained_local_row=location,
                     alternate_capture_count=len(versions),alternate_blurbs=list(dict.fromkeys(r.get("blurb","") for r,_,_ in versions)),
                     alternate_topic_texts=[r["story"] for r,_,_ in versions if r.get("story") and r["story"] != row.get("story")],
                     alternate_reward_texts=list(dict.fromkeys(text for r,_,_ in versions for text in (r.get("rewards") or []))))
        verified.append(record)
    unique=sorted(verified,key=lambda r:r["native_id"])
    with (out/"retained-creator-unreviewed.ndjson").open("w") as stream:
        for row in unique:
            print(json.dumps(row,ensure_ascii=False),file=stream)
    audit={
        "distinct_remaining_native_ids":len(unique),
        "native_conflicts_held":conflicts,
        "distinct_with_creator_body_at_least_200_characters":sum(len(r.get("story") or "")>=200 for r in unique),
        "distinct_with_creator_body_at_least_1000_characters":sum(len(r.get("story") or "")>=1000 for r in unique),
        "distinct_with_known_public_reward_descriptions":sum(bool(r.get("rewards")) for r in unique),
        "source_counts":counters,"source_references":manifests,
    }
    (out/"retained-creator-inventory-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if not k.startswith("source_")})

if __name__=="__main__":
    inventory(*map(Path,sys.argv[1:5]))
