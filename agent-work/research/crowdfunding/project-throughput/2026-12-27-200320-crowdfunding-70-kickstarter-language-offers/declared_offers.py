"""Find positively specified non-target offers in archived native Kickstarter project text."""
import argparse
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import random
import re
import unicodedata

def rx(part):
    return re.compile(r"\b(?:"+part+r")\b", re.I)

def normalized(t):
    return " ".join(unicodedata.normalize("NFKC",unescape(t or "")).replace("’","'").split())

MIXED=rx(
    r"rpg\w*|ttrpg\w*|rôliste\w*|role.?play\w*|role playing|rollenspiel|"
    r"jeu[x]? de r[oô]le|juegos? de rol|giochi? di ruolo|jogo de rpg|"
    r"d\s*&\s*d|dnd|d20|5th edition|5e|shadowdark|old.school essentials|"
    r"mausritter|warhammer|pathfinder|m[oö]rk borg|dungeons?|donjons?|mazes?|"
    r"board.?games?|warga\w*|table.?top|juego de mesa|jeux? de plateau|"
    r"dice|die rolls?|playing cards?|tarot|card decks?|deckbuilding|"
    r"ruleset\w*|rulebooks?|spielregeln|livres? de r[eè]gles|"
    r"playable|jugable|gamebooks?|livres?.jeux?|interactive (?:novels?|stories|fiction|adventures?)|"
    r"choose your own|scenario packs?|campaign settings?|"
    r"map[s]?|mapping|cartograph\w*|carte (?:du monde|r[eé]gionale)|terrain tiles?|"
    r"hex\w*|sandbox|world.?build\w*|print.and.play|miniatures?|figurines?|"
    r"game (?:system|guide|manual|setting|adaptation)|game masters?|gameplay|"
    r"an expansion for|supplement for|lorebook|compatible with (?:any|most) games|"
    r"compl[eé]ments? de jeu|plus (?:a |an )?game|stretch goals?.{0,30}(?:game|RPG)|"
    r"multi.media bundle|"
    r"relaunch\w*|relanzamiento|rerun|back on kickstarter|came back to kickstarter|"
    r"previous campaign|pr[eé]c[eé]dente campagne|cancelled and relaunched|failed last time"
)

# Each rule names the specific work or object. The second anchor establishes the
# intended function, production step, or creator's commitment. Generic categories
# are deliberately not used to invent an offer.
FORMS = {
    "fixed_motion_picture": (
        r"short (?:documentary|fiction|animated|narrative|comedy|horror|student) film|"
        r"(?:independent|debut|animated|documentary|short|student) film|"
        r"feature.length (?:movie|film|documentary)|"
        r"documentary (?:feature|film|mini.series)|"
        r"court.m[eé]trage|long.m[eé]trage|film documentaire|"
        r"pel[ií]cula (?:documental|de ficci[oó]n)|cortometraje|"
        r"curta.metragem|longa.metragem|kurzfilm|dokumentarfilm|cortometraggio|lungometraggio",
        r"film\w* (?:on (?:a|location)|about|in|our|my|a)|"
        r"shooting|cinematograph\w*|screenplay|post.production|"
        r"(?:director|producer|directed)\b|(?:cast|camera) and crew|production crew|"
        r"sc[eé]nario|acteurs?|tourn\w+|r[eé]alis\w*|"
        r"rodaje|grabaci[oó]n|producir|producci[oó]n|filmaci[oó]n|"
        r"cineasta|regie|filmproduktion|riprese|girare|produzione|"
        r"about (?:the|an?|how|two|three|one|life|living|love|young|real)|"
        r"explor(?:es|ing) (?:the|an?|how)|(?:story|lives) of",
    ),
    "fixed_recording": (
        r"(?:debut|first|second|new|upcoming|original|full.length|"
        r"instrumental|acoustic|folk|classical|solo|gospel|jazz|piano|"
        r"country|rock|hip.hop|metal|reggae|blues) (?:studio )?(?:album|ep)|"
        r"(?:[3-9]|1\d)[ -](?:track|song) (?:album|ep)|"
        r"vinyl (?:lp|record|pressing)|(?:premier|nouveau) (?:album|ep)|"
        r"album de (?:jazz|chansons|musiques?)|"
        r"(?:primer|nuevo) (?:[aá]lbum|disco)|(?:primo|nuovo) album|"
        r"erstes (?:album|studioalbum)|musikalbum",
        r"studio (?:recording|time|sessions?)|mix(?:ing|ed)|master(?:ing|ed)|"
        r"record(?:ing|ed|s)?|press(?:ed|ing)|vinyl|"
        r"music\w*|songs?|tracks?|instrumental|guitar\w*|"
        r"producing|touring|album release|chansons?|enregistr\w+|"
        r"mixage|pressage|disque|m[uú]sica|grab(?:ar|aci[oó]n)|"
        r"canciones?|mezcla|registrazione|musica|aufnahmen|musik",
    ),
    "authored_fixed_reading": (
        r"(?:my |our )?(?:debut|first|second|new|original) (?:fantasy |historical |"
        r"mystery |romance |scifi |crime |horror |illustrated )?novel|"
        r"(?:historical|fantasy|crime|romance|mystery|literary|illustrated|coming.of.age) novel|"
        r"children.s (?:picture |illustrated |activity )?books?|"
        r"(?:ill[uU]strated|hardcover|children.s) picture books?|"
        r"poetry (?:book|collection|anthology|chapbook)|collection of (?:poems|essays|short stories)|"
        r"photographic book|photo ?book|(?:first|family|vegan|plant.based) cookbooks?|"
        r"(?:premier|nouveau) roman|recueil (?:de po[eé]sie|de po[eè]mes|de nouvelles)|"
        r"livre[s]? (?:pour enfants|de cuisine|de recettes|de po[eé]sie|de photographie[s]?)|"
        r"libro (?:infantil|ilustrado|de poes[ií]a|de recetas)|novela (?:de fantas[ií]a|hist[oó]rica|rom[aá]ntica)|"
        r"libro (?:per bambini|illustrato)|raccolta di poesie|bilderbuch|kinderbuch|kochbuch",
        r"author\w*|writ\w*|illustrat\w*|print\w*|publish\w*|paperback|"
        r"hardcover|drawings?|inked|full.colou?r|recipes?|reading|readers?|"
        r"(?:\d{2,4}|story) pages?|poems?|personal essays|"
        r"reader\w*|authors?|suivi du tome|imprim\w*|dessin\w*|biblioth[eè]q\w*|"
        r"lecteurs?|r[eé]cit|aquar[eé]ll\w*|[eé]dition|publier|auteurs?|"
        r"impres\w*|edit\w*|cap[ií]tulos?|escritor\w*|publica\w*|lectores|"
        r"lettor\w*|stampa\w*|illustrat\w*|bilder|druck\w*|seiten",
    ),
    "printed_comic_issue": (
        r"(?:graphic novel|comic books?|comic anthology|comic issue|graphic memoir|"
        r"bande[s]? dessin[eé]e[s]?|album[s]? bd|manga(?: edition)?|"
        r"novela gr[aá]fica|c[oó]mic(?: impreso)?|fumett[oi]|graphic novel)",
        r"issue\s*(?:no\.?\s*|#\s*)?\d|vol(?:ume)?\.?\s*\d|"
        r"(?:printing|printed|paperback|hardcover|print edition)|"
        r"inked|inks?|lettering|panel(?:s|led)|"
        r"illustrat\w*|(?:colou?rist|pencill?er)|\d{2,3} pages|"
        r"planche[s]?|dessin\w*|illustr\w*|tome|maquett\w*|impression|"
        r"vi[ñn]etas?|impres\w*|edici[oó]n|tavole|disegn\w*|druck\w*",
    ),
    "actual_fitness_or_sport_hardware": (
        r"(?:bicycle|bike) (?:mirror|carrier|rack|trailer|pump|handlebar|handlebar mount|"
        r"brakes?|mudguards?|fenders?|saddles?|repair stand|water bottle cages?)|"
        r"stand.up paddleboards?|paddleboards?|surfboards?|wetsuits?|"
        r"weightlifting (?:belts?|gloves?|shoes?)|"
        r"(?:training|climbing|skiing) (?:harnesses|harness|ropes?|poles?)|"
        r"tennis (?:racquet|racket|ball machine)|"
        r"foldable kayaks?|inflatable kayaks?|freediving fins?",
        r"(?:cycling|riders?|bicycles?|handlebars?|pedal\w*|"
        r"wheels?|mount\w*|shaped|water sports|paddl\w*|surf\w*|"
        r"waterproof|lightweight|carbon fib\w*|fiberglass|plywood|"
        r"buoyancy|climbers?|retention|grip|workouts?|racket\w*|kayak\w*)",
    ),
    "personal_apparel_specific_use": (
        r"(?:tactical|work|hiking|running|minimalist|orthopedic) footwear|"
        r"(?:dance|waterproof|everyday|work|school|vegan|"
        r"handmade|handcrafted|wedding) (?:shoes|boots|sandals|sneakers)|"
        r"(?:rain|winter|men.s|women.s|kids.) (?:coats?|jackets?|hoodies?|mittens)|"
        r"hand.knit(?:ted)? (?:sweaters?|gloves?|scarves|socks?|hats?)|"
        r"(?:organic cotton|merino wool|plant.dyed) (?:t.shirts?|socks?|hoodies?|underwear)|"
        r"(?:nursing|maternity|sports) (?:bras?|wear)|"
        r"kimonos?|karate.gi|workwear|compression leggings",
        r"garment\w*|fabric\w*|handcrafted|sewn|knit\w*|stitch\w*|lining|"
        r"wool|cotton|leather|bamboo|denim|sile?icone|warm|dry|ergonomic|"
        r"breathable|waterproof|stretchy|comfortable|sizes?|feet|"
        r"insulat\w*|workout|fashion|tailor\w*|fit\w*|"
        r"chemises?|chaussettes?|mati[eè]res?|chaussures?|"
        r"confort|respirant\w*|zapatos|calzad\w*|algod[oó]n|schuh\w*",
    ),
    "ordinary_utility_fixture": (
        r"(?:adjustable|foldable|folding|standing|convertible) desks?|"
        r"(?:foldable|folding|stackable|ergonomic) (?:chairs?|stools?|tables?)|"
        r"(?:suspension|wall.mounted|magnetic) (?:shelves|hooks?|rack[s]?)|"
        r"(?:outdoor|solar|garden) (?:lanterns?|lamps?|lights?)|"
        r"(?:air|water) (?:purifiers?|filter systems?)|"
        r"(?:shower|bathroom|kitchen) (?:faucets?|taps?|organizers?|fixtures?)|"
        r"(?:smartphone|camera|car phone|microphone|tablet|iphone) (?:mounts?|holders?|"
        r"tripods?|stabilizers?|chargers?|clamps?)|wall chargers?|charging cables?",
        r"adjust\w*|fold\w*|portable|camp\w*|shelf|stainless|air flow|"
        r"allergen\w*|replaceable filter|t\u00eate|lumens?|bulbs?|"
        r"bright\w*|charg\w*|power\w*|electric\w*|kevlar|"
        r"phone|smartphone|durab\w*|hinge\w*|countertop|"
        r"household|furniture|sits?|ergonomic|clamp\w*|grip\w*|portability|"
        r"filtr\w*|eau potable|filtre\w*|lavabo",
    ),
    "fixed_audio_show": (
        r"(?:interview|investigative|science|music|history|documentary|education) podcasts?|"
        r"(?:podcast|radio series) (?:about|on|covering)|"
        r"oral.history (?:podcast|recordings?|series)|"
        r"(?:first|new|true crime|weekly|comedy) podcasts?",
        r"episodes?|listeners?|interview\w*|production|broadcast\w*|record\w*|"
        r"reports?|spoken|discussion\w*|audio|"
        r"conversation\w*|hosted|journalis\w*|"
        r"(?:community|local) radio|hit the air\w*",
    ),
    "traditional_physical_food_or_beverage": (
        r"(?:artisan|craft|small.batch|original|family.recipe) (?:beer|ciders?|coffee|"
        r"chocolates?|honey|hot sauces?|granolas?|olive oil|pickles|jam|jerky)|"
        r"(?:whole.bean|single.origin|freshly roasted) coffee|"
        r"(?:vegan|gluten.free|sourdough) (?:breads?|baking|bakeries|bakery|"
        r"cookies|snacks?|crackers?|cakes?|doughnuts?)|"
        r"(?:human.grade|handmade|organic) dog treats?|"
        r"(?:fermented|probiotic) (?:tea|kombucha|foods?|beverages?)",
        r"flavou?r\w*|bottl\w*|roast\w*|brew\w*|package\w*|local ingredients?|"
        r"no artificial|no added|eating|tast\w*|malt\w*|bean[s]?|"
        r"drink\w*|ferment\w*|recipe[s]?|vinegar|spic\w*|"
        r"gluten|organic|natural|commercial kitchen|handcraft\w*|"
        r"small batch|delicious|bak\w*",
    ),
    "named_human_event_or_location_work": (
        r"(?:school|classroom|hospital|clinic|community centre|community center|shelter) "
        r"(?:renovation|repair[s]?|heated|roof|extension|equipment)|"
        r"(?:storm|flood|fire|hurricane) damage (?:repairs?|restoration)|"
        r"(?:classical|orchestral|choir|choral) concerts?|piano recitals?|"
        r"(?:local|traditional|independent) (?:dance|music|folk) festival|"
        r"(?:bike|bicycle|cycling) race|marathon for charity",
        r"hire\w*|contractor\w*|school\w*|classrooms?|shelter\w*|"
        r"renovat\w*|rebuild\w*|residen\w*|provide\w*|"
        r"venue|performer\w*|stage|recital\w*|music\w*|choir\w*|"
        r"rehears\w*|instruments?|organizer\w*|riders?|rac\w*|cycling",
    ),
}

RULES={label:(rx(item),rx(proof)) for label,(item,proof) in FORMS.items()}
DIRECT=rx(r"(?:my|our|this|an?|new|first|premier|notre|mon|un|une|nuestro|"
          r"wir|mein|una|uno)|(?:help|support|back|fund|launch|produce|creat\w*|mak\w*|"
          r"want|need|production|manufactur\w*|publish\w*|produc\w*|pr[eé]command\w*)")
# Genres in a fictional title are not disqualifiers by themselves. Game signals
# anywhere in the creator variants or tabletop categories remain visible as holds.
TABLETOP=rx(r"tabletop games|board games|role.playing|playing cards|live games")

def presentation(r):
    title,pitch=normalized(r.get("title")),normalized(r.get("pitch"))
    other=[normalized(r.get("profile_blurb")),*(normalized(t) for t in (r.get("alternate_offer_texts") or []) if isinstance(t,str))]
    scope=" ".join([title,pitch,*other])
    category=" ".join([r.get("category") or "",r.get("subcategory") or ""])
    return title,pitch,TABLETOP.search(category) or MIXED.search(scope)

def classify(r, title, pitch, risk):
    if not title or not pitch or not r.get("canonical_url") or not r.get("launch_utc"):
        return
    verdicts=[]
    for rule,(form,details) in RULES.items():
        artifact=form.search(pitch)
        if artifact:
            clipped=pitch[:artifact.start()]+" "+pitch[artifact.end():]
            feature=details.search(clipped)
            if feature and (DIRECT.search(pitch) or form.search(title)):
                verdicts.append((rule,artifact.group(),feature.group()))
            continue
        artifact=form.search(title)
        feature=details.search(pitch)
        if artifact and feature and DIRECT.search(pitch):
            verdicts.append((rule,artifact.group(),feature.group()))
    if len(verdicts)!=1:
        return
    name,artifact,witness=verdicts[0]
    return dict(r,rule="declared_"+name,artifact=artifact,production_or_use=witness,
                status="hold_possible_mixed_or_target_scope" if risk else "excluded_explicit_non_target_offer",
                hold_signal=risk.group() if risk else None)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out",type=Path)
    parser.add_argument("inputs",nargs="+",type=Path)
    args=parser.parse_args()
    groups=defaultdict(list)
    counts=Counter()
    rng=random.Random(606811)
    verdicts={}
    holds={}
    risky_ids={}
    with (args.out/"declared-offers-raw.ndjson").open("w") as out, (args.out/"declared-offer-holds.ndjson").open("w") as hold:
        for path in args.inputs:
            for n,row in enumerate(map(json.loads,path.open()),1):
                counts[path.name]+=1
                title,pitch,risk=presentation(row)
                key=row["native_id"]
                if risk:
                    risky_ids.setdefault(key,{"witness":risk.group(),"input_frame":path.name,"input_frame_row":n})
                found=classify(row,title,pitch,risk)
                if not found:
                    continue
                key=row["native_id"]
                found["input_frame"]=path.name
                found["input_frame_row"]=n
                if found["hold_signal"]:
                    holds.setdefault(key,found)
                elif key not in verdicts:
                    verdicts[key]=found
        for key in verdicts.keys() & risky_ids.keys():
            row=verdicts.pop(key)
            witness=risky_ids[key]
            if key not in holds:
                holds[key]=dict(row,status="hold_possible_mixed_or_target_scope",
                                hold_signal=witness["witness"],alternate_risk_locator=witness)
        for key in sorted(holds):
            print(json.dumps(holds[key],ensure_ascii=False),file=hold)
        for key in sorted(verdicts):
            row=verdicts[key]
            groups[row["rule"]].append(row)
            print(json.dumps(row,ensure_ascii=False),file=out)
    audit={"input_counts":counts,"classified":len(verdicts),"holds":len(holds),
           "groups":{k:{"count":len(v),"sample":rng.sample(v,min(35,len(v)))} for k,v in sorted(groups.items())}}
    (args.out/"declared-offer-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v["count"] for k,v in audit["groups"].items()},indent=2))

if __name__=="__main__":
    main()
