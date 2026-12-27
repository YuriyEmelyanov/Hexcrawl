"""Preserve potential repeat campaign aliases before counting reviewed launches."""
import json
import sys
from pathlib import Path

pending_alias = {
    351200687: 878582871,
    878582871: 351200687,
    402922591: 693371792,
    693371792: 402922591,
}
with Path(sys.argv[2]).open("w") as holds:
    for row in map(json.loads, Path(sys.argv[1]).open()):
        other = pending_alias.get(row["native_id"])
        if other:
            print(json.dumps({**row, "status": "hold_alias_verification", "possible_related_launch_id": other, "reason": "Same creator, same named or closely matching offer; distinct dates and IDs require verification of campaign history."}, ensure_ascii=False), file=holds)
        else:
            print(json.dumps(row, ensure_ascii=False))
