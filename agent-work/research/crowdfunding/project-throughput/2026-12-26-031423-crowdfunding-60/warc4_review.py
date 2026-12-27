"""Recognize fixed tabletop contests and explicitly deployed video games in original creator captures."""
from warc2_review import *
from warc_purpose import TABLE_GAME,PLAYERS,GOAL,DIGITAL,VIDEO

roleplay=re.compile(r'\b(?:role[\s-]*playing|ttrpg|rpg|game\s+masters?|dungeons?\s*(?:&|and)\s*dragons|osr\b|hex(?:es|agonal|map|crawl|grid)?|regional\s+map|map\s*(?:edit|generat|mak)\w*|cartograph\w*|campaign\s+setting|worldbuilding\s+tool|5th\s+edition|5e|adventure\s+module|skill\s+checks?|pen\s+and\s+paper|juego\s+de\s+rol|jeu\s+de\s+r[ôo]les?|virtual tabletop|gamebook|re[ -]?launch|stretch goals? includes?|bonus (?:map|rules|RPG|rulebook))\b',re.I)
components=re.compile(r"\b(?:[2-9]\d? (?:cards|pawns|tiles|cubes|coins|tokens|player boards)|victory point tracker|victory point tokens?|a deck of [1-9]\d? cards|numbered cards|[1-9]\d? cubes|score pad|score board|score cards?|teams? earns? a score|wooden pawns?|player mats?|rules for scoring)\b",re.I)
bounded=re.compile(r"\b(?:different questions|trivia questions|online games?|matching pairs?|complete as many|match the secret|pairs of cards|find the word|closest to the answer|most correct answers|the crossword|three in a row|poker hands?|number of sets|take the most tricks|most tricks|playing a card|choose a card|play one card|spell words|the next round|throughout the round|won the most rounds|most points|number of points|score a point|last player standing|match symbols?|take turns|remaining cards|take a turn|draw a card|first to reach|the last vote|after twelve rounds|when the deck is empty)\b",re.I)
rights=re.compile(r'\b(?:packaged with an rpg|physical version|tabletop version|based on a board game|board game included|free board game|physical game included|playable board game|print.and.play|d&d inspired|licensed tabletop version|custom maps|interactive atlas|specific tabletop license)\b',re.I)

table_hard=re.compile(r"\b(?:table[ -]?top|pen and paper|print.and.play|roleplaying game rules|ttrpg|d&d compatible|d20 compatible|map editor|rules supplement|printed adventure|physical card game|physical board game|board.game included|partnered with a board game|miniatures?|paper game|gm tools?|story engine|campaign setting book|learn to roleplay|bonus scenarios?)\b",re.I)
digital_delivery=re.compile(r"\b(?:release|launch|deploy|publish|available|ported|download|released|launching|built|built to run|developed|released on|launch on|released for|release for|coming to)\b.{0,55}\b(?:Steam|Nintendo Switch|Windows|Android|iOS|PC|XBox|PlayStation|PS[345]|Google Play|App Store|GOG)\b",re.I)
engine=re.compile(r"\b(?:unity engine|unreal engine|steam store|steam greenlight|on screen|android devices?|PC release|mobile devices?|digital release|downloadable copy|game engine|platform on launch|downloadable game|low.poly|rendered models?|controller inputs?|mouse and keyboard|game build|digital soundtrack|early access on Steam)\b",re.I)
hardware=re.compile(r"\b(?:console controller|arcade stick|gaming mouse|gaming keyboard|handheld console|gaming handheld|handheld game console|replacement buttons|controller parts|controller grips?|grip case|joystick|gamepad|chargers for consoles|keyboard for gamers|headset|gaming chair|USB arcade stick|controller adapter)\b",re.I)
mechanical=re.compile(r"\b(?:usb|analog sticks?|firmware|controller input|spring clip|ac adapter|compatible with|solenoid|arcade buttons?|controls for|headphone jack|mic input|commutat\w*|replace shell|replacement parts|battery pack)\b",re.I)
def assess(job):
 i,date,url,title,pitch,category,loc,queue,idx=job
 r=dict(platform="Kickstarter",native_id=i,launch_utc=date,canonical_url=url,title=title,category=category,capture=loc,plan=queue,plan_offset=idx)
 try:
  page,digest=exact_capture(loc)
  actual=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
  if canon(actual)!=canon(url):return dict(r,status="canonical_route_not_confirmed")
  tiers=[normalize(x) for x in page.xpath(tier_path)]
  story=max(map(normalize,page.xpath(story_path)),key=len,default="")
  text=' '.join((title,pitch,story,*tiers))
  r.update(capture_sha256=digest,story_characters=len(story),reward_fragments=len(tiers))
  if len(story)>180 and category in {"games/video games","games/mobile games"} and not table_hard.search(text) and (d:=digital_delivery.search(story)) and (e:=engine.search(story)) and (a:=VIDEO.search(title+" "+pitch+" "+story)):
   return dict(r,status="exclude_out_of_scope",rule="Creator claims a standalone computer game with executable platform and implementation",matched_text=[a.group(),d.group(),e.group()],text_locator="Original campaign storyteller, delivery and implementation")
  if len(story)>180 and category=="games/gaming hardware" and not table_hard.search(text) and (a:=hardware.search(title+" "+pitch)) and (d:=mechanical.search(story)):
   return dict(r,status="exclude_out_of_scope",rule="Original creator description identifies dedicated console hardware and its mechanical or electrical connection",matched_text=[a.group(),d.group()],text_locator="Creator story and named product")
  if roleplay.search(text) or rights.search(text):
   return dict(r,status="possible_rpg_or_mixed")
  if len(story)>180 and (a:=TABLE_GAME.search(title+" "+pitch+" "+story[:1800])) and (b:=PLAYERS.search(story)) and (c:=GOAL.search(story)) and (d:=components.search(story)) and (e:=bounded.search(story)):
   return dict(r,status="exclude_out_of_scope",rule="bounded competitive or scoring rules and an identified physical component",matched_text=[a.group(),b.group(),c.group(),d.group(),e.group()],text_locator="creator story")
  if len(story)>200 and (a:=VIDEO.search(title+" "+pitch+" "+story[:1800])) and (b:=DIGITAL.search(story)) and not TABLE_GAME.search(text):
   return dict(r,status="exclude_out_of_scope",rule="video game with documented digital distribution target",matched_text=[a.group(),b.group()],text_locator="creator story")
  return dict(r,status="insufficient_creator_witness")
 except (OSError,ValueError,IndexError,html.etree.Error) as e:
  return dict(r,status="archive_request_failed",observed_error=str(e))

if __name__=="__main__":
 a,b=map(int,sys.argv[1:])
 with (root/"warc3-jobs.ndjson").open() as fp:
  jobs=list(map(json.loads,fp))[a:b]
 stats=Counter()
 with (root/f"warc4-{a}-{b}.ndjson").open("w") as out,ThreadPoolExecutor(max_workers=28) as pool:
  for row in pool.map(assess,jobs):
   out.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
   stats[row["status"]]+=1
   if sum(stats.values())%50==0:
    out.flush()
    print(stats,flush=True)
 print(stats,flush=True)
