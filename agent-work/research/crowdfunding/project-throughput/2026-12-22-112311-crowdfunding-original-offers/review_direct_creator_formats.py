"""Conservative campaign rulings from source-specific positive format and purpose evidence."""
import re
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE

def rx(x):
    return re.compile(x, re.I)

GUARD = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|world[ -]build\w*|"
           r"maps?|mapping|cartograph\w*|dice|miniatures?|map[ -]?mak\w*|role[ -]?play\w*|"
           r"rpg|ttrpg|npc|gm screen|campaign settings?|interactive fiction|board[ -]?games?|"
           r"table[ -]top|print[ -](?:and[ -]|to[ -])play|battlemaps?|playing cards|"
           r"quest generator|OSRIC|AD\s*&\s*D|Dungeons & Dragons|"
           r"software development kit for games|companion product|include\w* (?:a )?(?:game|rules))\b")

RULES = (
 ("album_performance", ("music/","film & video/music videos","art/performance art"),
  rx(r"\b(?:album|single|EP|LP|vinyl pressing|music video|concert series|concert tour|studio album|symphony|recital)\b"),
  rx(r"\b(?:record\w*|studio time|songs?|tracks?|vocal\w*|mixing|mastering|guitar\w*|"
     r"orchestra|violin|concerts?|choreograph\w*|music\w*|rehears\w*|singer\w*|crowdfund\w*|"
     r"first[ -]ever|debut|in the studio|pressing)\b")),
 ("book_positive_format", ("publishing/","comics/","art/illustration","art/digital art"),
  rx(r"\b(?:fiction novels?|novels?|memoirs?|graphic novels?|comic books?|webcomics?|children[’']s books?|"
     r"picture books?|poetry books?|poetry collections?|magazines?|periodicals?|recipe books?|cookbooks?|"
     r"paperbacks?|hardcovers?|antholog(?:y|ies)|autobiograph\w*|biograph\w*|"
     r"coloring books?|colouring books?|poetry zines?)\b"),
  rx(r"\b(?:author\w*|novelist|manuscript|written by|writing (?:a|the|my|our)|"
     r"poems?|chapter\w*|illustrat\w*|storybook|"
     r"publishing costs?|publishing|print[ -]run|printed edition|printing|"
     r"pages?|hardcover|paperback|short stor(?:y|ies)|comic strips?|contributors?|"
     r"readers?|read aloud|read to|literary|young adult|historical fiction|"
     r"recipes?|ink drawings?|comic artwork|issue\s+(?:no\.? )?\d+)\b")),
 ("noninteractive_film", ("film & video/","art/performance art","journalism/video"),
  rx(r"\b(?:feature[ -]length|feature films?|documentary films?|documentar(?:y|ies)|short films?|"
     r"student film|indie film|short movie|TV show|television pilot|web[ -]?series|film pilot|"
     r"web show|mockumentar(?:y|ies)|TV series|film production|animated (?:DVD|series|short))\b"),
  rx(r"\b(?:actors?|actress\w*|producer\w*|cinematograph\w*|footage|costumes?|cast|"
     r"crew|shooting|filming|film\w*|editing|post[ -]production|film festival|screen[ -]?play\w*|"
     r"locations? shoots?|filmmaker\w*|narrat\w*|professional camera|episodes?|screens?|"
     r"footage|screening|YouTube channel|television|show(?:s|case)?|iTunes|DVD|Blu[ -]?ray)\b")),
 ("actor_or_live_dance_production", ("theater/","dance/","art/performance art"),
  rx(r"\b(?:stage plays?|theatre productions?|theater productions?|dance performance\w*|"
     r"dance compan\w*|musicals?|choreographers?|improv shows?|live comedy|"
     r"world premiere|(?:one|two)[ -]act play|stand[ -]up shows?)\b"),
  rx(r"\b(?:cast members?|actors?|rehears\w*|choreograph\w*|tour\w*|"
     r"stage\w*|ballet|costumes?|ticket\w*|theatre|theater|danc\w*|venues?|"
     r"orchestra|performed by|audiences?|on stage|performers?)\b")),
 ("photographic_publication_or_project", ("photography/","journalism/photo","publishing/art books","art/"),
  rx(r"\b(?:photograph\w*|photo[ -]?books?|portraits?|photo[ -]?series|photographic exhibitions?)\b"),
  rx(r"\b(?:photograph\w*|photojournalis\w*|camera|film photography|"
     r"printing costs?|photo prints?|exhibit\w*|gallery|darkroom|"
     r"document(?:ing)? (?:the|real|how|a|an)|fine art print\w*|photo essays?|"
     r"visual documentation|photographic portrait\w*|images? of)\b")),
 ("cooking_or_hospitality", ("food/","design/product design","publishing/nonfiction"),
  rx(r"\b(?:food trucks?|brewpubs?|restauran\w*|bakeries|bakery|caf[ée]|pizzeria|"
     r"commercial kitchens?|burger shops?|catering compan\w*|brewery|breweries|"
     r"roaster(?:y|ies)|fermentation kits?|cookbooks?|family farms?)\b"),
  rx(r"\b(?:foods?|cook\w*|baking|breads?|pizzas?|pizza dough|baked goods|fresh produce|"
     r"brewing|farm produce|harvest|vegetables?|craft beer|pastries|"
     r"caffeine|roast\w*|coffee|catering|restaurant menu|for lunch|"
     r"ingredients|sweet pastries|ticket\w*|breakfast|sandwich\w*|dinners?|"
     r"kitchen|goat milk|dairy|chocolate|sauce|subscription box for food)\b")),
 ("app_specific_non_game", ("technology/","design/","journalism/","food/"),
  rx(r"\b(?:app(?:lication)?s?|sites?|website|web site|software|online service|cloud platform|"
     r"Chrome extension|browser plug[ -]?in|digital marketplace)\b"),
  rx(r"\b(?:job search(?:ing)?|find jobs|employment listings|dating profile|"
     r"online dating|food delivery|business (?:networking|accounting)|tax returns?|"
     r"invoices?|inventory management|list (?:your )?products|"
     r"booking appointments|book appointments|medical records|health records|"
     r"fit(ness|bit) (?:tracking|tracker|data)|workout routines?|"
     r"calorie counting|calorie tracker|patient management|mental health support|check your glucose|"
     r"count your steps|baby (?:monitor|diapers)|lost (?:pets|dogs)|"
     r"download your photos|share your (?:photos|pictures|recipes)|"
     r"photo gallery|upload (?:your )?(?:photos|images) to|"
     r"send (?:your )?(?:emails|invoices)|learn (?:English|French|Spanish|Japanese)|"
     r"learn to (?:speak|code|cook|read|program)|web development course|"
     r"listen to (?:your )?music|MP3 player|train times|"
     r"realtors?|estate agents?|find a parking space|report a problem to|"
     r"retirement savings|manage expenses|set (?:up )?meetings|"
     r"language learning|school attendance|diet plan\w*|healthy eating|"
     r"track payments|monitor (?:blood pressure|public transit)|post (?:job|rental) listings|"
     r"recommend restaurants|interior decor|build a resume)\b")),
 ("specified_garments_or_craft", ("technology/","design/","fashion/","crafts/","art/"),
  rx(r"\b(?:t[- ]shirts?|organic cotton socks?|knit(?:ted|ting) (?:hats?|scarf|scarves)|"
     r"wallets?|sunglasses|jeans|jackets?|scarves|leather belts?|boot(?:s)?|sneakers?|"
     r"earrings?|bracelets?|necklaces?|ceramic bowls?|candle\w*|hand soap|beard oil|"
     r"greaseproof paper|backpacks?|laptop cases?|rainwear|art prints?|silkscreen prints?|enamel pins?)\b"),
  rx(r"\b(?:hand[ -]made|hand[ -]crafted|hand[ -]poured|sewing|knitting|"
     r"cotton|denim|leather|wool|waterproof|breathable|upcycl\w*|recycl\w*|embroid\w*|"
     r"resin|ceramic|titanium|ceramics?|scent(?:ed)?|wicks?|silver|gold[- ]plated|"
     r"fragrance|polyester|sizing chart|choose your size|one size fits|"
     r"printed on|screen[ -]?printed|jewel\w*|wax|"
     r"lace[- ]up|zippers?|gilded|custom (?:fit|designs)|3D-printed)\b")),
)

DIGITAL_GENRE = rx(r"\b(?:platformer\w*|first[ -]person shooter|FPS|side[ -]scroll\w*|"
                   r"rhythm (?:games?|racing)|bullet hell|pixel[ -]art|point[ -]and[ -]click|"
                   r"visual novel|PC gam\w*|mobile gam\w*|online multiplayer|"
                   r"video[ -]?game|videogioco|videojuego|jeu vidéo|"
                   r"multiplayer (?:arena|shooter|puzzle)|fighting game)\b")
MEDIA_DEVICE = rx(r"\b(?:Steam|Unity(?:3d)?|Unreal Engine|Godot|PS[345V]|PlayStation|Xbox|PC|MacOS|"
                   r"keyboard|mouse controls|controller support|Game Boy|Nintendo|Wii(?: U)?|"
                   r"downloadable|iOS|Android|App Store|Google Play|mobile phones?|APK|on your smartphone)\b")

def clean(s):
    return re.sub(r"\s+", " ", re.sub(r'["“”]{5,}', '"', s)).strip()

def exclusion(title, pitch, category):
    title, pitch = clean(title), clean(pitch)
    c = category or ""
    if len(pitch) < 26 or len(pitch.split()) < 4:
        return None, "insufficient original creator text"
    material = title+" "+pitch
    if CORE.search(material) or MIXED_BUNDLE.search(material) or GUARD.search(material):
        return None, "potentially regional, tabletop or mixed-format text"
    if c in ("games/video games","games/mobile games","technology/apps"):
        if (v := DIGITAL_GENRE.search(material)) and (d := MEDIA_DEVICE.search(material)):
            if DIGITAL_GENRE.search(pitch) or MEDIA_DEVICE.search(pitch):
                return "E:creator_digital_media_and_game_format", f"{v.group()} | {d.group()}"
    if re.search(r"\b(?:games?|gaming|escape room|interactive story|puzzle book)\b", material, re.I):
        return None, "game or interactive material requires separate proof"
    for label, prefixes, product, support in RULES:
        if not c.startswith(prefixes):
            continue
        proposed = product.search(title)
        signal = support.search(pitch)
        if proposed and signal and proposed.group().casefold() != signal.group().casefold():
            # The qualifying product must be the proposed deliverable, not an earlier work.
            if re.search(r"\b(?:based on (?:my|our|the) (?:previous|old)|adapt(?:s|ed|ing) (?:our|my|the)|"
                         r"turn (?:my|our|the) .{1,35} into|inspired by (?:the )?game)\b", pitch, re.I):
                return None,"cross-format adaptation with uncertain deliverable"
            return "E:creator_direct_"+label, f"{proposed.group()} (creator title) | {signal.group()} (pitch)"
    return None, "no separate creator-stated type and corroborating purpose"
