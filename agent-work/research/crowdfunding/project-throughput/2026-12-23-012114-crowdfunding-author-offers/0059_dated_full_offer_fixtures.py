"""Find high-confidence creator offers from full story and reward payloads."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

root=Path(__file__).parent
base=import_module("2016_xridge_story_classification")
prior=set(json.loads((root/"r5-throughput-exact-known-for-next.json").read_text()))
for x in ("r6-xridge-explicit.json","r6-kickstarter-ranked.json","r6-localized-offers.json","r6-xridge-ranked.json","r6-master-affirmative.json",
          "r6-master-first.json","r6-master-second.json","r6-master-specific-formats.json","r6-other-original-ranked.json","r6-other-original-ranked-second.json",
          "r6-conventional-game-goods.json","r6-digital-games.json"):
    prior.update(r["native_id"] for r in json.loads((root/x).read_text()))
prior.update((244108867,616278024,900158115,1623928728,1858195447,844359900))
p1=json.loads((root/"2016-xridge-joined-expanded.json").read_text())["rows"]
p2=json.loads((root/"2016-other-original-stories.json").read_text())["rows"]
sources={int(r["native_id"]): (r,r.get("published_description",r.get("pitch","")),r.get("story",r.get("public_description","")),r.get("public_rewards","")) for r in p1+p2}
extra_guard=re.compile(r"\b(?:game\w*|dungeons?|monsters?|cartograph\w*|maps?|hex\w*|dice|characters? sheets?|"
                       r"trading cards|choose your own|adventure module|role[ -]?play\w*|"
                       r"bonus game|licensed miniature|publish our setting|world builder|campaign guide|companion gameplay)\b",re.I)
families={
 "concrete_dedicated_hardware": r"(?:(?:arduino|raspberry pi) (?:controller|board|case|shield)|(?:phone|tablet|iphone) (?:case|stand|holder|mount)|(?:wooden|aluminum|aluminium) (?:case|stand|holder|mount)|"
         r"(?:bicycle|bike) (?:rack|light|carrier|lock|helmet|frame|pump)|(?:dog|pet) (?:leash|harness|bowl|collar)|(?:window|door|bike) sensor|(?:camera|monitor) (?:mount|stand|holder)|"
         r"(?:midi|usb|audio) (?:interface|controller|cable)|(?:usb|wireless) charger|(?:electronic|digital|mechanical) (?:watch|clock|tuner))",
 "concrete_recording_edition": r"(?:vinyl|album|music video|digital album|CD|music recording|mixtape|EP)",
 "specific_published_media": r"(?:photobook|photography book|photo book|coffee[ -]table book|artbook|art book|book of poems|book of photographs|poetry chapbook|"
         r"graphic novel|cookbook|comic anthology|comic book|printed calendar|recipe book|photography calendar|art print|poster)",
 "specific_stage_offer": r"(?:on.stage|theatrical production|stage production|world premiere|opera|dance recital|ballet|music festival|concert|theatrical performance)",
 "explicit_film_project": r"(?:short[ -]film|student film|feature film|independent film|documentary film|documentary|animated short|short documentary|filmed interviews)",
 "dedicated_fashion_home": r"(?:tote bags?|messenger bags?|storage bins?|cast iron pan|watch straps?|tent stakes?|travel blankets?|natural soaps?|sunglasses|hair products?|"
         r"silver earrings?|leather briefcase|kitchen utensil|shoe inserts?|wedding rings?|wooden desk|wall clock|light bulbs?|fountain pen|aeropress|coffee mug|coffee machine)"
}
types=[[kind,re.compile(r"\b"+form+r"\b",re.I)] for kind,form in families.items()]
details=re.compile(r"\b(?:fund\w*|pledge\w*|support\w*|pre.order\w*|early bird|shipping|delivery|manufacturer|"
                   r"handmade|manufacturing|print\w*|poster\w*|CDs?|songs?|choreographer|theatre|stage|cast|"
                   r"hardcover|paperback|record\w*|film\w*|post.production|broadcast\w*|actor|stainless steel|USB|"
                   r"made of|designed for|prototype|custom\w*|engraving|aluminu?m|charger|pins?|silicone|"
                   r"guitar|studio|first edition|launch date|episode|premiere|soundtrack|packaging)\b",re.I)
rows=[];counts=Counter()
strip=lambda s: " ".join((s or "").split())
for nid,(r,pitch,story,rewards) in sources.items():
    if nid in prior:
        continue
    short=strip(r["title"]+" "+pitch)
    story,rewards=strip(story),strip(rewards)
    combined=short+" "+story+" "+rewards
    if r.get("guard") or r.get("thematic_hold") or base.BLOCK.search(combined) or extra_guard.search(short+" "+rewards):
        continue
    if len(story)<280 or not r.get("source_url"):
        continue
    for kind,p in types:
        a=p.search(short)
        if not a:
            continue
        b=p.search(rewards)
        which="public_rewards"
        if not b:
            b=p.search(story)
            which="public_description"
        if not b:
            continue
        source=rewards if which=="public_rewards" else story
        frag=source[max(0,b.start()-90):b.end()+175]
        c=next((x for x in details.finditer(frag) if x.group().casefold() not in a.group().casefold()),None)
        if not c:
            continue
        row={k:v for k,v in r.items() if k not in ("story","thematic_hold","public_description","public_rewards","guard")}
        row.update(native_id=nid,launch_year=int(row["launch_year"]),rule_id=kind,pitch=pitch,score_window=which,
                   evidence_terms=[a.group(),b.group(),c.group()],evidence_excerpt=frag)
        rows.append(row);counts[kind]+=1
        break
rows.sort(key=lambda r:(r["rule_id"],r["launch_year"],r["native_id"]))
(root/"r6-full-typed-corroboration.json").write_text(json.dumps(rows,ensure_ascii=False))
print(len(rows),counts)
