"""Read exact archived Ulule project bodies and close only explicit deliverables."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from lxml import html
from commoncrawl_index_ranges import read_range
from explicit_campaign_expense import expense
from positive_scope_formats import norm, words
import ulule_production
from ulule_explicit_external_cost import test as external_cost

folder=Path(sys.argv[1])
queue=folder/"ulule-joined-public-cursor.ndjson"
ROOT="https://data.commoncrawl.org/"
PROTECT=words(r"table.?top|role.play\w*|ttrpg|rpg|jeu de r[oô]le|"
              r"jeux? de plateau|jeux? de soci[eé]t[eé]|carte r[eé]gionale|hexag\w*|"
              r"sourcebook|jeu vid[eé]o|jeu de cartes|interactive fiction|jeu narratif")
MATERIAL=[
 ("bottled_beverage",words(r"nouvelle boisson|ginger beer|orange soda|"
                           r"boisson artisanale|craft soda|nouveau soda|new.*orange"),
  words(r"bouteilles? de|bottles? of|packs? of (?:sodas?|beverages?)")),
 ("film_screening",words(r"french documentary|un documentaire|court.m[eé]trage|short film"),
  words(r"projection du film|screening of the film|lien de visionnage|"
        r"copie du film|website to watch the film|download of (?:the|our) film")),
 ("tangible_book",words(r"roman graphique|book of poems|recueil de po[eé]mes|"
                        r"un album jeunesse|un livre photographique|photography book"),
  words(r"exemplaire.*(?:livre|album|roman|recueil)|a signed copy of (?:the|my) book|"
        r"the printed book|un exemplaire d[eé]dicac[eé]")),
]
     
def path_key(s):
    url=urlsplit(s)
    if url.hostname not in {"ulule.com","www.ulule.com","fr.ulule.com","en.ulule.com"}:
        return None
    return url.path.strip("/").casefold()

def trim(values):
    return norm(" ".join(values))

def first_translation(field):
    if isinstance(field,dict):
        for lang in ("fr","en"):
            if field.get(lang):
                return field[lang]
        return next((v for v in field.values() if v),"")
    return field if isinstance(field,str) else ""


def fragment(field):
    source=first_translation(field)
    return norm(html.fragment_fromstring(source,create_parent=True).text_content()) if source else ""


def hydrated_project(page):
    candidates=[]
    for script in page.xpath("//script"):
        source=script.text or ""
        if "window.UFE" not in source:
            continue
        found=re.search(r"\bdata:\s*\{\s*project:\s*(?=\{)",source)
        if found:
            obj,_=json.JSONDecoder().raw_decode(source[found.end():])
            if isinstance(obj,dict):
                candidates.append(obj)
    return candidates[0] if len(candidates)==1 else None

def fetch(row):
    pos=int(row["offset"])
    size=int(row["length"])
    key={**row,"platform":"Ulule","source_url":ROOT+row["filename"],
         "launch_utc":row["expected_launch_date"]+"T00:00:00Z"}
    if not re.fullmatch(r"crawl-data/CC-MAIN-[0-9-]+/segments/[0-9.]+/warc/[A-Za-z0-9_.-]+[.]warc[.]gz",row["filename"]) or not 1<=size<=2_000_000:
        return {**key,"error":"unknown_warc_reference_or_size"}
    try:
        gz,_=read_range(key["source_url"],pos,pos+size-1)
        warc,http,body=gzip.decompress(gz).split(b"\r\n\r\n",2)
        header=dict((k.lower(),v.strip()) for k,v in (line.split(b":",1) for line in warc.splitlines()[1:] if b":" in line))
        when=re.sub(rb"\D",b"",header.get(b"warc-date",b""))[:14].decode()
        if header.get(b"warc-type")!=b"response" or when!=row["timestamp"]:
            return {**key,"error":"warc_date_or_response_conflict"}
        if path_key(header.get(b"warc-target-uri",b"").decode().strip("<>"))!=row["route"] or not http.startswith(b"HTTP/1.1 200"):
            return {**key,"error":"warc_slug_or_http_status_conflict"}
        if body.startswith(b"\x1f\x8b"):
            body=gzip.decompress(body)
        page=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        canon=set(page.xpath('//link[@rel="canonical"]/@href'))
        ids=set(page.xpath('//div[@data-project-id and @data-project-url]/@data-project-id'))
        ids.update(m.decode() for m in re.findall(rb"ululeProjectId\s*=\s*''\s*\+\s*(\d+)",body,re.I))
        modern=hydrated_project(page) if not ids else None
        if modern and str(modern.get("id"))==row["native_id"]:
            native_date=modern.get("date_start") or ""
            original_route=path_key(modern.get("absolute_url") or "")
            if native_date[:10]!=row["expected_launch_date"] or original_route!=row["route"] or len(canon)!=1 or path_key(next(iter(canon)))!=row["route"]:
                return {**key,"error":"hydrated_id_date_or_route_conflict"}
            lots=modern.get("rewards") or modern.get("reward_set") or []
            rewards=[fragment(lot.get("description")) for lot in lots if isinstance(lot,dict)] if isinstance(lots,list) else []
            title=fragment(modern.get("name")) or trim(page.xpath('//head/title/text()'))
            story=fragment(modern.get("description"))
            if not title or not story:
                return {**key,"error":"hydrated_project_story_missing"}
            return {**key,"native_id":int(row["native_id"]),"canonical_url":next(iter(canon)),
                    "title":title,"blurb":fragment(modern.get("subtitle")),"story":story,"rewards":rewards,
                    "costs":fragment(modern.get("description_funding")),"native_date_witness":native_date,
                    "source_sha256":sha256(body).hexdigest(),
                    "warc_record_id":header.get(b"warc-record-id",b"").decode()}
        if ids!={row["native_id"]} or len(canon)!=1 or path_key(next(iter(canon)))!=row["route"]:
            return {**key,"error":"missing_or_conflicting_project_identity"}
        title=trim(page.xpath('//*[@id="project-header"]//h1//text()') or page.xpath('//head/title/text()'))
        pitch=trim(page.xpath('//*[@id="project-header"]//h2//text()'))
        parts=page.xpath('//*[@id="project-description"]')
        if not title or not parts:
            return {**key,"error":"original_creator_text_not_present"}
        article=parts[0]
        story=trim(list(article.itertext()))
        rewards=[trim(list(node.itertext())) for node in page.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," reward-description ")]')]
        costs=""
        for heading in article.xpath(".//h2|.//h3"):
            phrase=trim(list(heading.itertext()))
            if re.search(r"funding for|funds will|qu.?.+servira|financement|collecte",phrase,re.I):
                costs=trim([s for n in heading.itersiblings() if getattr(n,"tag",None) not in {"script","style"} for s in n.itertext()])
                break
        return {**key,"native_id":int(row["native_id"]),"canonical_url":next(iter(canon)),
                "title":title,"blurb":pitch,"story":story,"rewards":rewards,"costs":costs,
                "source_sha256":sha256(body).hexdigest(),
                "warc_record_id":header.get(b"warc-record-id",b"").decode()}
    except (OSError,ValueError,TypeError,RuntimeError) as error:
        return {**key,"error":f"{type(error).__name__}: {error}"[:160]}

def rule(row):
    if len(row["story"])<150 or PROTECT.search(" ".join((row["title"],row["blurb"],row["story"],*row["rewards"]))):
        return None
    if proof:=expense(row):
        return proof
    for finder in (ulule_production.test, external_cost):
        match=finder({"title":row["title"],"pitch":row["blurb"],
                      "campaign_description":row["story"],"campaign_uses":row["costs"],
                      "public_reward_descriptions":[{"description":x} for x in row["rewards"]]})
        if match:
            name,offer,operation,cost,budget=match
            return {"verdict":"excluded","rule":"ulule_archive_"+name,"scope_evidence":{
                "offer":offer,"operation":operation,"cost":cost,"budget_excerpt":budget}}
    for name,obj,lot in MATERIAL:
        product=obj.search(" ".join((row["title"],row["blurb"],row["story"][:680])))
        item=next((x for x in row["rewards"] if lot.search(x)),None)
        if product and item:
            return {"verdict":"excluded","rule":"ulule_archive_reward_"+name,
                    "scope_evidence":{"product":product.group(),"actual_reward":item[:175]}}
    return None

stats=Counter()
records=list(map(json.loads,queue.open()))
with (folder/"ulule-original-scope-attempts.ndjson").open("w") as audit, \
     (folder/"ulule-confirmed-expense-decisions.ndjson").open("w") as decisions, \
     (folder/"ulule-original-scope-holds.ndjson").open("w") as holds, \
     ThreadPoolExecutor(max_workers=8) as pool:
    for row in pool.map(fetch,records):
        proof=rule(row) if not row.get("error") else None
        stripped={k:v for k,v in row.items() if k not in {"story","rewards","costs","blurb"}}
        print(json.dumps(stripped,ensure_ascii=False),file=audit)
        if proof:
            print(json.dumps({**stripped,**proof},ensure_ascii=False),file=decisions)
            stats["evidence_based_decisions"]+=1
        else:
            reason=row.get("error") or "original_scope_needs_verification"
            print(json.dumps({**stripped,"reason":reason},ensure_ascii=False),file=holds)
            stats[reason]+=1
(folder/"ulule-public-replay-audit.json").write_text(json.dumps({
    "candidate_rows":len(records),"outcomes":stats,"source_cursor":"ulule-joined-public-cursor.ndjson.gz",
    "full_scope_verification":"Original HTML exact canonical slug, native project ID, asset range, capture timestamp and prior verified launch date."
},ensure_ascii=False,indent=2)+"\n")
print(stats,flush=True)
