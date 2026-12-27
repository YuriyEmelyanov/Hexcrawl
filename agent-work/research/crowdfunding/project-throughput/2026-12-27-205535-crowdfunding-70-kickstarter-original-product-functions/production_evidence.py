"""Find creator text affirmatively describing complete material deliverables."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from declared_offers import MIXED, TABLETOP, normalized, rx

FORMS={
    "wearable_or_visual_multipack": (
        r"enamel pins?|charms?|keychains?|vinyl stickers?|die.cut stickers?|"
        r"embroidered patches?|acrylic charms?|art prints?|vinyl decals?|"
        r"acrylic standees?|button badges?|plush toys?|plushies?",
        r"set|pack|collection|bundle|shipp?\w*|print\w*|"
        r"art\w*|design\w*|illustr\w*|collect\w*|"
        r"magnet\w*|colou?r\w*|cloisonn\w*|manufactur\w*|"
        r"designs?|inches|manufacture|custom"
    ),
    "neighbourhood_food_service": (
        r"food trucks?|coffee shop[s]?|caf[eé]\b|bakery|bakeries|"
        r"pizzerias?|ice cream (?:shop|truck)|coffee carts?|"
        r"gelato shops?|community gardens?",
        r"menu\w*|serv\w*|local|homemade|business|roast\w*|"
        r"baking|bake\w*|operat\w*|downtown|city|neighbou?rhood|"
        r"kitchen|permit\w*|location|cook\w*|street\w*"
    ),
    "physical_beneficiary_and_action": (
        r"school (?:building|supplies|uniforms|playgrounds?|librar(?:y|ies))|"
        r"animal shelters?|rescue dogs?|rescue cats?|food banks?|food pantr(?:y|ies)|"
        r"community kitchens?|clean drinking water|church building[s]?|"
        r"accessible playground[s]?|wheelchair ramps?",
        r"install\w*|provid\w*|renovat\w*|repair\w*|"
        r"schoolchildren|students?|famil\w*|donat\w*|shelter\w*|"
        r"construct\w*|roof|accessib\w*|rehab\w*|resc\w*"
    ),
    "practical_electrical_or_mechanical_attachment": (
        r"smartphone mount[s]?|bottle openers?|bike racks?|helmet mounts?|"
        r"cabin(?:et)? lights?|dash cam\w*|wall outlets?|phone stand[s]?|"
        r"solar panels?|speaker stand[s]?|usb hub[s]?|display adapters?|"
        r"toy storage|shoelaces?|desk organizers?|magnetic hooks?|"
        r"light switches?|bike locks?|toothbrush holders?|screwdriver sets?",
        r"mount\w*|bring\w*|adapt\w*|ergonomic|"
        r"carr\w*|powered|charg\w*|clean\w*|portabl\w*|"
        r"hook\w*|fasten\w*|attac\w*|seat|adjust\w*|"
        r"secur\w*|light\w*|device\w*|waterproof|compact|battery"
    ),
    "published_static_reference_or_journal":(
        r"field journal[s]?|literary magazine[s]?|literary journal[s]?|"
        r"collection of essays|cookery books?|reading guide[s]?|"
        r"cooking guide[s]?|art catalogue[s]?|artist monograph[s]?|"
        r"photo calendars?|wall calendars?|photo mural[s]?|"
        r"keepsake journal[s]?|print anthology|photo-zine|music zine",
        r"illustr\w*|published|printing|written|photog\w*|"
        r"read\w*|publish\w*|origina\w*|recipes|photo\w*|"
        r"author\w*|print\w*|quot\w*|calendar|literar\w*|zines?|exhibit\w*"
    ),
    "definite_stage_work":(
        r"stage play[s]?|fringe show[s]?|puppet show[s]?|theatre production[s]?|"
        r"theater production[s]?|solo stage show[s]?|dance recital[s]?|"
        r"dance performance[s]?|live concert[s]?|one.act play[s]?|"
        r"short plays?|stage adaptation[s]?|off.broadway show[s]?|"
        r"burlesque show[s]?|comedy show[s]?",
        r"stag\w*|prepar\w*|theatre|theater|actors?|"
        r"choreograph\w*|public|production|festival\w*|"
        r"tour\w*|perfor\w*|show\w*|concert\w*|stage|venue\w*"
    ),
    "local_tournament_or_athletics":(
        r"cycling race[s]?|charity marathon[s]?|school sports team[s]?|"
        r"baseball tournament[s]?|softball tournament[s]?|soccer team[s]?|"
        r"bicycle race[s]?|youth football teams?|hockey team[s]?|"
        r"boxing gym[s]?|climbing gym[s]?|climbing wall[s]?",
        r"train\w*|sport\w*|season|race\w*|cycl\w*|"
        r"communit\w*|workout\w*|competi\w*|"
        r"coa[ch]\w*|player\w*|athlet\w*|league\w*"
    ),
    "physical_tabletop_print_accessory":(
        r"game mat[s]?|gaming mats?|battlemat[s]?|"
        r"tactical terrain[s]?|terrain piece[s]?|"
        r"printed battle ?maps?|battle ?map tiles?|"
        r"initiative tracker[s]?|dice bag[s]?|dice tray[s]?|"
        r"card sleeves?|dice vault[s]?|deck holder[s]?",
        r"foam|leather|stitch\w*|custom|padded|"
        r"sturdy|hardwood|engraved|neoprene|1.inch|"
        r"felt|durable|model\w*|vinyl|waterproof|"
        r"mount\w*|materials?|sew\w*|carved|fold\w*|printed|"
        r"base plates?|miniature\w*|28mm|dice"
    )
}
RISK=rx(
    r"rpg\w*|ttrpg\w*|dungeons?|donjons?|shadowdark|mausritter|"
    r"d\s*&\s*d|dnd|d20|5e|campaign setting[s]?|scenario[s]?|"
    r"adventure module[s]?|hexcrawl\w*|hex\w*|regional maps?|"
    r"world maps?|maps? of the world|world.?build\w*|"
    r"lorebooks?|sandbox|gamemaster\w*|table.?top|wargam\w*|"
    r"ruleset\w*|rules? supplement\w*|role.?play\w*|"
    r"juegos? de rol|jeu[x]? de r[oô]le|tile[s]? for|"
    r"terrain generat\w*|generat\w* (?:\w+ ){0,2}map|"
    r"map editor|crawl\w*|relaunch\w*|rerun\w*|"
    r"previous campaign|pr[eé]c[eé]dente campagne|back on kickstarter|"
    r"print.and.play|old school essentials|deckbuild\w*|"
    r"unlock\w*.{0,30}(?:adventures?|game|quest)|"
    r"stretch goal[s]?.{0,30}(?:adventures?|game|quest)"
)
ACCESSORY_RISK=rx(
    r"hexcrawl\w*|hex\w*|regional maps?|world maps?|"
    r"map editor|crawl\w*|game procedure[s]?|"
    r"generator\w*|generat\w*|sandbox|"
    r"includes? (?:a |an )?(?:book|campaign|adventure|comic|ruleset|scenario|game)|"
    r"companion (?:booklet|zine|adventure)|"
    r"relaunch\w*|rerun\w*|previous campaign|back on kickstarter"
)
DIRECTION=rx(
    r"we (?:are|will|want|have|plan|make|designed)|"
    r"i (?:am|will|want|have|plan|make|designed)|"
    r"our new|help (?:fund|create|start|launch|produce|make|build|"
    r"publish|print|grow)|designed to|high quality|"
    r"hand.?made|first edition|pre.order\w*|"
    r"creating|introduc\w*|a new (?:brand|series|collection)"
)
RULES={name:tuple(map(rx,value)) for name,value in FORMS.items()}

def scan(paths,destination):
    passed={}; hold={}; seen_risk={}; stats=Counter()
    for path in paths:
        for index,row in enumerate(map(json.loads,path.open()),1):
            native=row["native_id"]
            stats["source_cards"]+=1
            title=normalized(row["title"])
            pitch=normalized(row["pitch"])
            variants=[normalized(row.get("profile_blurb")),*map(normalized,row.get("alternate_offer_texts") or [])]
            combined=" ".join([title,pitch,*variants])
            content_test=MIXED.search(combined) or RISK.search(combined)
            accessory_test=ACCESSORY_RISK.search(combined)
            if content_test:
                seen_risk.setdefault((native,"general"),content_test.group())
            if accessory_test:
                seen_risk.setdefault((native,"tactical"),accessory_test.group())
            for name,(noun,detail) in RULES.items():
                has_title=noun.search(title)
                has_pitch=noun.search(pitch)
                if not (has_title or has_pitch):
                    continue
                fact=detail.search(pitch if not has_pitch else pitch[:has_pitch.start()]+" "+pitch[has_pitch.end():])
                independent=(has_title or DIRECTION.search(pitch))
                if not fact or not independent:
                    continue
                is_accessory=name=="physical_tabletop_print_accessory"
                is_risk=accessory_test if is_accessory else (content_test or TABLETOP.search(row.get("category") or "") or TABLETOP.search(row.get("subcategory") or ""))
                data=dict(row,rule="production_named_"+name,exact_offer=(has_pitch or has_title).group(),
                          independent_use=fact.group(),selection_input=str(path),selection_input_row=index)
                if is_risk:
                    dimension="tactical" if is_accessory else "general"
                    seen_risk.setdefault((native,dimension),is_risk.group())
                    hold.setdefault(native,dict(data,status="hold_possible_mixed_or_target_scope",risk=is_risk.group()))
                else:
                    passed.setdefault(native,dict(data,status="excluded_explicit_non_target_offer"))
                break
    for native,row in tuple(passed.items()):
        dimension="tactical" if row["rule"].endswith("physical_tabletop_print_accessory") else "general"
        extra_risk=seen_risk.get((native,dimension))
        if native in hold or extra_risk:
            passed.pop(native)
            hold.setdefault(native,dict(row,status="hold_possible_mixed_or_target_scope",risk=extra_risk))
    for p,rows in [("material-raw.ndjson",passed),("kickstarter-material-raw-holds.ndjson",hold)]:
        with (destination/p).open("w") as out:
            for n in sorted(rows):
                print(json.dumps(rows[n],ensure_ascii=False),file=out)
    stats.update(row["rule"] for row in passed.values())
    stats["scope_holds"]=len(hold)
    stats["raw_accepts"]=len(passed)
    (destination/"production-audit.json").write_text(json.dumps(dict(stats),indent=2)+"\n")
    print(json.dumps(dict(stats),indent=2))

if __name__=="__main__":
    d,*p=map(Path,sys.argv[1:])
    scan(p,d)
