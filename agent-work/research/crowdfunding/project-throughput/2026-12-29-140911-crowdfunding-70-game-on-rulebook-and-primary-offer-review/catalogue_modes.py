"""Enumerate the two public catalogue modes and retain native IDs and raw page receipts."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("mode", choices=["date", "late_pledge"])
args = parser.parse_args()
base = "https://www.gameontabletop.com"
folder = Path(__file__).parent / f"game-on-{args.mode}-snapshot"
folder.mkdir(exist_ok=True)
seen = set()
receipts = []
merged = {}
for offset in range(0, 3600, 12):
    path = folder / f"{offset:04}.json"
    if path.exists():
        data = path.read_bytes()
    else:
        body = urlencode(dict(sortby=args.mode, order="DESC", limit=12, offset=offset,
                              lang_filter="", search="", display_home="false")).encode()
        request = Request(base+"/projects/ajx-projects-list", body, headers={
            "User-Agent":"Mozilla/5.0", "X-Requested-With":"XMLHttpRequest",
            "Origin":base,"Referer":base+"/crowdfunding.php",
        })
        with urlopen(request, timeout=9) as result:
            data = result.read()
            assert result.status == 200
        path.write_bytes(data)
        time.sleep(1.0)
    payload = json.loads(data)
    if not payload.get("success") or not isinstance(payload.get("datas"), list):
        print(offset, "terminal response", payload.get("success"), flush=True)
        break
    rows = payload["datas"]
    receipts.append(dict(offset=offset, rows=len(rows), sha256=sha256(data).hexdigest()))
    fresh = {row["id"] for row in rows} - seen
    print(offset, len(rows), len(fresh), flush=True)
    if not fresh:
        break
    for row in rows:
        merged.setdefault(row["id"], row)
    seen.update(fresh)
    if len(rows) < 12:
        break
(folder.parent / f"catalogue-{args.mode}-index.local.json").write_text(json.dumps(
    dict(rows=list(merged.values()), page_receipts=receipts), ensure_ascii=False
) + "\n")
