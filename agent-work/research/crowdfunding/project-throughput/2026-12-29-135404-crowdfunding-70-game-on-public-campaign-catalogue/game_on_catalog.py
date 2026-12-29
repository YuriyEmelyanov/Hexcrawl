"""Read the public campaign catalogue through its own paginated project-list request."""
import hashlib
import json
from pathlib import Path
import time
from urllib.request import Request, urlopen
from urllib.parse import urlencode

base = "https://www.gameontabletop.com"
folder = Path(__file__).parent / "game-on-catalogue-snapshot"
folder.mkdir(exist_ok=True)
seen = set()
for offset in range(0, 1200, 12):
    path = folder / f"{offset:04}.json"
    try:
        if path.exists():
            raw = path.read_bytes()
        else:
            body = urlencode(dict(sortby="campaign", order="DESC", limit=12, offset=offset,
                                  lang_filter="", search="", display_home="false")).encode()
            request = Request(base+"/projects/ajx-projects-list", body, headers={
                "User-Agent":"Mozilla/5.0", "X-Requested-With":"XMLHttpRequest",
                "Origin":base,"Referer":base+"/crowdfunding.php",
            })
            with urlopen(request, timeout=12) as result:
                raw = result.read()
            path.write_bytes(raw)
            time.sleep(.65)
        result = json.loads(raw)
        rows = result.get("datas")
        print(offset, result.get("success"),len(rows) if isinstance(rows,list) else str(rows)[:130],hashlib.sha256(raw).hexdigest(), flush=True)
        if not result.get("success") or not rows or not isinstance(rows,list):
            break
        keys = {str(r.get("id") or r.get("project_id") or r.get("id_project") or r.get("url") or r) for r in rows}
        if keys <= seen:
            break
        seen |= keys
        if len(rows)<12:
            break
    except (OSError,ValueError) as error:
        print(offset, str(error),flush=True)
        break
print("unique list rows",len(seen),flush=True)
