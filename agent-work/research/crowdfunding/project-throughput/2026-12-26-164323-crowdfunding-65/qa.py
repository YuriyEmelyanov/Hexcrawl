"""Publish manually reviewed pairs; keep unclear media types and aliases separately."""
import json
import sys
from pathlib import Path

holds = {
    153886: "Interactive book format not specified beyond the marketing line.",
    176009: "Theatre storytelling format clear but delivery and funded object remain uncertain.",
    23001: "The physical paper theatrical format and its intended operations require more description.",
    41316: "The funding purpose is not identified by the venue name and a quotation.",
    175298: "Potentially related Gravipack listing with the same product and percentage claim as native ID 164501.",
    164501: "Potentially related Gravipack listing with the same product and percentage claim as native ID 175298.",
}
with Path(sys.argv[1]).open("w") as hold_file:
    for line in sys.stdin:
        row = json.loads(line)
        if reason := holds.get(row["native_id"]):
            print(json.dumps({**row, "status": "hold", "reason": reason}, ensure_ascii=False), file=hold_file)
        else:
            print(json.dumps({**row, "rule": row["selector_reason"], "status": "excluded_explicit_non_target_offer"}, ensure_ascii=False))
