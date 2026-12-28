"""Small public CDX probes for campaign snapshots distinct from already downloaded offers."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import urllib.parse
import urllib.request
from urllib.error import HTTPError,URLError

OUT=Path(__file__).parent
DATA = [
 ("CC-MAIN-2026-47","www.kickstarter.com/projects/ludospherik/wurm-experiences-and-aventures","single native case"),
 ("CC-MAIN-2025-51","www.kickstarter.com/projects/m*","bounded prefix"),
 ("CC-MAIN-2018-51","www.kickstarter.com/projects/m*","bounded prefix"),
]
def probe(item):
    index,path,purpose=item
    q=urllib.parse.urlencode([("url",path),("output","json"),("filter","status:200"),
                              ("filter","mime:text/html"),("limit","15")])
    url=f"https://index.commoncrawl.org/{index}-index?{q}"
    result={"source_url":url,"purpose":purpose,"index":index}
    try:
        with urllib.request.urlopen(url,timeout=20) as res:
            content=res.read(100_000)
            result.update(http_status=res.status,bytes=len(content),sha256=sha256(content).hexdigest())
            records=[]
            for line in content.splitlines():
                try: row=json.loads(line)
                except json.JSONDecodeError: continue
                if isinstance(row,dict) and row.get("filename") and row.get("url"):
                    records.append({k:row.get(k) for k in ("url","timestamp","filename","offset","length","digest")})
            result["sample"]=records
    except (HTTPError,URLError,TimeoutError) as e:
        result["observed_error"]=str(e)
        if isinstance(e,HTTPError):
            result["http_status"]=e.code
    return result

with ThreadPoolExecutor(max_workers=3) as pool:
    rows=list(pool.map(probe, DATA))
(OUT/"public-index-probe.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2)+"\n")
print([(row["index"],row.get("http_status"),len(row.get("sample",[])),row.get("observed_error")) for row in rows])
