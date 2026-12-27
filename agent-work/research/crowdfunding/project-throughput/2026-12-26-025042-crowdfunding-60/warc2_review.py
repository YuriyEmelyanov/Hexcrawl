"""Recover project purpose from exact archived creator text and reward descriptions."""
import json,re,sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from warc_purpose import exact_capture, canon, normalize, root, GATE, MIX, PLEDGE, html
from review_stock import rules, HOLD
from review_profile import classify_text

story_path='//*[contains(concat(" ", normalize-space(@class), " "), " full-description ") or contains(concat(" ", normalize-space(@class), " "), " formatted-lists ") or @id="project-description" or @id="project-description-content"]'
tier_path='//*[contains(concat(" ", normalize-space(@class), " "), " pledge__reward-description ") or contains(concat(" ", normalize-space(@class), " "), " pledge__reward-title ") or contains(concat(" ", normalize-space(@class), " "), " pledge__reward-items ")]'
unambig=re.compile(r'\b(?:role[\s-]*playing|ttrpg|rpg|game\s+masters?|dungeons?\s*(?:&|and)\s*dragons|osr|hex(?:es|agonal|map|crawl|grid)?|regional\s+map|map\s*(?:edit|generat|mak)\w*|cartograph\w*|campaign\s+setting|worldbuilding\s+tool|5th\s+edition|5e|adventure\s+module|skill\s+checks?|pen\s+and\s+paper|juego\s+de\s+rol|jeu\s+de\s+r[ôo]les?|dice sets?|virtual tabletop|board games?|miniatures?|re[ -]?launch)\b',re.I)
materials=re.compile(r'\b(?:wallets?|sunglasses|portable chargers?|earrings?|bracelets?|knitwear|socks|shirts?|gloves|jackets?|scarves|pillows?|towels?|toothbrush\\w*|necklaces?|coffee beans?|coffee subscriptions?|cakes?|chocolates?|notebooks?|honey|jams?|teabags?|tea bags?|mugs?|espresso cups?|ceramic bowls?|terrariums?|bottles?|phone cases?|cable organizers?|lens filters?|camera straps?|coffee grinders?|pen cases?|sketchbooks?|plant pots?|bike lights?)\b',re.I)
media=re.compile(r'\b(?:picture book|children.s book|photo book|photobook|book of poems|book of essays|cookbook|comic book|graphic novel|poetry collection|music album|studio album|full.length album|album download|vinyl record|film premiere|film screening|cinema tickets|opera tickets|concert tickets|tickets to the show|certificate for the workshop)\b',re.I)
def read(job):
 i,date,url,title,pitch,category,loc,queue,idx=job
 r=dict(platform="Kickstarter",native_id=i,launch_utc=date,canonical_url=url,title=title,category=category,capture=loc,plan=queue,plan_offset=idx)
 try:
  page,digest=exact_capture(loc)
  actual=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
  if canon(actual)!=canon(url):return dict(r,status="canonical_route_not_confirmed")
  tiers=[normalize(x) for x in page.xpath(tier_path)]
  story=max(map(normalize,page.xpath(story_path)),key=len,default="")
  context=' '.join((title,pitch,story,*tiers))
  r.update(capture_sha256=digest,story_characters=len(story),reward_fragments=len(tiers))
  if unambig.search(context):
   return dict(r,status="possible_rpg_or_mixed")
  docs=[(f"reward fragment {j+1}",data) for j,data in enumerate(tiers) if len(data.split())>=6]
  if len(story)>180:docs.insert(0,("creator story",story[:2000]))
  doc_tag=media if category.startswith(("music","film","publishing","dance","theater","comics","photography")) else materials
  for source,data in docs:
   proof=doc_tag.search(data)
   if proof and doc_tag.search(title+' '+pitch) and (PLEDGE.search(data) or source=="creator story"):
    a=doc_tag.search(title+' '+pitch)
    if a.group().lower()!=proof.group().lower():
     continue
    return dict(r,status="exclude_out_of_scope",rule="specific product in creator pitch also identified in primary offer",matched_text=proof.group(),text_locator=source,evidence_excerpt=data[max(0,proof.start()-45):proof.end()+95])
   if source=="creator story" and (q:=classify_text(title,data,category,True)):
    return dict(r,status="exclude_out_of_scope",rule="specific product classified from long creator story",matched_text=q,text_locator=source,evidence_excerpt=data[:200])
  return dict(r,status="insufficient_creator_witness")
 except (OSError,ValueError,IndexError,html.etree.Error) as e:
  return dict(r,status="archive_request_failed",observed_error=str(e))

if __name__=="__main__":
 a,b=map(int,sys.argv[1:])
 with (root/"warc2-jobs.ndjson").open() as fp:
  jobs=list(map(json.loads,fp))[a:b]
 stats=Counter()
 with (root/f"warc2-{a}-{b}.ndjson").open("w") as out,ThreadPoolExecutor(max_workers=28) as pool:
  for row in pool.map(read,jobs):
   out.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
   stats[row["status"]]+=1
   if sum(stats.values())%50==0:
    out.flush()
    print(stats,flush=True)
 print(stats,flush=True)
