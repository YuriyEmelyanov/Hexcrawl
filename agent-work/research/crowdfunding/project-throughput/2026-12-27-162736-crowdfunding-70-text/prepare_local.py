"""Prepare the reviewed decisions and scope holds without changing coverage."""
import json
from pathlib import Path
import sys

out = Path(sys.argv[1])
manual_holds = {
    1969041689: "The filmmaker appears in a list of artists. The actual campaign purpose is a slate of books with details pending.",
    1379728220: "The action phrase describes the shoes it competes with. Keep the record for a positive offer verification.",
    18567: "Budget funds a gamer-themed webseries; confirm the contents of the rewards before resolving a mixed-purpose campaign.",
    61630: "Comic convention with program and potential tabletop content; the airfare alone does not determine the scope.",
    65761: "Budget confirms filming as well as dedicated rewards; scope of the rewards needs verification.",
    174441: "The funding pays actors and rehearsals. Verify that the mystery performance has no separately funded game component.",
}
platforms = ("Kickstarter", "Ulule")
accepted = {p: [] for p in platforms}
holds = [json.loads(l) for l in (out / "activity-conflicts.ndjson").open()]
for row in map(json.loads, (out / "activity-raw.ndjson").open()):
    if row["native_id"] in manual_holds:
        holds.append(dict(row, status="hold_inconsistent_or_mixed_purpose", reason=manual_holds[row["native_id"]]))
    else:
        accepted[row["platform"]].append(row)

source = next(r for r in map(json.loads, (out / "next12-pending.ndjson").open()) if r["native_id"] == 134924)
oracle = {key: source[key] for key in ("platform", "native_id", "title", "launch_utc", "canonical_url",
                                        "source_url", "source_fields", "body_hash", "queue_position", "archive", "offset")}
oracle.update(status="excluded_explicit_non_target_offer", rule="manual_hex_literal_shape",
              observed="The author explains in ‘Pourquoi des cartes hexagonales ?’ the choice of a hexagonal outer shape for the oracle cards. The campaign describes spiritual divination, not a regional map and play procedure.")
accepted["Ulule"].append(oracle)
for option in ("next8-pending-hex.json", "next12-pending-hex.json"):
    for native, title, category, url, evidence in json.loads((out / option).read_text()):
        if native != 134924:
            holds.append({"platform":"Kickstarter","native_id":native,"title":title,"canonical_url":url,
                          "observed":evidence,"reason":"Check against prior evidence; the lexical match alone is insufficient to credit a new decision."})
for label, rows in [(p.lower() + "-funded-activity-decisions", accepted[p]) for p in platforms] + [
    ("funded-activity-held-rows-holds", holds)
]:
    (out / (label + ".ndjson")).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
review = {"newly_confirmed_regional_hex_signals": 0, "oracle_verdict": oracle,
          "reviewed_risky_matches": {str(k):v for k,v in manual_holds.items()},
          "candidates": {"regional_hex_terms": ["next8-pending-hex.json", "next12-pending-hex.json"],
                         "Port_Greely": {"status":"held", "cause":"no verified grid image",
                                         "prior_ref":"../2026-12-27-161505-crowdfunding-70-rewards/material-checks.json",
                                         "observed":{"archive_mirror_pdf":404,"book_preview_mirror":403}}}}
(out / "material-checks.json").write_text(json.dumps(review, ensure_ascii=False, indent=2) + "\n")
