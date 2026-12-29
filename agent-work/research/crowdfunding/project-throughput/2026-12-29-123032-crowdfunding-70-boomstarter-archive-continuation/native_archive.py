"""Recover first-party archived Boomstarter text and preserve distinct campaign IDs."""
from hashlib import sha256
import json
import re
from urllib.error import HTTPError
from urllib.parse import unquote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from lxml import html



PROJECT_ID = re.compile(r"(?:window\.)?gon\.Project\s*=\s*(\{[^\n]*?\});")
ROLE_CLUE = re.compile(r"rolev|rpg|pathfinder|geks|hexcrawl|nastoln|kartograf|"
                       r"descent|masmorr|shadowdark|mausritter|skript", re.I)

BOOM = "Boomstarter"

class PublicArchiveRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, new_url):
        target = urlsplit(new_url)
        if target.hostname!="web.archive.org" or target.query or target.fragment:
            raise ValueError("Archived redirect outside the query-free public queue")
        return super().redirect_request(req,fp,code,message,headers,new_url)




def route(link):
    url = urlsplit(link.strip())
    if not url.hostname or url.hostname.removeprefix("www.") != "boomstarter.ru":
        return None
    bits = unquote(url.path).strip("/").split("/")
    if len(bits) != 3 or bits[0] != "projects":
        return None
    if (any(not bit or any(c in bit for c in "{}:<> \r\n") for bit in bits[1:])
        or bits[1] in {"discover", "search", "new", "page", "index", "project", "users"}):
        return None
    return "/".join(bits[1:]).casefold()


def normalize(text):
    return " ".join(text.split())


def visible(element):
    return normalize(" ".join(element.itertext()))


def metas(doc, key):
    return normalize(doc.xpath(f'string(//meta[@property="{key}"]/@content)'))


def number(text):
    match=re.search(r"[0-9]+(?:[ ,.\u00a0\u202f]+[0-9]+)*",text)
    if not match:
        return None
    compact=re.sub(r"\s","",match.group())
    groups=re.split(r"[.,]",compact)
    groups=groups[:-1] if len(groups)>1 and len(groups[-1])<=2 else groups
    if not all(len(g)==3 for g in groups[1:]):
        return None
    return int("".join(groups))


def record_pages(record, raw, final_url):
    doc=html.fromstring(raw,parser=html.HTMLParser(encoding="utf-8"))
    title=metas(doc,"og:title")
    pitch=metas(doc,"og:description")
    canonical=metas(doc,"og:url")
    canonroute=route(canonical)
    host_site=metas(doc,"og:site_name").casefold()
    if not canonroute or host_site!="boomstarter" or not title:
        return dict(status="no_or_unrelated_native_campaign_metadata",canonical_url=canonical)
    site_match=PROJECT_ID.search(raw.decode("utf8",errors="replace"))
    project_data={}
    if site_match:
        try:
            project_data=json.loads(site_match.group(1))
        except json.JSONDecodeError:
            pass
    ids={int(i) for i in doc.xpath('//*[@data-project-id]/@data-project-id') if i.isdecimal()}
    if str(project_data.get("id","")).isdecimal():
        ids.add(int(project_data["id"]))
    if len(ids)!=1:
        return dict(status="missing_or_inconsistent_native_id",canonical_url=canonical,title=title,seen_ids=sorted(ids))
    native_id=next(iter(ids))
    old_creator,old_slug=record["route"].split("/")
    new_creator,new_slug=canonroute.split("/")
    numeric_alias=(str(native_id) in (old_slug,new_slug)
                   and (old_creator==new_creator or str(project_data.get("creator_id")) in (old_creator,new_creator)))
    if canonroute!=record["route"] and old_slug!=new_slug and not numeric_alias:
        return dict(status="unexpected_original_redirect",native_id=native_id,canonical_url=canonical,title=title)
    statistics=doc.xpath('//div[contains(concat(" ",normalize-space(@class)," ")," statistics ")]')
    stat=statistics[0] if statistics else html.Element("div")
    def statclass(name):
        return stat.xpath(f'.//*[contains(concat(" ",normalize-space(@class)," ")," {name} ")]')
    def s(name):
        return " ".join(visible(el) for el in statclass(name))
    supporters=number(s("backers-now") or s("backers"))
    pledged=number(s("backed-now") or s("pledged"))
    goal=number(s("backed-target") or s("goal"))
    states=[(visible(el),el.get("class","")) for el in statclass("state")]
    timers=[visible(el) for el in statclass("timer")]
    closing_text=s("time-left")
    outcome="unknown"
    if any(value.casefold() in {"успешный","успешно завершён","успешно завершен"}
           or "successful" in classes.split() for value,classes in states):
        outcome="successful"
    elif any(value.casefold() in {"неуспешный","неуспешно","неуспешно завершён","неуспешно завершен"}
             or "failed" in classes.split() for value,classes in states):
        outcome="failed_explicit_final_state"
    elif (project_data.get("type") == "deadline" and goal is not None
          and pledged is not None and 0 <= pledged < goal and any(
              re.fullmatch(r"Заверш[её]н[ао]?\s+\d{1,2}\s+[а-яё]+\s+20\d{2}", v,re.I) for v in timers)):
        outcome="closed_fixed_goal_below_target"
    body=doc.xpath('//*[@id="content"]//div[@class="description"]')
    if not body:
        body=doc.xpath('//div[@class="description"][.//p and not(.//script)]')
    story=next((visible(el) for el in body if len(visible(el))>=80),"")
    launch_proof=(
        "final_platform_status" if outcome in {"successful","failed_explicit_final_state"}
        else "platform_funding_received" if (supporters or 0)>0 or (pledged or 0)>0
        else "published_completed_stat_panel" if outcome=="closed_fixed_goal_below_target" or (
            len(closing_text) and closing_text.casefold() in {"проект завершен","проект завершён"}
            and goal and pledged is not None) else None)
    if not (pitch or story):
        status="native_campaign_text_absent"
    elif not launch_proof:
        status="native_id_without_proved_launch"
    else:
        status="ready_to_review"
    return dict(status=status,native_id=native_id,canonical_url="https://boomstarter.ru/projects/"+canonroute,
                canonical_route=canonroute,platform=BOOM,title=title,pitch=pitch,story=story[:12000],
                story_chars=len(story),positive_launch_witness=launch_proof,
                paragraphs=[visible(p) for p in (body[0].xpath(".//p|.//li|.//h2|.//h3") if body else []) if 12 <= len(visible(p))][:65],
                supporters=supporters,pledged_rub=pledged,goal_rub=goal,outcome_evidence=outcome,
                mode=project_data.get("type"),public_state=states,timer_text=timers,closing_text=closing_text,final_url=final_url)


def fetch(record):
    target=urlsplit(record["original_url"])
    if (target.hostname not in {"boomstarter.ru","www.boomstarter.ru"} or
        target.scheme not in {"http","https"} or target.query or target.fragment or
        target.username is not None or target.password is not None or
        not re.fullmatch(r"\d{14}",record["capture"])):
        return {"route":record["route"],"capture":record["capture"],"status":"excluded_nonpublic_or_ambiguous_request"}
    url="https://web.archive.org/web/"+record["capture"]+"id_/"+record["original_url"]
    target={**record,"archive_url":url}
    try:
        req=Request(url,headers={"User-Agent":"Mozilla/5.0"})
        with build_opener(PublicArchiveRedirects()).open(req,timeout=12) as result:
            final=result.url
            if urlsplit(final).hostname!="web.archive.org":
                return dict(target,status="redirect_outside_archived_page",final_url=final)
            content=result.read(625000)
        return {**target,**record_pages(record,content,final),"source_sha256":sha256(content).hexdigest(),
                "source_bytes_examined":len(content)}
    except HTTPError as error:
        return dict(target,status="retrieval_failed",observed_error=str(error),
                    http_status=error.code,retry_after=error.headers.get("Retry-After"))
    except (OSError,ValueError) as error:
        return dict(target,status="retrieval_failed",observed_error=str(error))


