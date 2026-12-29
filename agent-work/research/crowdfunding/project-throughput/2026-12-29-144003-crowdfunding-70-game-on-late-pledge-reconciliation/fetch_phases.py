"""Read the public campaign pages of the saved secondary-phase listing."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from threading import Event, Lock
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
import base64
import gzip
import json
import re
import time

from lxml import html

root = Path(__file__).parent
pending_path=root.parent/"batch130/late-pledge-cursor.json.gz.b64"
cursor=json.loads(gzip.decompress(base64.b64decode(pending_path.read_bytes())))["phase_filter_cursor"]
assert len(cursor)==len({x["id"] for x in cursor})==269
storage=root/"project-pages"
storage.mkdir(exist_ok=True)
pace=Lock()
stop=Event()
last=0.0

def date(node,name):
    locator=node.xpath("string(.//*[@id=$id]/@data-time-utc0)",id=name)
    try:
        return datetime(*(int(p) for p in locator.split("|")),tzinfo=timezone.utc).isoformat()
    except (ValueError,TypeError):
        return None

def plain(node):
    return " ".join(node.text_content().split())

def original(row):
    global last
    ident=row["id"]
    path=storage/(ident+".json")
    if path.exists() or stop.is_set():
        return
    assert re.fullmatch(r"[0-9]{1,6}",ident)
    assert 1 <= len(row["url_token"]) <= 230 and "/" not in row["url_token"]
    url=f"https://www.gameontabletop.com/cf{ident}/{quote(row['url_token'],safe='-')}.html"
    out=dict(native_id=int(ident),source_url=url,title=row["name"],creator=row["creator"],pitch=row.get("baseline",""),
             catalog_phase=row["type"]["key"],catalog_state=row["state"]["key"])
    try:
        with pace:
            time.sleep(max(0,last+.37-time.monotonic()))
            last=time.monotonic()
        if stop.is_set():
            return
        req=Request(url,headers={"User-Agent":"Mozilla/5.0","Accept":"text/html"})
        with urlopen(req,timeout=10) as response:
            data=response.read(5_000_001)
            out["status"]=response.status
            final=urlsplit(response.geturl())
        assert len(data)<=5_000_000 and final.hostname in {"www.gameontabletop.com","gameontabletop.com"}
        assert re.match(rf"^/cf{ident}/",final.path),"redirected to different native ID"
        page=html.fromstring(data,parser=html.HTMLParser(encoding="UTF-8"))
        project,=page.xpath('//*[@id="project-page" and @data-id=$i]',i=ident)
        info,=project.xpath(".//*[contains(concat(' ',normalize-space(@class),' '),' project-infos ')]")
        story,=project.xpath(".//*[@id='item-project']")
        funds=project.xpath(".//*[contains(concat(' ',normalize-space(@class),' '),' project-block-infos ')]")
        parts=plain(funds[0]) if len(funds)==1 else ""
        locator=r"([0-9][0-9 ,.]*?)\s*(?:€|\$|£|kr|PLN|CHF|CAD|AUD)"
        origin=re.search(r"(?:Amount raised|Montant récolté)\s*:\s*"+locator+r".*?Late Pledge\s*:\s*"+locator,parts,re.I)
        amounts=[int(re.sub(r"\D","",x)) for x in origin.groups()] if origin else []
        rewards=project.xpath(".//*[@id='project-block-rewards']//*[self::p or self::h4 or self::h5]")
        para=[plain(p) for p in story.xpath(".//p|.//li|.//h2|.//h3|.//h4") if len(plain(p))>=10]
        out.update(body_sha256=sha256(data).hexdigest(),
                   observed_title=info.xpath("normalize-space(string(.//h2))"),
                   phase=info.get("class","").split()[-1], outcome=project.get("data-state"),
                   launch_utc=date(project,"start-time"),end_utc=date(project,"end-time"),
                   original_collection_amount=amounts[0] if amounts else None,
                   current_late_pledge_amount=amounts[1] if amounts else None,
                   currency=project.get("data-currency"),
                   visible_campaign_total=project.xpath("normalize-space(string(.//*[@id='project-backers']))"),
                   funding_excerpt=parts[:500],
                   paragraphs=list(dict.fromkeys(para)),
                   first_party_ids=sorted({int(j) for h in story.xpath(".//a/@href") for j in re.findall(r"(?:^|gameontabletop\.com)/cf([0-9]{1,6})/",h) if int(j)!=int(ident)}),
                   rewards=list(dict.fromkeys(plain(r) for r in rewards)))
    except HTTPError as exc:
        out.update(status=exc.code,error=str(exc))
        if exc.code==429:
            stop.set()
    except (OSError,ValueError,AssertionError,URLError) as exc:
        out.update(error=str(exc))
    path.write_text(json.dumps(out,ensure_ascii=False)+"\n")
    if len(list(storage.glob("*.json")))%30==0:
        print(len(list(storage.glob("*.json"))),flush=True)

with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(original,cursor))
print(len(list(storage.glob("*.json"))),flush=True)
