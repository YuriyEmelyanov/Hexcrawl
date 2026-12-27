"""Credit identifiable standalone offers using distinctive platform text and operation evidence."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

source,out,qa,*previous=map(Path,sys.argv[1:])
closed={row["native_id"] for p in previous for row in map(json.loads,p.open())}

def expr(words):
    return re.compile(r"\b(?:"+words+r")\b",re.I)

rpg_risk=expr(
    r"rpg\w*|ttrpg\w*|rollensp\w*|role.?play\w*|"
    r"table.?top|jdr|dnd|d&d|5e|d20|donjons?|dungeons?|"
    r"mausritter|shadowdark|pathfinder|osr|game masters?|"
    r"hex\w*|terrain|overland|wilderness|maps?|kartograph\w*|"
    r"cartograph\w*|regional explor\w*|"
    r"world[ -]?build\w*|sandbox|"
    r"campaign guide|campaign setting|"
    r"adventure module|rule[ -]?book|setting[ -]book|"
    r"interactive story|escape room in a box|escape the dungeon|"
    r"character sheets?|playable scenarios?|solo adventure|"
    r"go on an adventure of your own|"
    r"choose your own|dice|miniatures?|"
    r"expand your adventures|includes? game rules|part of an rpg|"
    r"game play rules|zine quest|gamebooks?|bestiary|"
    r"lorebook|decide what happens next|"
    r"setting tiles|choose the protagonist's actions|"
    r"our previous campaign|relaunch|reboot|independent game|"
    r"mixed rewards?|sample games?|mini games? in the book"
)
rules = {
    "specific illustrated or numbered print volume": (
        r"comics|comics? book|fiction|publishing|manga|"
        r"anthologies|children.s books|art books|illustration|"
        r"nonfiction|graphic novels",
        r"\b(?:issue\s*[#\s-]*\d{1,3}|(?:chapter|volume|vol\.|book|tome)\s*"
        r"(?:\d{1,2}|ii|iii|one|two|three|four)|"
        r"collection of (?:stories|poems|illustrations)|first issue|"
        r"anthology of|complete (?:comic|saga)|"
        r"artbook|literary edition|printed edition|"
        r"screenplay|coloring book)\b",
        r"\b(?:story|tale|author|writer|line art|"
        r"print\w*|illustr\w+|series|full.color|panel\w*|"
        r"letterpress|editions?|second volume|deluxe|"
        r"reprinting|duology|trilogy|pages?|pulp|"
        r"paperback|hardback|hardcover|paper stock|novels?|"
        r"fic(?:tion)?|artworks?|graphic novels?|poems?|"
        r"poetry|artists?|pages;?|paperback|issue\s*#?[1-9])\b",
    ),
    "fixed play or screen production with concrete operation": (
        r"documentary|film|shorts|narrative|"
        r"live arts|performance|theater|animation|movie|"
        r"webseries|drama",
        r"\b(?:animated|comic\s+drama|film|short film|"
        r"animation|docu\w* film|"
        r"plot of the film|cinema|premiere|"
        r"series of interviews|narrative\s*feature|motion\s*picture|plays?)\b",
        r"\b(?:cine\w*|production|producer|direct\w+|"
        r"story depicts|written by|cinematograph\w*|footage|public screening|"
        r"film editing|picture edit|voice\s+acting|shot on|"
        r"actors?|experimental film|film festival|movie theater|"
        r"screenplay|storyboard|casting|thriller|"
        r"film crew|crowdfunded film|post.production|finishing the film|"
        r"filming this|film in|short film)\b",
    ),
    "physical lifestyle or practical-use product": (
        r"design|fashion|gadgets|hardware|technology|apparel|"
        r"accessories|craft",
        r"\b(?:portable|backpacks?|wristbands?|"
        r"steel|silicone|ergonomic|electronic|wireless|"
        r"mechanical|foldable|folding|machined|"
        r"wooden|portable|modular|appliance|"
        r"washable|carrying case|protection|heating|"
        r"acrylic|alumin(?:um|ium)|safety gear|"
        r"mountable|battery|solar|rechargeable|"
        r"timepiece|compact|watch case|leather|"
        r"contactless|waterproof|compact|standard size)\b",
        r"\b(?:shoe\w*|boots?|sandals?|jacket|"
        r"haberdasher\w*|by bike|handle bars|handlebars|"
        r"carry your (?:phone|laptop|tools)|"
        r"charge your (?:phone|laptop|device)|cable management|"
        r"cover (?:your|the) (?:phone|laptop)|ear defenders|"
        r"trimmer|shav\w*|headphones?|"
        r"cookware|kitchen|cover your table|"
        r"hiking|grill|drinking water|"
        r"brew coffee|espresso|brewing|"
        r"furniture|desk chair|desk lamp|floor lamp|lamp shade|"
        r"blind control|connected lights?|"
        r"scrub fabrics?|laundry|iron fabric|"
        r"pet (?:feeding|carrier|harness|collar|toy|care)|"
        r"wrapping paper|cutting tool|measurement|"
        r"wooden furniture|stool|pots?|watering|"
        r"garden beds?|plant pots?|grooming|skin care|"
        r"keeps your hands|bike seat|carry (?:it|your gear)|"
        r"garden irrigation|voice recording|music recording)\b",
    ),
    "educational, civic, or animal welfare facility": (
        r"food|community|publishing|journalism|"
        r"technology|crafts|small business|"
        r"photography|film|music|art|fashion|"
        r"[ée]ducation|charit|civic",
        r"\b(?:community kitchen|free meals?|"
        r"local schools?|book donations?|animal rescue|"
        r"animal shelters?|farm sanctuary|animal sanctuary|"
        r"community library|public library|community garden|"
        r"public garden|food banks?|free pantry|"
        r"indoor skatepark|school playground|training programs?|"
        r"community centre|community center|shelter construction|"
        r"bike repair co.op|after.school program|"
        r"learning centre|learning center)\b",
        r"\b(?:open\w*|rebuild\w*|maintain\w*|school supplies|"
        r"children and families|youth volunteers|"
        r"care for|repair\w*|rent\w+|"
        r"refurbish\w*|renovat\w*|"
        r"acquir\w+|construction|purchase|"
        r"provide\w*|equipment|food insecurity|public access|"
        r"deliver\w*|platform for outreach|after school|"
        r"serve\w*|pay for|veterinary|treat rescues|"
        r"house cats|house dogs|vet bills)\b",
    ),
    "concrete consumer or business software operation": (
        r"software|apps|web|technology|design|gadgets",
        r"\b(?:smartphone|iphone|android|ios|"
        r"mobile application|application software|software|"
        r"website|app|web application|web site|online portal|"
        r"web service|mobile platform|online platform)\b",
        r"\b(?:message your customers|"
        r"online appointments?|scheduling meetings|"
        r"choose a meeting date|help track expenses|track spending|"
        r"opportunities to invest|budget planner|"
        r"personal finances?|configure personal diet|"
        r"track your diet|health tracking|"
        r"scan receipts|expense accounting|"
        r"upload photos?|edit images?|add photo filters?|"
        r"monitor camera|phone camera settings|"
        r"file transfer|share files|"
        r"emergency alert|change medication schedule|"
        r"booking service|travel booking|"
        r"bicycl\w* sharing|online marketplace|"
        r"connect freelancers|"
        r"chat with friends|messages? to friends|"
        r"reduce distracted driving|carpool|"
        r"learn to program|video interviews?|"
        r"real estate listing|restaurant reservations?|"
        r"order takeout|save money on groceries|"
        r"shopping assistant|workout log|plan workouts|"
        r"sleep tracking|calendar reminders?|finance management)\b",
    ),
    "specific material or production offer in another original language": (
        r".",
        r"\b(?:court[ -]?métrage|long[ -]?métrage|film documentaire|"
        r"bande dessinée|roman de science.fiction|recueil de nouvelles|"
        r"livre de cuisine|libro ilustrado|libro de cocina|"
        r"cortometraje|primer largometraje|producción documental|"
        r"novela gráfica|libro infantil|libro impreso|"
        r"dokumentarfilm|kurzfilm|spielfilm|kinderbuch|"
        r"gedichtband|fotobuch|reportagefilm|"
        r"lungometraggio|cortometraggio|film documentario|"
        r"libro illustrato|guida di viaggio|fumetto|"
        r"álbum musical|livro impresso|curta.metragem|"
        r"prodotti artigianali|bolsas recicladas|"
        r"cafetería|boutique de vêtements|"
        r"casa editrice|librairie|livre illustré|"
        r"book fotografico|una rivista|un romanzo|"
        r"página impresa|obra literaria|toma de fotografías)\b",
        r"\b(?:édition|imprim\w+|tournage|publication|précommandes?|"
        r"dessins?|écriture|mise en page|photograph\w*|"
        r"autores?|escritor\w*|edición|publica\w*|impre\w+|"
        r"filma\w+|rodaje|produção|lançamento|"
        r"ilustra\w+|filmagem|livros?|"
        r"zeichn\w+|filmaufnahmen|dreh\w*|"
        r"warum brauchen wir|druck\w+|tonstudio|"
        r"illustr\w+|filmat\w*|sceneggiatura|stampa|"
        r"produrre|fumett\w+|disegn\w+|regia|"
        r"publica\w+|artesanal|fabricación|"
        r"grabación|folheto|papel|décor\w*|metrag\w+|"
        r"capsule documentaire|photos?|livraison)\b",
    ),
}

compiled={name:tuple(re.compile(x,re.I) for x in spec) for name,spec in rules.items()}
fine_risk=expr(r"games?|gaming|gamif\w+|playable|players?|fictional adventure|strategic war\w+|interactive game|combine rewards|bundle of games|bolsa de juego|jeu de société")
print_risk=expr(r"visual novel|graphic adventure game|board game|camera review|different project|game mechanics|escape room|our games|storytelling game|a playable book")

def clean(text):
    return " ".join(unicodedata.normalize("NFC",text or "").split())

def decision(title,pitch,tags,all_offers):
    if rpg_risk.search(all_offers) or print_risk.search(all_offers):
        return None
    for kind,(category,product,proof) in compiled.items():
        if not category.search(tags):
            continue
        if not (picked:=product.search(title) or product.search(pitch)):
            continue
        other=pitch[:picked.start()]+" "+pitch[picked.end():] if picked.string is pitch else pitch
        if fact:=proof.search(other):
            if kind in ("concrete consumer or business software operation","physical lifestyle or practical-use product") and fine_risk.search(all_offers):
                continue
            return kind,picked.group(),fact.group()
    return None

groups=defaultdict(list)
with out.open("w") as stream:
    for row in map(json.loads,source.open()):
        if row["native_id"] in closed or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        title=clean(row["title"])
        pitch=clean(row["pitch"])
        if len(pitch.split())<6:
            continue
        category=(row.get("category") or "")+" "+(row.get("subcategory") or "")
        other=[clean(x) for x in row.get("alternate_offer_texts",[])]
        if outcome:=decision(title,pitch,category," ".join((title,pitch,*other))):
            rule,object_,fact=outcome
            row.update(status="excluded_explicit_non_target_offer",rule=rule,
                       offered_object=object_,source_fact=fact)
            row.pop("alternate_offer_texts")
            print(json.dumps(row,ensure_ascii=False),file=stream)
            groups[rule].append([row["native_id"],title,pitch,object_,fact,category])
rng=random.Random(3017)
qa.write_text(json.dumps({key:{"count":len(value),"sample":rng.sample(value,min(32,len(value)))}
                           for key,value in groups.items()},ensure_ascii=False,indent=2)+"\n")
