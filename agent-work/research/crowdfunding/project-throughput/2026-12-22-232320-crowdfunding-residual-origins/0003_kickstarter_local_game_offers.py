"""Find unresolved Kickstarter originals describing local play or dedicated RPG accessories."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

here=Path(__file__).parent
base=import_module("2323_review_remaining")
settled=set()
for line in (here/"0000-r5-current-native-decisions.jsonl").open():
    platform,nid,_=json.loads(line)
    if platform=="Kickstarter":
        settled.add(nid)
reg=re.compile(r"\b(?:hex[- ]?crawls?\w*|hex[- ]?(?:grid|maps?)|\bhexes\b|regional|overland|wilderness|"
               r"world maps?|campaign maps?|world ?build\w*|territorial|landmass|gazetteer|"
               r"explor(?:e|ing|ation) (?:the |our |a )?(?:region|world|realm|island|sea)|"
               r"region by region|map pack|modular map|sandbox|point[- ]?crawl|"
               r"across (?:the |a )?(?:world|sea|island|continent|kingdom)|"
               r"adventure module and regional|hexagonal (?:tiles?|grid)|mobile/physical combination)\b",re.I)
rules=[
 ("literal_excursion_at_one_location",
  r"\b(?:haunted house|haunted mansion|haunted castle|dungeon floorplan|mega[ -]dungeon|"
  r"ghost train|single dungeon|single session mystery|murder mystery dinner|"
  r"one[ -]shot (?:horror|investigation|escape|adventure)|pocket dungeon|"
  r"single[ -]location (?:mystery|horror|adventure)|"
  r"a local (?:murder|heist|robbery|investigation)|point[ -]and[ -]click mansion|"
  r"castle rooms|temple floor plans?|single castle|haunted hotel)\b",
  r"\b(?:one[ -]shot|rooms?|corridors?|parlours?|doors?|basement|"
  r"inside the (?:building|castle|mansion|manor|dungeon|hotel)|floor[ -]?plan\w*|"
  r"culprits?|suspects?|murder|trap\w*|quick mystery|"
  r"local (?:investig|police)|haunt|\d+ (?:dungeon )?levels?|"
  r"play in (?:a|one) session|a single evening|"
  r"single encounter|room[ -]by[ -]room|hear clues|locked (?:in|door))\b"),
 ("tabletop_supporting_audio_or_production",
  r"\b(?:rpg soundtrack|original soundtrack|table[ -]top soundtrack|soundboard for|"
  r"podcast for (?:gamemasters|gms)|actual[ -]play (?:show|podcast)|"
  r"table[ -]top podcast|d&d podcast|livestreaming|"
  r"table[ -]top live stream|sound effects for your game|"
  r"ambient music for table[ -]top|dungeon ambiance|"
  r"musical album|table[ -]top audio|recorded actual play)\b",
  r"\b(?:tracks?|digital album|acoustic|"
  r"record\w*|microphones?|audio engineering|audio files?|"
  r"volume control|audio playback|sound bank|spotify|bandcamp|"
  r"sound effects?|piano|guitar|recording studio|"
  r"weekly episodes?|release schedule|\d+ episodes?|"
  r"streams?|live show|live audience|sound layers|"
  r"playlist\w*|MP3\w*|wav files?|cast|youtube|episodes?)\b"),
 ("physical_dice_or_miniature_display_accessory",
  r"\b(?:dice tower|dice box|dice vault|dice storage|dice tray|"
  r"GM screen|dm screen|gamemaster screen|dice rolling mat|"
  r"miniature (?:storage|display|paint stand|carrier)|"
  r"dice bag|dice pouch|polyhedral (?:sets?|dice)|"
  r"bowls? for dice|dice cases?)\b",
  r"\b(?:laser engrav\w*|leather|hand[ -]carv\w*|"
  r"resin cast\w*|rolling platform|roll (?:the|your) dice|"
  r"solid wood|hardwood|metallic|felt|acrylic|lace|brass|"
  r"wooden|plastic|magnets?|hinges?|cherry wood|"
  r"\.stl|3d (?:print|printable|printed)|roll\w* dice|"
  r"vat resin|wood stain|miniatures up to|\d+mm|"
  r"dice compartment|magnetic clos\w*|lasercut|"
  r"set of \d+|set of (?:seven|ten)|wool\w*|"
  r"hand[ -]craft\w*|embroider\w*)\b"),
 ("character_options_or_standalone_rules_reference",
  r"\b(?:new character class(?:es)?|character (?:sheet|playbook) packs?|"
  r"core class (?:options|book)|bestiary of \d+|spell cards?|playbook deck|"
  r"character reference cards?|monsters? stat[ -]?blocks?|magic item (?:book|deck|cards?)|"
  r"villain stat[ -]?blocks?|portable (?:spell|monster) reference|character creator)\b",
  r"\b(?:stat blocks?|abilities|powers?|artwork|class features?|"
  r"spell slots?|spell reference|character build\w*|equipment|"
  r"compatible with|sheets?|decks?|deck of cards|printable|"
  r"illustr\w*|\d+ cards?|\d+ pages?|quick[ -]reference|"
  r"limited edition|spells per level|npc statistics|"
  r"index|character generation|backstor\w*)\b"),
]
rules=[(n,re.compile(a,re.I),re.compile(b,re.I)) for n,a,b in rules]
out=[]
for this in base.archive_rows():
    if this["native_id"] in settled:
        continue
    headline=this["title"]+" "+this.get("blurb","")
    body=this.get("story","")
    rewards=" ".join(this.get("rewards",[]))
    if len(body)<250 or reg.search(headline+" "+body+" "+rewards):
        continue
    for name,purpose,detail in rules:
        a=purpose.search(headline)
        if not a:
            continue
        b=next((x for x in detail.finditer(body+" "+rewards)
                if x.group().casefold() not in a.group().casefold()),None)
        if b:
            r=base.reduce(this)
            r.update(status="excluded",rule_id=name,
                     basis="The original campaign's stated offer is a locally bounded play scenario or a specific accessory, recording or reference document. Its story or pledge text independently describes the part, setting, user action or production detail.",
                     terms=[a.group(),b.group()],audit_original_snippet=(body+" "+rewards)[max(b.start()-60,0):b.end()+65])
            out.append(r)
            break
out.sort(key=lambda r:(r["rule_id"],r["priority_position"]))
(here/"r5-local-only-candidates.json").write_text(json.dumps(out,ensure_ascii=False))
print(len(out),Counter(r["rule_id"] for r in out))
