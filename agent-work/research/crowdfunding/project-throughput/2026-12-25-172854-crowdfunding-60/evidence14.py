"""Reconcile pending lead IDs to the archived native campaign outcomes."""
import csv,io,json,zipfile
from pathlib import Path
root=Path(__file__).parent
pending={r['native_id']:r for r in map(json.loads,(root/'hex-holds13.ndjson').open())}
verified={
1887231544:("supplement", "Campaign for a tabletop world cyclopedia tied to the proposed solo/co-op hexcrawl. Failed; keep as stated intent.",[]),
1230915782:("zine", "Creator confirms hex exploration across prepared maps. Release and overlap with other Spirit of Adventure campaigns require further verification.",[]),
11861742:("zine", "Archived creator text confirms an OSR hexcrawling zine. Exact published procedure and supported system remain open.",[]),
144011296:("adventure", "Creator archived pitch describes a post-apocalyptic hex-crawl adventure. Failed; keep as stated intent.",["https://teylen.blog/2019/02/24/crowdfunding-collection-98/"]),
868892876:("standalone_game", "Creator identifies standalone solo tabletop sci-fi RPG with hexcrawl in space. Check whether terrain is generated in play and retain applicability limit for land-map scenarios.",[]),
1458701903:("bundle", "Campaign bundles the older Hot Springs Island reprint and Marlo's Mire. Publisher offers the sequel; tier-level attribution and overlap are unverified. Keep all backers at campaign level.",["https://shop.swordfishislands.com/shipwrecked-in-the-swordfish-islands/","https://archive.therathole.ca/marlos-mire-kickstarter/"]),
20402950:("adventure", "Archived creator text identifies system-agnostic island hexcrawl. Canceled; keep stated intent and compare with any later relaunch.",[]),
1486268017:("adventure", "Archived creator text confirms system-neutral fantasy hexcrawl. Keep funding as a campaign measure; exact published procedure remains open.",["https://www.backerkit.com/projects/potatocubed/ends-of-the-earth"]),
1310191439:("standalone_game", "Creator's published product confirms solo RPG about exploring and rebuilding a region. Inspect procedure before assigning map-creation or ready-play coefficient.",["https://pearlyn.itch.io/primordial-behemoths-rebuilding-terra"]),
}
rows=[]
by_number={r['archive_row']:r for r in pending.values()}
with zipfile.ZipFile(root/'april.zip') as archive,io.TextIOWrapper(archive.open(archive.namelist()[0]),encoding='utf-8-sig') as source:
 for index,a in enumerate(csv.DictReader(source),1):
  if index in by_number:
   r=by_number[index]
   i=r['native_id']
   assert int(a['id'])==i and a['project_url']==r['url']
   if i in verified:
    typ,reason,sources=verified[i]
    rows.append({**r,"decision":"include_confirmed_campaign","format":typ,"reason":reason,"outcome":a['state'],"backers":int(a['backers_count']),"pledged":a['pledged'],"currency":a['currency'],"funding_metric":"gross campaign backers","paid_demand":a['state']=='successful',"sources":[r['url'],*sources]})
  if index>=max(by_number): break
assert len(rows)==len(verified)
(root/'hex-evidence14.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows))
(root/'hex-holds14.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for i,r in pending.items() if i not in verified))
