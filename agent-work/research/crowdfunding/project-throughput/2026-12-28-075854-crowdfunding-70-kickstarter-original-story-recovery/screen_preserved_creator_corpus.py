"""Join a pinned corpus of campaign texts to the original native launch inventory."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import random
import re
from urllib.parse import urlsplit, urlunsplit

import pyarrow.parquet as pq

from creator_scoped_formats import capture_verdict, clean
from dedicated_offer import dedicated_offer, executable_delivery
from delivery_identity import full_delivery_verdict
from kickstarter_wayback import project_url
from original_deliverables import direct_creator_verdict
from reconcile import replay

CORPUS = (
    "https://huggingface.co/datasets/svenschultze/inspaire-kickstarter/blob/"
    "c73da80206869f46c4cc0fbcbeda94eca36a90a4/data/train-00000-of-00001-069a485934eed894.parquet"
)


def canonical(url):
    parsed = urlsplit(url)
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))


def words(text):
    return re.findall(r"[^\W_]+", clean(text).casefold())


def anchors(title, pitch, body):
    head = words(title)
    summary = words(pitch)
    text = " " + " ".join(words(body)) + " "
    named = len(head) >= 2 and len("".join(head)) >= 8 and f' {" ".join(head)} ' in text
    terms = [tuple(summary[i:i + 6]) for i in range(len(summary) - 5)]
    anchor = next((" ".join(parts) for parts in terms
                  if parts != tuple(head) and f' {" ".join(parts)} ' in text), None)
    if named and anchor:
        return " ".join(head), anchor
    return None


def cite_body_rule(row):
    decision = (direct_creator_verdict(row) or full_delivery_verdict(row) or
                capture_verdict(row) or executable_delivery(row) or dedicated_offer(row))
    if not decision:
        return None
    rule = decision.get("rule") or decision.get("rule_id")
    detail = decision.get("evidence_terms") or [
        decision.get("offer_evidence") or decision.get("offered_object"),
        decision.get("reward_evidence") or decision.get("reward_detail"),
        decision.get("production_detail"),
    ]
    text = " ".join(str(piece) for piece in detail if piece)
    text = re.sub(r"https?://[^\s]+", "[source link omitted]", text)
    return rule, " ".join(text.split()[:18])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("previous", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("inventory", type=Path)
    args = parser.parse_args()
    target = args.target
    legacy = set(json.load(gzip.open(target/"legacy-credited-native.json.gz","rt")))
    closed = legacy | {native for platform,native in replay(args.repo,args.previous)[1]
                       if platform == "Kickstarter"}

    table = pq.read_table(args.corpus, columns=["SOURCE","RESPONSE"])
    captures = defaultdict(list)
    counts = Counter()
    for i, record in enumerate(table.to_pylist(), 1):
        src = canonical(record["SOURCE"])
        key = project_url(src)
        if not key:
            counts["noncanonical_public_source"] += 1
            continue
        description = record["RESPONSE"]
        if len(clean(description)) < 200:
            counts["insufficient_text"] += 1
            continue
        captures[key].append((i, src, description))

    inventory = defaultdict(dict)
    with args.inventory.open() as file:
        for i, line in enumerate(file,1):
            row = json.loads(line)
            if row["platform"] != "Kickstarter":
                continue
            key = project_url(row["canonical_url"])
            if key not in captures:
                continue
            date = row["launch_utc"]
            if not date or not "2010-01-01" <= date[:10] < "2026-12-04":
                continue
            identity = row["native_id"], datetime.fromisoformat(date).date().isoformat()
            row["_index_line"] = i
            inventory[key][identity] = row

    scope = []
    matches = set()
    for key, sources in captures.items():
        native_sources = inventory.get(key)
        if not native_sources or len(native_sources) != 1:
            counts["no_unique_original_native_id_and_date"] += 1
            continue
        (native,date),campaign = next(iter(native_sources.items()))
        if native in closed:
            counts["already_decided_in_predecessor"] += 1
            continue
        if native in matches:
            counts["unresolved_repeated_native_alias"] += 1
            continue
        if len({item[2] for item in sources}) != 1:
            counts["conflicting_corpus_capture_text"] += 1
            continue
        i,src,story = sources[0]
        if not (support := anchors(campaign["title"],campaign["pitch"],story)):
            counts["original_title_and_pitch_witness_insufficient"] += 1
            continue
        observed = {
            "platform":"Kickstarter", "native_id":native, "canonical_url":canonical(campaign["canonical_url"]),
            "title":campaign["title"], "launch_utc":campaign["launch_utc"], "blurb":campaign["pitch"],
            "story":story, "rewards":[], "source_category":campaign["category"]
        }
        if not (scope_evidence := cite_body_rule(observed)):
            counts["explicit_funded_output_insufficient"] += 1
            continue
        label,text = scope_evidence
        row = {key:value for key,value in observed.items() if key not in {"blurb","story","rewards"}}
        row.update(corpus=CORPUS,corpus_row_1_based=i,corpus_body_sha256=sha256(story.encode()).hexdigest(),
                   original_index_line=campaign["_index_line"],original_capture=campaign["source_capture"],
                   original_source_line=campaign.get("source_line"),original_source_row=campaign.get("source_row_in_line"),
                   original_title_witness=support[0],original_creator_pitch_witness=support[1],
                   rule=label,offer_evidence=text,status="candidate_original_source_text_corroboration_required")
        scope.append(row)
        matches.add(native)
    selected = target/"preserved-corpus-scope-candidates.ndjson"
    selected.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in scope))
    summary = {
        "corpus":CORPUS, "sha256":sha256(args.corpus.read_bytes()).hexdigest(),
        "rows":table.num_rows, "unique_urls_with_source_text":len(captures),
        "original_inventory_join_counts":dict(counts), "candidate_verdicts":len(scope),
        "candidate_outputs_by_rule":dict(Counter(row["rule"] for row in scope)),
        "original_inventory":str(args.inventory),
        "proof":"Pin original campaign route, corroborate native ID, launch day and origin using the saved platform export, then compare product arguments against the body. The separate INSTRUCTION field carries no source evidence.",
        "sample":random.Random(631).sample(scope,min(12,len(scope)))}
    (target/"preserved-corpus-audit.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({key:value for key,value in summary.items() if key!="sample"},ensure_ascii=False))


if __name__ == "__main__":
    main()
