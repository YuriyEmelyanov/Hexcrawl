"""Reconcile precise rewards and concrete project scope using retained Kickstarter originals."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import file_digest
import json
from pathlib import Path
from urllib.parse import urlsplit

from positive_scope_formats import norm, words

MIX = words(r"(?:(?:our|this|the) (?:role.playing game|tabletop (?:game|rpg))|"
            r"ttrpg|hexcrawl\w*|hex.crawl\w*|point.crawl\w*|"
            r"regional (?:hex|map)|hexagonal (?:tiles|grid|map)|"
            r"roll for terrain|generator for hex\w*|adjacent hex\w*|"
            r"miniature terrain|adventure module|dungeon master|dungeon masters|"
            r"for your (?:campaign|role.playing)|campaign setting|"
            r"stretch goal (?:adds|includes) (?:an? )?(?:adventure|rpg)|"
            r"relaunched|re.launch of|re.launching|our previous (?:kickstarter|campaign)|"
            r"second campaign for|same project|all our games|mystery bundle)")
TABLE = words(r"tabletop|board games?|card games?|miniatures?|dice|game master|dungeon master|"
              r"pen.and.paper|rpg zine|dungeons? and dragons|pathfinder (?:rpg|game)|"
              r"print and play|print.and.play|pnp edition|choose your own adventure|map editor|"
              r"mapping tool|digital map making|region generator|gamebook|paper minis")
REWARD = words(r"receive|includes?|own copy|you get|you.ll get|you will get|pledge level|"
               r"will send|delivery|deliver\w*|your copy|one copy|ships? to")
# main offer in the creator pitch or introductory paragraphs, concrete function
# anywhere in the creator's account and a distinct statement in a public reward.
RULES = [
 ("downloadable console or computer game",
  r"video[ -]?games?|2d platformer|3d platformer|side.scrolling platformer|tower.defense game|"
  r"first.person shooter|point.and.click adventure game|metroidvania|digital visual novel|"
  r"mobile games?|arcade platformer|browser game|computer game|indie video games?",
  r"steam greenlight|steam store|steam release|mac and pc|windows and linux|nintendo switch|"
  r"playstation [345]|xbox (?:one|live|series)|itunes app store|apple app store|google play store|"
  r"download(?:able)? (?:on|for) (?:pc|windows|mac|ios|android)|unity engine|unreal engine",
  r"steam (?:key|code|download)|download (?:of |for )?(?:the )?game|game (?:on|for) (?:pc|mac|windows|steam|xbox|ps[345]|playstation)|"
  r"steam version|xbox one version|copy of the (?:pc|mac|digital) game|"
  r"(?:digital|drm.free|downloadable) copy of (?:our|the) game|supporter steam key"),
 ("literal physical film delivery",
  r"documentary(?: film)?|short film|feature film|indie movie|cinema documentary|"
  r"actual play film|animated short|live action film|short documentary|documentary production",
  r"film crew|scenes?|rent (?:shooting|filming) equipment|shoot on location|"
  r"director of photography|we (?:film|filmed|shoot|shot)|post.production|cinema screening|"
  r"film premiere|filming expenses|subtitl\w*|film festival|shooting schedule",
  r"(?:dvd|blu.ray) (?:copy|disc|of|edition)|copy of (?:our |the )?(?:documentary|film)|"
  r"(?:digital )?(?:download|copy) of (?:the |our )?(?:finished )?(?:film|movie|documentary)|"
  r"private screening of (?:the|our) (?:documentary|film)|"
  r"(?:ticket|passes|tickets) to (?:the |our )?(?:film premiere|screening)|finished film on dvd"),
 ("exact non-interactive printed material",
  r"photographic book|photography book|photo book|photobook|book of photographs|"
  r"memoir|illustrated cookbook|book of recipes|poetry collection|collection of poems|book of poems|"
  r"poetry chapbook|children.s picture book|historical novel|our cookbook|garden guide",
  r"printing costs|print run|printing and binding|publisher|printing presses|hardcover edition|"
  r"paperback edition|design and layout|signed copies|printing the book|isbn|"
  r"print the books|final manuscript|printing [0-9,]+ copi(?:es|es of)",
  r"(?:paperback|hardcover|hardback|softcover) (?:copy|edition)|"
  r"signed copy of (?:the |our |my )?(?:book|memoir|cookbook|collection)|"
  r"(?:printed|physical) copy of (?:our |the |my )?(?:book|memoir|cookbook|collection)|"
  r"(?:hardback|hardcover|printed) book|paperback of (?:my|our|the)"),
 ("printed photo show or art edition",
  r"photo exhibition|photography exhibit|photographic exhibition|"
  r"collection of photographs|photography exhibition|fine.art prints|linocut print\w*|fine art calendars?",
  r"photo shoot|gallery walls?|framing costs|printing and framing|exhibition space|"
  r"opening exhibition|printmaking studio|exhibition of photographs|the art gallery|paper stock",
  r"(?:signed|numbered|limited.edition|archival) (?:photograph\w*|prints?)|"
  r"printed photographs|prints? of your choice|mounted print|framed print|photography calendar"),
 ("exact named recorded release",
  r"record (?:our|my) (?:new |debut |next |first )?(?:album|ep|record)|"
  r"our (?:debut|next|first|second|new) (?:album|ep|record)|"
  r"first (?:full.length |studio )?album|studio album|full.length album|new ep|debut record",
  r"studio time|recording studio|mix (?:and|&) master|mixing and mastering|"
  r"mastering engineer|mastering fees|vinyl pressing|mastered the record|cd duplication|"
  r"recording sessions|studio recording|mixing the album|record with (?:a|our)",
  r"(?:signed |physical )?cd (?:copy|of|edition)|(?:album|ep) on (?:cd|vinyl)|"
  r"(?:vinyl|digital|physical) copy of (?:our |my |the )?(?:new |finished )?(?:album|ep|record)|"
  r"(?:digital |mp3 )?download of (?:our |the |my )?(?:full |new )?(?:album|ep|single)|"
  r"cd and (?:a |the )?digital download|the finished cd|signed vinyl"),
 ("physical touring production",
  r"theatre production|theater production|stage production|live stage play|touring play|"
  r"live dance performance|touring theatre|dance recital|live theatre production|theatre festival",
  r"rent the theatre|theatre rental|stage lighting|choreograph\w*|stage performances|"
  r"perform on stage|stage costumes|theater venue|stage venue|live audience|booked the venue",
  r"(?:ticket|tickets) to (?:the |a |our )?(?:live performance|opening night|show|performance)|"
  r"two seats at the theatre|a ticket to the premiere|theatre tickets|program signed by the cast"),
 ("household product actual delivery",
  r"bike bag|bicycle fender|external battery pack|leather wallet|backpack strap|miniature photo printer|"
  r"iphone case|ipad stand|phone charger|rechargeable headlamp|bicycle lights?|portable speaker|"
  r"garden planter|homemade soap|beard oil|handcrafted leather bag|portable hammock",
  r"usb.c port|battery pack|charging cable|led bulb|stitched leather|fits (?:into|your)|"
  r"pressure fit|charge your phone|sewn by hand|manufacturing costs|injection mold|"
  r"prototype is finished|first production run|designed for cyclists|hand made in",
  r"(?:one |your |two )(?:new |original )?(?:bike bag|bicycle fender|external battery pack|leather wallet|"
  r"backpack strap|iphone case|ipad stand|phone charger|rechargeable headlamp|bicycle lights?|portable speaker|"
  r"garden planter|bottle of beard oil|handcrafted leather bag|portable hammock)"),
 ("educational recorded or defined curriculum",
  r"video course|online video course|online class|bilingual children.s book|"
  r"learn to code|online curriculum|computer programming tutorials|online spanish lessons",
  r"video lessons|recorded lessons|full curriculum|project files|online classes|"
  r"language lessons|spoken spanish|learn vocabulary|practical exercises|web development lesson",
  r"full (?:video )?course|online course access|access to the (?:entire |full )?(?:course|lessons|tutorials)|"
  r"all video lessons|copy of the (?:lesson books|bilingual workbook)|"
  r"(?:hours|videos) of instruction|access to all (?:the )?video lessons"),
]
COMPILED=[(name,words(m),words(a),words(b)) for name,m,a,b in RULES]

def assessment(row, archived):
    title=norm(row.get("title",""))
    body=norm(row.get("story","") if archived else row.get("pitch",""))
    blurb=norm(row.get("blurb","") if archived else row.get("pitch",""))
    offers=[norm(t) for t in (row.get("rewards") or []) if isinstance(t,str)]
    alternate=[norm(t) for field in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts","alternate_offer_texts")
               for t in row.get(field,[]) if isinstance(t,str)]
    text=" ".join([title,blurb,body,*offers,*alternate])
    if MIX.search(text) or TABLE.search(text):
        return "regional_tabletop_or_alias_signal", []
    matches=[]
    for rule,item,work,reward in COMPILED:
        lead=title+" "+blurb+" "+body[:1000]
        if not archived and rule!="downloadable console or computer game":
            continue
        target=item.search(lead)
        concrete=work.search(body)
        if not target or not concrete or target.group()==concrete.group():
            continue
        if archived:
            fulfilled=next((m for tier in offers if REWARD.search(tier) and (m:=reward.search(tier))),None)
            if not fulfilled:
                continue
            if len(body)<200:
                continue
            if rule=="household product actual delivery" and target.group().rstrip("s") not in fulfilled.group():
                continue
            matches.append((rule,target.group(),concrete.group(),fulfilled.group()))
        else:
            matches.append((rule,target.group(),concrete.group(),None))
    return "scanned", matches

def manual_match(row, case):
    title=norm(row.get("title",""))
    body=norm(row.get("story",""))
    pitch=norm(row.get("blurb",""))
    return (len(body)>=200 and
            norm(case["scope"]).casefold() in " ".join((title,pitch,body)).casefold() and
            norm(case["expense"]).casefold() in body.casefold())


def run(root, original, thin, final):
    cache=json.load(gzip.open(root/"prior-replay-cache.json.gz","rt"))
    known={int(y):set(map(str,pop)) for y,pop in cache["named_population"].items()}
    used={str(n) for p,n in cache["native_keys"] if p=="Kickstarter"}
    used.update(map(str,json.load(gzip.open(root/"legacy-credited-native.json.gz","rt"))))
    veto=json.loads((root/"kickstarter-reward-veto.json").read_text())
    manual=json.loads((root/"kickstarter-original-manual.json").read_text())
    captures=defaultdict(list)
    verified_cases=set()
    counts={}
    for path in [original,*thin]:
        archived=path==original
        stat=Counter()
        with path.open("rb") as stream:
            sha=file_digest(stream,"sha256").hexdigest()
        for i,row in enumerate(map(json.loads,path.open()),1):
            k=str(row.get("native_id") or "")
            if not k or k in used or not row.get("canonical_url") or not row.get("launch_utc"):
                continue
            year=datetime.fromisoformat(row["launch_utc"]).year
            if k not in known.get(year,set()):
                continue
            if archived and not (row.get("source_sha256") and row.get("archive_url") and row.get("native_id_and_date_witness")):
                continue
            state,matches=assessment(row,archived)
            stat[state]+=1
            if archived and k in manual and manual_match(row,manual[k]) and (state=="scanned" or manual[k].get("published_scope_source")):
                case=manual[k]
                verified_cases.add(k)
                matches=[("manually confirmed commissioned output",case["scope"],case["expense"],None)]
            if matches: stat["candidate_rows"]+=1
            locators={field:row.get(field) for field in ("source_sha256","archive_url","source_capture",
                      "source_line","source_csv_line","archive_member","source_row_in_line",
                      "original_row_collection","prior_source_checkpoint","retained_local_row") if row.get(field)}
            core={field:row.get(field) for field in ("platform","native_id","title","canonical_url","launch_utc","category")}
            core.update(locators,retained_input=str(path),retained_input_row=i)
            if archived or locators:
                captures[k].append((core,archived,state,matches,row.get("blurb") or row.get("pitch") or ""))
        counts[str(path)]={"sha256":sha,"rows_by_state":dict(stat)}
    decisions,holds=[],[]
    causes=Counter()
    for k, entries in captures.items():
        found=[x for x in entries if x[3]]
        if not found: continue
        strong=[x for x in found if x[1]]
        primary=strong or found
        selected=primary[0]
        core,archived,_,matches,pitch=selected
        labels={m[0] for _,_,_,proofs,_ in primary for m in proofs}
        identity={(x[0]["launch_utc"][:10],urlsplit(x[0]["canonical_url"]).path.rstrip("/")) for x in entries}
        if k in veto:
            reason=veto[k]
        elif any(x[2]!="scanned" for x in entries) and not (k in verified_cases and manual[k].get("published_scope_source")):
            reason="regional_tabletop_or_alias_signal"
        elif len(identity)!=1:
            reason="unresolved_native_source_identity"
        elif len(labels)!=1:
            reason="competing_exact_funded_offers"
        elif not strong and any(x[1] for x in entries):
            reason="creator_full_description_does_not_close_thin_candidate"
        else:
            label,item,op,pledge=matches[0]
            decisions.append({**core,"source_url":core.get("archive_url") or core["canonical_url"],
                  "rule":"retained_original_exact_reward_scope" if archived else "retained_title_digital_delivery",
                  "subtype":label,"verdict":"excluded","scope_evidence":{"product":item,"operation":op,
                  "reward":pledge,"retained_pitch":pitch[:260],"manual_finding":manual[k]["finding"] if k in verified_cases else None, "published_scope_source":manual[k].get("published_scope_source") if k in verified_cases else None},"checked_source_versions":len(entries)})
            continue
        causes[reason]+=1
        holds.append({**core,"reason":reason})
    collect=lambda rows:"".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows)
    (root/"kickstarter-reward-local.ndjson").write_text(collect(decisions))
    if final:
        (root/"stocked-bounded-practical-decisions.ndjson").write_text(collect(decisions))
        (root/"stocked-precise-reward-holds-00000.ndjson.gz").write_bytes(gzip.compress(collect(holds).encode(),mtime=0))
    stats={"frames":counts,"distinct_native_rows":len(captures),
           "distinct_original_story_rows":sum(any(x[1] for x in xs) for xs in captures.values()),
           "candidate_count":len(decisions),"manual_original_witnesses_matched":len(verified_cases),"by_source_kind":dict(Counter(row["rule"] for row in decisions)),
           "by_output":dict(Counter(row["subtype"] for row in decisions)),
           "holds":len(holds),"hold_reasons":dict(causes)}
    (root/"stocked-bounded-practical-audit.json").write_text(json.dumps(stats,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in stats.items() if k!="frames"})

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root",type=Path)
    cli.add_argument("original",type=Path)
    cli.add_argument("thin",nargs="*",type=Path)
    cli.add_argument("--final",action="store_true")
    args=cli.parse_args()
    run(args.root,args.original,args.thin,args.final)
