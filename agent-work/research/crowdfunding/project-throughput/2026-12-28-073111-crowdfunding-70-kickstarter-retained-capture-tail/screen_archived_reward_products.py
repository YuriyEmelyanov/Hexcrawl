"""Find verifiable scope in complete historical Kickstarter reward descriptions."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys
import unicodedata

def normal(s):
    return "".join(c for c in unicodedata.normalize("NFKD",s.casefold())
                   if not unicodedata.combining(c)).replace("’","'")

def compiled(p):
    return re.compile(r"\b(?:" + p + r")\b",re.I)

OBJECTS = {
    "enamel_pin_merchandise":r"(?:hard |soft |lapel )?enamel (?:lapel )?pins?|(?:soft |hard )?enamel badges?|pins? en email|epinglette[s]? emaillee[s]?",
    "sewn_patch_merchandise":r"embroidered patches?|embroidered badges?|iron.on patches?|patches? brodes?",
    "single_purpose_phone_equipment":r"(?:wireless|magnetic|usb.c|solar) (?:phone |battery |travel )?chargers?|charging pads?|phone grips?|charging (?:pads?|stands?|docks?)",
    "closed_desktop_manufacturing_equipment":r"(?:resin |sla |fdm |desktop |portable )?3d printers?|laser engravers?|desktop cnc machines?|cnc routers?",
    "fixed_indoor_home_equipment":r"(?:robot |cordless |portable |handheld )vacuum cleaners?|portable (?:air conditioners?|air purifiers?)|humidifiers?|(?:smart |portable |mini )?coffee makers?|solar pool heaters?",
    "printed_collection_of_visual_art":r"artbooks?|art books?|sketchbooks?|livres? d.art|illustrated art collection|photobooks?|photography books?|livres? de photographie",
    "linear_screen_recording":r"documentar(?:y|ies)|original short film|feature film|independent film|docuseries|film documentaire|court.metrage|pelicula documental",
    "fixed_noninteractive_music_release":r"debut album|studio album|new album|vinyl repress|vinyl pressing|vinyl record|album de musiqu[eé]|disque vinyle|premier album",
}
OBJECTS={k:compiled(v) for k,v in OBJECTS.items()}
PHYSICAL_TERMS=compiled(r"receive|ships?|shipping|ships worldwide|includes?|physical|colour|colors?|couleurs?|choose|finish|your own|pack|quantit[ey]|finish|edition|copies|copy|exemplaires?|batteries|connectors?|stainless steel|metal|plating|packaging|hardware")
SPECIAL={
    "linear_screen_recording":compiled(r"screening|film (?:download|copy|premiere)|dvd|blu.ray|watch|viewing link|digital link|end credits|projection|tournage"),
    "fixed_noninteractive_music_release":compiled(r"vinyl|compact disc|download of (?:the|our|my) album|printed album|cd copy|digital album|le cd|album en cd"),
    "printed_collection_of_visual_art":compiled(r"hardcover|hardback|art book|artbook|bookplate|pages|papel|imprime|edition papier|livre d.art|signed book|photo book"),
}
RISK=compiled(r"hex\w*|point.?crawl|maps?|cartograph\w*|ludoth\w*|rules? supplement|"
              r"tabletop|rpg\w*|role.?play\w*|boardgames?|board game|card game|"
              r"jeu de r[oô]le|juegos? de rol|rulesets?|playmat|tiles?|terrain|"
              r"scenario[s]?|playing pieces|playing cards|campaign sourcebook|"
              r"gamebook|dice|miniatures?|game system|world.?build\w*|game manual|"
              r"playable|playtest|adventure module|relau[n]?ch|relaunching|previous campaign|"
              r"includes? (?:our |a |an )?(?:full |new )?(?:game|adventure)|gift of the game")
EXTRA_MEDIA=compiled(r"game soundtrack|video game|the game soundtrack|original soundtrack of|"
                     r"game on steam|game on switch|open.world|dungeons? and dragons|d[&n]d")
SAMPLE_MAX=140

def witness(row):
    pitch=normal(row["title"]+" "+row.get("blurb",""))
    rewards=[normal(text) for text in row.get("rewards",[]) if len(text)>=15]
    full=" ".join((pitch,normal(row.get("story","")),*rewards))
    if RISK.search(full):
        return None
    answers=[]
    for rule, pat in OBJECTS.items():
        name=pat.search(pitch)
        if not name or (rule in SPECIAL and EXTRA_MEDIA.search(full)):
            continue
        direct=next((x for x in rewards if pat.search(x) and PHYSICAL_TERMS.search(x)),None)
        if not direct and rule in SPECIAL:
            direct=next((x for x in rewards if SPECIAL[rule].search(x) and PHYSICAL_TERMS.search(x)),None)
        if direct:
            answers.append((rule, name.group(), direct))
    if len(answers)!=1:
        return None
    label,obj,proof=answers[0]
    return label,obj,re.sub(r"https?://[^\s]+","[source link omitted]",proof[:350])

def reward_scope_verdict(row):
    result=witness(row)
    if not result:
        return None
    rule,object_name,reward=result
    return {"rule":"first_party_archive_pledge_"+rule,
            "offer_evidence":object_name,"reward_evidence":reward,
            "evidence_terms":[object_name]}

if __name__ == "__main__":
    p=Path(sys.argv[1])
    candidates=defaultdict(list)
    for line in (p/"retrieved-results.ndjson").open():
        if not line.endswith("\n"):
            continue
        r=json.loads(line)
        if r.get("error") or not r.get("native_id") or not r.get("rewards"):
            continue
        evidence=witness(r)
        if evidence:
            candidates[r["native_id"]].append({
                "native_id":r["native_id"],"title":r["title"],"source":r["archive_url"],
                "sha256":r["source_sha256"],"launch_utc":r["launch_utc"],
                "rule":evidence[0],"scope_anchor":evidence[1],"reward_witness":evidence[2],
            })
    ready=[rows[0] for rows in candidates.values() if len({r["rule"] for r in rows})==1]
    (p/"archive-original-lot-candidates.json").write_text(json.dumps(ready,ensure_ascii=False,indent=2)+"\n")
    print(len(ready))
