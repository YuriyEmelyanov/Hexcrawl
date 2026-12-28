"""Reopen archived native launches with precise publisher evidence."""
import argparse
import gzip
from hashlib import file_digest
import json
from pathlib import Path


def main(args):
    with gzip.open(args.local / "prior-replay-cache.json.gz", "rt") as s:
        credited = {int(native) for platform, native in json.load(s)["native_keys"] if platform == "Gamefound"}
    with gzip.open(args.local / "legacy-other-credited-native.json.gz", "rt") as s:
        credited.update(map(int, json.load(s).get("Gamefound", [])))
    cases = json.loads((args.local / "gamefound-case-judgments.json").read_text())
    with args.source.open("rb") as s:
        signature = file_digest(s, "sha256").hexdigest()
    rows = {str(row["native_id"]): row for row in map(json.loads, args.source.open())}
    assert set(cases) <= rows.keys()
    accepted, prior = [], []
    for identifier, case in cases.items():
        row = rows[identifier]
        if int(identifier) in credited:
            prior.append(identifier)
            continue
        assert row["platform"] == "Gamefound" and row["launch_utc"] and row["source_sha256"]
        accepted.append({**row, "status": "excluded_confirmed_nonregional_scope", "verdict": "excluded",
                         "rule": case["rule"], "format_evidence": case["links"], "scope_evidence": case["evidence"],
                         "publisher_locator": case.get("locator"), "publisher_visual_sha256": case.get("visual_sha256")})
    with (args.local / "gamefound-original-decisions.ndjson").open("w") as stream:
        for record in accepted:
            print(json.dumps(record, ensure_ascii=False), file=stream)
    audit = {"source": str(args.source), "sha256": signature, "available_holds": len(rows),
             "reviewed_primary_cases": len(cases), "already_credited": prior, "decisions": len(accepted)}
    (args.local / "gamefound-original-audit.json").write_text(json.dumps(audit, indent=2) + "\n")
    print(audit)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("local", type=Path)
    main(cli.parse_args())
