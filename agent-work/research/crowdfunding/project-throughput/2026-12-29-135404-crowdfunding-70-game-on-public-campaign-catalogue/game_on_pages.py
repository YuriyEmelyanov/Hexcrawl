"""Recover the public author story and original campaign metadata for catalogue records."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
from threading import Event, Lock
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from lxml import html

root=Path(__file__).parent
base="https://www.gameontabletop.com"
storage=root/"project-pages"
storage.mkdir(exist_ok=True)
stop=Event()
pace=Lock()
last=0.0
rows={}
for path in sorted((root/"game-on-catalogue-snapshot").glob("*.json")):
    payload=json.loads(path.read_bytes())
    for item in payload.get("datas") or []:
        if item.get("type",{}).get("key") != "campaign" or item.get("state",{}).get("key") not in {"closed","canceled","active"}:
            continue
        if not re.fullmatch(r"[0-9]{1,6}",item["id"]) or not (1 <= len(item["url_token"]) <= 230 and "/" not in item["url_token"]):
            continue
        rows.setdefault(item["id"], (item, path.name))

def date(node,name):
    locator=node.xpath("string(.//*[@id=$id]/@data-time-utc0)",id=name)
    try:
        parts=[int(part) for part in locator.split("|")]
        return datetime(*parts,tzinfo=timezone.utc).isoformat()
    except (TypeError, ValueError):
        return None

def plain(node):
    return " ".join(node.text_content().split())

def read(entry):
    global last
    item, offset=entry
    i=item["id"]
    path=storage/(i+".json")
    if path.exists() or stop.is_set():
        return
    slug=quote(item['url_token'],safe='-')
    url=f"{base}/cf{i}/{slug}.html"
    proof={"native_id":int(i),"source_url":url,"catalogue_file":offset,"catalogue_title":item["name"],
           "catalogue_outcome":item["state"]["key"],"catalogue_pitch":item.get("baseline",""),
           "creator":item.get("creator"),"catalogue_success_rate":item.get("success_rate_float")}
    try:
        with pace:
            time.sleep(max(0,last+.37-time.monotonic()))
            last=time.monotonic()
        if stop.is_set(): return
        req=Request(url,headers={"User-Agent":"Mozilla/5.0","Accept":"text/html"})
        with urlopen(req,timeout=10) as response:
            data=response.read(5_000_001)
            proof["status"]=response.status
            proof["final_url"]=response.geturl()
        assert len(data)<=5_000_000, "page response size"
        uri=urlsplit(proof["final_url"])
        assert uri.hostname in {"www.gameontabletop.com","gameontabletop.com"}, "redirect domain"
        assert re.match(rf"^/cf{i}/",uri.path), "redirect ID"
        page=html.fromstring(data,parser=html.HTMLParser(encoding="UTF-8"))
        project=page.xpath('//*[@id="project-page" and @data-id=$i]',i=i)
        assert len(project)==1,"missing native project"
        project=project[0]
        title=project.xpath("string(.//*[contains(@class,'project-infos')]/h2/text())").strip()
        meta=project.xpath(".//*[contains(concat(' ',normalize-space(@class),' '),' project-infos ')]/@class")
        story=project.xpath(".//*[@id='item-project']")[0]
        line_text=[plain(el) for el in story.xpath(".//p|.//li|.//h2|.//h3|.//h4") if len(plain(el))>=10]
        rewards=project.xpath(".//*[@id='project-block-rewards']//*[self::p or self::h4 or self::h5]")
        proof.update(sha256=sha256(data).hexdigest(),phase=[m.split()[-1] for m in meta],
                     observed_title=title,observed_outcome=project.get("data-state"),
                     launch_utc=date(project,"start-time"),end_utc=date(project,"end-time"),
                     gross_pledges=project.xpath("normalize-space(string(.//*[@id='project-backers']))"),
                     paragraphs=list(dict.fromkeys(line_text)),rewards=list(dict.fromkeys(plain(r) for r in rewards)))
    except HTTPError as e:
        proof.update(status=e.code,error=str(e))
        if e.code==429:
            stop.set()
    except (OSError, ValueError, AssertionError, IndexError, URLError) as e:
        proof.update(error=str(e))
    path.write_text(json.dumps(proof,ensure_ascii=False)+"\n")

with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(read,rows.values()))
print(len(rows),len(list(storage.glob("*.json"))),flush=True)
