"""Recognize original offer language that specifies endpoints, phase or media."""
import re
from review_csv import MIXED_BUNDLE

def rx(expr):
    return re.compile(expr, re.I)

TABLETOP = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
              r"table[ -]top|miniatures?|dice|tile[s ]|wargaming miniatures|"
              r"pen[ -]and[ -]paper|roll20|foundry vtt|virtual tabletop|"
              r"cartograph\w*|maps?|mapping|map[ -]?mak\w*|"
              r"campaign setting|rpg supplement|gm screen|dungeon master|"
              r"dungeons? (?:&|and) dragons?|d\s*&\s*d|pathfinder|"
              r"party game|board[ -]?games?|card[ -]?games?|"
              r"gamebook|interactive fiction|choose your own adventure|"
              r"printed edition of the game|physical edition|print[ -](?:and[ -]|to[ -])play)\b")
RPG = rx(r"\b(?:rpgs?|ttrpgs?|role[ -]?play\w*|osr|sandbox|"
         r"world[ -]build\w*|adventure module|quests? and maps|"
         r"sourcebook|setting for|campaign guide|game system)\b")
NON_DELIVERABLE = rx(r"\b(?:reviews? (?:of |for )?(?:the )?games?|fan art|"
                     r"inspired by (?:the |our |my )?(?:board )?game|"
                     r"and also get|also includes? (?:the )?(?:physical|card|board|"
                     r"game|rules|maps)|prelaunch|pre[ -]launch|"
                     r"translation of the game|an anthology of games)\b")
LANG_MEDIA = (
    ("french_comic_or_recording",rx(
       r"\b(?:mon|notre|le|un|du) (?:tout premier |premier |première |nouveau |nouvelle )?"
       r"(?:court[ -]métrage|long[ -]métrage|clip musical|album de musique|"
       r"documentaire|roman graphique|livre de poésie|roman de science[ -]fiction|"
       r"recueil de poèmes|bande dessinée|spectacle de danse)\b"),
       rx(r"\b(?:tourner|tournage|filmer|réaliser|réalisation|musique|"
       r"financement|financer|publier|publication|pages|impression|éditer|"
       r"écrire|écriture|illustrations?|comédiens?|musiciens?|chansons?|épisodes?)\b")),
    ("spanish_prose_or_recording",rx(
       r"\b(?:mi|nuestra|nuestro|un|una|el) (?:nuev[oa] |primer[oa]? |próxim[oa] )?"
       r"(?:novela gráfica|novela de fantasía|novela de ficción|"
       r"libro de poes[ií]a|libro infantil|recopilación de cuentos|"
       r"poemario|largometraje documental|largometraje|"
       r"cortometraje|video musical|documental|álbum musical)\b"),
       rx(r"\b(?:rodar|filmación|grabaci[oó]n|grabar|"
       r"publicar|financiar|edición|imprimir|páginas|"
       r"ilustrad\w*|ilustraciones?|escribir|cuentos|música|"
       r"poemas?|escritor\w*|escenas|capítulos?|producción|estrenar)\b")),
    ("german_prose_or_recording",rx(
       r"\b(?:mein|unser|einen?|einem|eine|der|das) (?:erst\w* |neu\w* )?"
       r"(?:kurzfilm|dokumentarfilm|spielfilm|musikvideo|"
       r"gedichtband|kinderbuch|bilderbuch|hörbuch|"
       r"fantasyroman|kriminalroman|sachbuch)\b"),
       rx(r"\b(?:Dreharbeiten|filmen|Musik|Ausgabe|Seiten|"
       r"finanzieren|produzieren|schreib\w*|druck\w*|"
       r"veröffentlich\w*|illustrier\w*|Vertonung|Schauspiel\w*)\b")),
    ("italian_prose_or_recording",rx(
       r"\b(?:il|lo|la|un|una|mio|nostro) (?:prim[oa] |nuov[oa] )?"
       r"(?:cortometraggio|lungometraggio|documentario|videoclip|"
       r"romanzo grafico|romanzo di fantascienza|romanzo storico|"
       r"libro per bambini|raccolta di poesie|raccolta di racconti)\b"),
       rx(r"\b(?:realizzare|realizzazione|produzione|produci\w*|scriver\w*|"
       r"scritto|stampa|stampare|illustra\w*|finanziare|riprese|pubblic\w*|"
       r"poesie|pagine|racconti|musica)\b")),
)
LAUNCH = rx(r"\b(?:released?|releasing|planned|available|download(?:able)?|play(?:able)?|"
            r"coming|ships?|port\w*|built|written|made|created|code[dw]?|develop\w*)"
            r"(?:\s+(?:exclusively|initially|first|solely|digitally|soon|currently|later|originally|now|"
            r"natively|directly|online|officially|specifically)){0,2}\s+(?:on|for|to|in|using|via)\s+"
            r"(?:Steam(?: Greenlight)?|Windows|MS[ -]DOS|Mac(?:OS)?|Linux|"
            r"PC(?:,|\s|$)|the PC|Android|iOS|Google Play|the App Store|"
            r"PlayStation|Xbox|Nintendo|PS4|PS3|"
            r"HTML5|Flash|Unreal Engine|Unity3d?|Godot|your (?:browser|phone|mobile device))\b")
PLAY = rx(r"\b(?:video game|computer game|mobile game|pc game|action game|2d|3d|"
          r"shooter|arcade|turn[ -]based|real[ -]time|platformer|survival game|"
          r"(?:single|multi)[ -]?player|adventure game|puzzle game|racing game|"
          r"stealth game|fps|keyboard|side[ -]scrolling|rogue[ -]?like|"
          r"bullet hell|first[ -]person|pixel art|online game|"
          r"open[ -]world|vr game|jrpg|mmorpg|mmo|dungeon crawler)\b")
PRIMARY = rx(r"\b(?:game|levels?|campaign|computer|console|video games?)\b")
PHYSICAL = rx(r"\b(?:digital (?:version|companion) of|companion (?:app|game)|"
              r"adapt(?:s|ation|ed|ing) (?:of |from )?(?:my|our|a|the) (?:board |tabletop )?game|"
              r"game(?:s|play)? map editor|level editor tool|game making (?:tool|engine)|"
              r"community translations|using (?:d20|d100)|printed manuals?|"
              r"collector[’']s (?:box|set)|loot tables|"
              r"retail edition|campaign book)\b")

NAMED = (
 ("specified_radio_or_audio_work", ("publishing/radio & podcasts","journalism/","art/","music/"),
  rx(r"\b(?:podcast|radio (?:show|program|programme)|audio book|audiobook|audio drama)\b"),
  rx(r"\b(?:listen|listeners?|sound editing|recording studio|live broadcast|"
     r"interviews?|on the air|sharing the stories|podcast episodes|"
     r"podcast for (?:parents|kids|teachers|music)|"
     r"weekly episodes|microphone|record next|listen to|"

     r"podcast dedicated to)\b")),
 ("specified_apparel_or_cosmetics", ("fashion/","crafts/","art/","design/","technology/"),
  rx(r"\b(?:shirts?|neckties?|perfumes?|cologne|"
     r"cosmetics|mascara|lipsticks?|shampoo|dress(?:es)?|"
     r"bikinis?|swimwear|skin care|hand cream|yoga pants?|"
     r"leggings|socks?|scarves|sweaters?|sandals?|nail polish)\b"),
  rx(r"\b(?:our (?:first|new|latest) line|fashion|collec(?:tion|tors)|garments?|"
     r"tailored|premium ingredients|"
     r"textile\w*|dyeing|manufactur\w*|sewing|hand[ -]made|"
     r"made (?:from|of|by|with|in)|screen[ -]print\w*|"
     r"(?:organic|upcycled|100%) (?:cotton|wool|denim|leather)|"
     r"body care|chemist|vegan|made in the usa|"
     r"skin types?|your skin|comfor\w*|breathable|waterproof|"
     r"low[ -]cut|styles?|garment factory|"
     r"essential oils|fragranc\w*|scent\w*|wear)\b")),
 ("specified_auto_or_home_hardware", ("technology/","design/","crafts/"),
  rx(r"\b(?:electric (?:bicycles?|bikes?|dirt[ -]?bikes?|scooters?|"
     r"guitars?|motors?|toothbrush(?:es)?)|hammock stands?|"
     r"dirt[ -]?bikes?|road[ -]?bikes?|"
     r"washing machine|laundry machines?|vacuum cleaners?|"
     r"motorbike shop|vehicle parts|photographic tripods?|"
     r"solar lanterns?|camping stoves?|travel adapters?|"
     r"portable (?:battery|charger|solar panel|"
     r"compressor|refrigerator|air conditioner|gas grill)|"
     r"temperature sensors?|automatic plugs?|"
     r"water faucets?|water purifiers?|air purifiers?|drain plugs?|"
     r"toilet (?:seat|bowl|odor|vapou?r)|shower heads?|"
     r"replacement batteries|external battery)\b"),
  rx(r"\b(?:electric|automatic|power\w*|"
     r"battery|valve|motor|charger|power supply|"
     r"water flow|rustproof|ioniz\w*|fan speed|portable|"
     r"coils|waterproof|connect(?:s|ing|ion)?|pedals|"
     r"drain|mount\w*|plug\w*|circuit|driv\w*|torque|"
     r"motorbike|silent|lightweight|aluminum|aluminium|"
     r"temperature|purifies|lumens|watts|filter\w*|"
     r"easy to (?:install|assemble)|no tools required)\b")),
 ("specified_nonfiction_topic_and_format", ("publishing/","journalism/","comics/","art/"),
  rx(r"\b(?:a (?:book|guide|manual|memoir|cookbook) (?:to|about|on|for)|"
     r"how[ -]to (?:book|guide)|illustrated reference|"
     r"practical guide|travelogue|food memoir|"
     r"historical biography|photography manual|"
     r"a collection of (?:recipes|essays|poems))\b"),
  rx(r"\b(?:recipes?|cocktails|pastry|desserts?|vegan meals|"
     r"microeconomics|crochet|knitting|upholstery|childcare|"
     r"pregnancy|autism|raising children|budgeting|"
     r"growing vegetables|commercial fishing|local history|"
     r"recycling|organic compost|stock trading|genealogy|"
     r"conservation|disability rights|conservation biology|"
     r"photojournalism|photographic portraits|anxiety|"
     r"parenting|schoolteachers?|nutrition|depression|"
     r"weight training|yoga poses|architecture history|"
     r"wildlife photography|help quit smoking|trauma recovery|"
     r"financial independence|illustrated (?:cover|edition)|"
     r"publish as an e[ -]?book)\b")),
)

def clean(text):
    return re.sub(r"\s+", " ", re.sub(r'["“”]{5,}', '"',text or "")).strip()

def case_pair(first, second, pitch, title=""):
    pa=list(first.finditer(pitch))
    pb=list(second.finditer(pitch))
    for a in pa:
        for b in pb:
            if a.end() <= b.start() or b.end() <= a.start():
                return a.group(),b.group()
    if (t := first.search(title)) and pb and t.group().lower() != pb[0].group().lower():
        return t.group() + " (title)", pb[0].group()
    return None

def exclusion(title, pitch, category):
    title,pitch=clean(title),clean(pitch)
    text=f"{title} {pitch}"
    if len(pitch) < 28 or not category or any(q.search(text) for q in (TABLETOP,MIXED_BUNDLE,NON_DELIVERABLE)):
        return None, "protected or insufficient source evidence"
    if category in {"games/video games","games/mobile games","technology/apps","games/gaming hardware"}:
        if (d:=LAUNCH.search(pitch)) and (g:=PLAY.search(text)) and not PHYSICAL.search(text):
            if PRIMARY.search(pitch) or re.search(r"\b(?:play\w*|release\w*|coming)\b",d.group(),re.I):
                return "E:digital_launch_target",f"{d.group()} | {g.group()}"
    if RPG.search(text) or re.search(r"\b(?:gaming|games?|gamification|interactive fiction|puzzle book)\b",text,re.I):
        return None,"game material held"
    for label, scope, product, support in NAMED:
        if category.startswith(scope) and (pair:=case_pair(product,support,pitch,title)):
            return "E:"+label," | ".join(pair)
    if category.startswith(("publishing/","film & video/","music/","comics/","art/","dance/","theater/")):
        for label,product,support in LANG_MEDIA:
            if pair:=case_pair(product,support,pitch,title):
                return "E:"+label," | ".join(pair)
    return None, "no adequately specified independent funded function"
