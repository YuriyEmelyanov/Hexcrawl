"""Recognize original, bounded real or authored media outputs from short campaign copy."""
from pathlib import Path
import json
import re
import sys

import direct_offer_clauses as scan
from scope_products import clean, words

RPG = words(
    r"rpgs?|ttrpgs?|role[ -]?play\w*|table[ -]?top|d&d|dnd|pathfinder|osr|"
    r"game[ -]?book|adventure module|knave|mork borg|troika|mothership|"
    r"hex\w*|dungeons?|wargam\w*|terrain tiles?|miniatures?|dice|game master|"
    r"map pack|world map|terrain|bestiary|game rules|choose your own|"
    r"game mechanics|board games?|card games?|interactive (?:book|story|show)|"
    r"jeu[x]? de r[oô]le|juego de rol|rollenspiel|r[eè]gles du jeu|librojuego|"
    r"venture forth|relaunch\w*|retry|previous campaign|former campaign|2nd edition"
)
CLAIM = words(
    r"our|this|my|a[n]?|the|new|are|get|introduc\w*|help\w*|support\w*|fund\w*|"
    r"discover\w*|order|designed|bring\w*|rais\w*|work\w*|creat\w*"
)
SPECS = [
    ("app_with_social_exchange", r"(?:social (?:media |networking )?(?:platform|network|app)|online community|"
     r"website|app|web application)", r"(?:connect\w*|match\w*|meet\w*|share\w*|"
     r"compare\w*|book\w*|reserv\w*|schedule\w*) .{2,55}(?:people|parents|neighbors|"
     r"customers|doctors|artists|musicians|cooks|suppliers|volunteers|job seekers|"
     r"local businesses|enthusiasts|trainers|investors|students|teachers|sports teams)",
     r"technology|design|journalism|community"),
    ("sheet_goods_for_specific_use", r"(?:stickers?|sticker books?|sticker sheets?|charms?|"
     r"bookmarks?|laptop decals?|sculptures?|prints?|canvas bags?|tote bags?)",
     r"illustrat\w*|vinyl|decorat\w*|acrylic|\d+ pages|washable|"
     r"handpaint\w*|paperback|paper|silkscreen|silicone|reusable|magnetic|"
     r"featuring (?:the|my|our)|collect\w*|sheet[s]?|cloth|cotton|emboss\w*",
     r"art|comics|crafts|design|fashion|publishing"),
    ("physical_craft_by_medium", r"(?:cutting boards?|pet leashes?|dog leashes?|"
     r"trays?|model kit|scal\w* models?|puzzle box|"
     r"picture frames?|wallets?|sunglasses|watch straps?|wristwatches?|"
     r"bottle openers?|fountain pens?|sketchbooks?|leather bags?)",
     r"wood\w*|hardwood|leather|stitch\w*|laser cut|crafted|machined|"
     r"scratch.resistant|steel|precision|magnet\w*|hand made|handmade|"
     r"interchange\w*|daily carry|stainless|designed to|scales?|dogs?\b",
     r"technology|art|crafts|design|fashion"),
    ("ordinary_gear_and_spec", r"(?:helmet[s]?|headphones|earbuds?|digital cameras?|"
     r"sports bras?|water bottles?|fishing rods?|keyring|microphones?|"
     r"guitar pedals?|guitars?|camera lens|bike pedals?|"
     r"extension cords?|tripods?|speedometers?|cameras?)",
     r"noise.cancel\w*|megapixel[s]?|lightweight|waterproof|"
     r"reinforced|stainless|wireless|adjustable|carbon fiber| "
     r"alloy|alumin\w*|USB|\d+ ?(?:cm|mm|Hz|hours)|fabric|battery|"
     r"breathable|Bluetooth|fits? (?:your|most)|optical|cotton|sturdy",
     r"technology|art|crafts|design|fashion|music|photography"),
    ("actual_building_and_use", r"(?:school|studio space|vacation rental|workshop space|"
     r"emergency shelter|public library|community garden|community kitchen|"
     r"art gallery|recording studios?|rehearsal space|rental apartments?|"
     r"food truck|solar farm|community caf[eé]|animal shelters?)",
     r"(?:renovat\w*|restor\w*|build\w*|repair\w*|replac\w*|"
     r" refurbish\w*|open\w*|turn\w*|convert\w*|install\w*|outfit\w*)",
     r"food|design|architecture|technology|photography|film|art|crafts|theater|music"),
    ("printed_book_for_named_readers", r"(?:childrens? book|children's book|picture books?|"
     r"coloring books?|book of poems|book of essays|children's story|"
     r"cookbooks?|gardening guide|wildlife guide|biography|fotolibro|roman illustr[eé])",
     r"hand.drawn|paints?|paperback|\d+ pages|for (?:kids|toddlers|families|parents|"
     r"children|readers)|by (?:new|a team)|written\b|illustrat\w*|recip\w*|"
     r"stori\w*|chapters?|walks? you through|edible|step.by.step|we follow|stories of",
     r"publishing|comics|art|journalism"),
    ("physical_toy_and_actual_interaction", r"(?:stuffed animals?|soft toys?|plush toys?|wooden toys?|"
     r"wooden blocks?|magnetic blocks?|dolls?|pluck\w* toys?)",
     r"sew\w*|embroider\w*|snap together|magnet\w*|machine washable|"
     r"soft fabric|\d+ (?:cm|inches)|learning toy|age[s]? \d|"
     r"shape recognition|cotton|wool|printed fabric|children|toddlers",
     r"art|design|crafts|fashion|technology"),
    ("actual_performance_production", r"(?:live concert|dance performances?|theatre productions?|"
     r"art installations?|new stage play|theater production|stage production|"
     r"musical performance|live comedy|photography exhibitions?)",
     r"rehears\w*|dancer\w*|theatre|theater|staged|venue|galler\w*|"
     r"perform\w*|choreograph\w*|soundtrack|photograph\w*|sculpt\w*|"
     r"curat\w*|audiences?|on stage|set design|live in",
     r"theater|art|dance|film|photography|music|publishing"),
    ("linear_broadcast_with_a_medium",r"(?:feature.length film|animated short films?|short horror films?|"
     r"animated series|serialized podcast|documentary project|stop.motion animation|"
     r"audiobook|audio drama|audio documentary|narrative podcast)",
     r"episodes?|animat\w*|acted|voiced|cast|subtitl\w*|direct\w*|filmed|"
     r"record\w*|director|dialogue|actors?|narrat\w*|photograph\w*|scoring|"
     r"studio|script\w*|listen\w*|producers?|audience|shoot\w*|behind.the.scenes",
     r"film|music|theater|journalism|publishing|art|design"),
    ("original_app_for_applied_task", r"(?:mobile app|phone app|android app|iphone app|ios app|"
     r"web app|smartphone app|mobile application|desktop application|software)",
     r"meal planning|remind\w* .{2,35}(?:water|calendar|medications?|groceries)|"
     r"track\w* .{2,35}(?:running|flights|spending|calories|medications?|parcel|deliveries)|"
     r"(?:scans?|digitiz\w*|upload\w*) .{2,35}(?:receipts|invoices|documents|photos)|"
     r"(?:compares?|records?) .{2,28}(?:sleep|heart rate|steps|commutes)|"
     r"(?:transcribe|translate)s? .{0,30}(?:calls|speech|lectures|audio|documents)",
     r"technology|design|journalism"),
    ("explicit_de_fr_es_fixed_work", r"(?:jeu de lumi[eè]res|photobuch|livre de cuisine|"
     r"libro de recetas|l'album jeunesse|[ée]picerie solidaire|festival de teatro|"
     r"taller de cer[aá]mica|campa[ñn]a de reforestaci[oó]n|biblioth[eè]que de quartier|"
     r"fotolibro|cortometraje documental|un documental)",
     r"p[aá]ginas?|illustr\w*|recet\w*|impres\w*|actores?|impr\w*|ni[ñn]os|"
     r"entretien\w*|atelier\w*|cuisson|arbol\w*|teatro|arte|arcilla|cultura|"
     r"village|[ée]cole|quartier|fotograf\w*|gedruckt|gebunden|concert\w*|"
     r"film\w*|rodar|rodaje|equipo",
     r"technology|design|film|art|crafts|publishing|photography|theater|food"),
]
COMPILED = [(name, words(offer), words(detail), words(cat)) for name, offer, detail, cat in SPECS]


def identify(row):
    title, pitch, category = (clean(row.get(key)) for key in ("title", "pitch", "category"))
    text = " ".join((title, pitch, clean(row.get("profile_blurb")),
                     json.dumps(row.get("alternate_offer_texts") or [], ensure_ascii=False)))
    if RPG.search(text):
        return False
    if len(pitch.split()) < 6:
        return None
    candidates = []
    for group, offer, detail, scope in COMPILED:
        if not scope.search(category):
            continue
        listed = offer.search(title)
        mentioned = offer.search(pitch)
        if not listed and (not mentioned or mentioned.start() > 70):
            continue
        if not listed and mentioned.start() > 15 and not CLAIM.search(pitch[:mentioned.start()]):
            continue
        obj = (listed or mentioned).group()
        evidence = next((match for match in detail.finditer(pitch)
                         if match.group() not in obj and
                         (not mentioned or match.end() <= mentioned.start() or match.start() >= mentioned.end())), None)
        if not evidence:
            continue
        candidates.append((group, "budget outcome and independently stated physical use or audience", obj, evidence.group()))
    return candidates[0] if len(candidates) == 1 else None


if __name__ == "__main__":
    scan.identify = identify
    scan.main(*map(Path, sys.argv[1:]))
