"""Link verified human decisions to immutable author or publisher locators."""
from collections import Counter
import json
from pathlib import Path
import re
from reward_scope import candidates, eligible, lines, root

def write(name, data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")

decisions, primary, proofs = {}, {}, {}
for line in (root/"publisher-decisions.tsv").read_text().splitlines():
    native, kind, url, rationale = line.split("\t")
    native = int(native)
    decisions[native] = (kind,rationale)
    primary[native] = [url]
    proofs[native] = {"publisher_locator":url}
    if native in eligible:
        proofs[native]["matched_author_page"] = eligible[native]["source_url"]
for line in (root/"reward-manual.tsv").read_text().splitlines():
    native, reward, kind, rationale = line.split("\t")
    native, reward = int(native), int(reward)
    if native not in eligible or native in decisions:
        continue
    captured = eligible[native]
    offered = next(item for item in captured["rewards"] if item["id"]==reward)
    assert offered["description"].strip()
    decisions[native] = (kind, rationale)
    primary[native] = [captured["source_url"]]
    proofs[native] = {
        "page_native_id":native,"reward_id":reward,"source_url":captured["source_url"],
        "source_sha256":captured["source_sha256"],
        "reward_excerpt":" ".join(offered["description"].split()[:16]),
    }
for case in candidates:
    native = case["native_id"]
    if native in decisions:
        continue
    kind = case["rule"]
    decisions[native] = (kind,"Описания предмета сбора и конкретного вознаграждения совпадают по подтверждённому формату.")
    primary[native] = [case["source_url"]]
    proofs[native] = case
for row in json.loads((root/"regional-boundaries.json").read_text()):
    native = row["native_id"]
    assert native not in decisions
    if row.get("gross_campaign_backers"):
        assert row["gross_campaign_backers"]==eligible[native]["page_backers_count"]
    if row.get("original_reward_ids"):
        assert set(row["original_reward_ids"]) <= {item["id"] for item in eligible[native]["rewards"]}
    decisions[native] = ("hold",row["assessment"])
    primary[native] = row["sources"]
(root/"verified-scope.tsv").write_text("".join(f"{n}\t{k}\t{d}\n" for n,(k,d) in decisions.items()))
write("primary-sources.json",primary)
write("scope-proofs.json",proofs)

receipt_fields=(
    "native_id","source_url","final_url","http_status","source_sha256","page_native_id",
    "launched_at_unix","page_backers_count","page_state","error",
)
files=("campaign-rewards.ndjson","publisher-originals.ndjson")
for file_name in files:
    records = lines(root/file_name)
    assert len(records)==len({(r["native_id"],r["source_url"]) for r in records})
    counts=Counter(str(r.get("http_status") or r.get("error")) for r in records)
    print(file_name,len(records),dict(counts))
    out=[{k:r[k] for k in receipt_fields if k in r} for r in records]
    if file_name=="campaign-rewards.ndjson":
        for row in out:
            source=eligible.get(row["native_id"],{})
            row["matched_exact_identity"]=bool(source)
            if source:
                row["original_reward_ids"]=[r["id"] for r in source["rewards"]]
    target=root/f"receipt-{file_name}"
    target.write_text("".join(json.dumps(r,ensure_ascii=False,separators=(",",":"))+"\n" for r in out))
