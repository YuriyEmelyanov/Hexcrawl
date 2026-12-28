"""Recognize original offers with a corroborating operation or publication detail."""
from pathlib import Path
import json
import re
import sys
import direct_offer_clauses as scan
from scope_products import clean, words

RISK = words(r"game[ -]?book|role[ -]?play\w*|table[ -]?top|ttrpg|rpg|rpgs|d&d|dnd|"
             r"pathfinder|osr\b|hex\w*|dungeons?|gaming accessories|dungeoncrawl|"
             r"miniatures?|dice|card games?|board games?|wargam\w*|tcg|"
             r"world maps?|hex(?=\W)|maps? for|terrain tiles?|map maker|"
             r"worldbuilding|world building|story bible|campaign setting|"
             r"choose.your.own|game master|\bgms?\b|solo adventure|rulebooks?|"
             r"interactive (?:novel|book|story|narrative|show|film)|"
             r"puzzle solving|puzzle book|creator of .* rpg|murder mystery party|"
             r"relaunch\w*|previous campaign|former campaign|retry|reprint\w*|reboot\w*|"
             r"new edition|second edition|2nd edition|adventure module|"
             r"relanzamiento|nueva campa[ñn]a|deuxi[eè]me collecte")
LANG_DANGERS = words(r"jeu[x]? de r[oô]le|jeu de soci[eé]t[eé]|juego de rol|rollenspiel|"
                     r"reglas del juego|manual rol|librojuego|drakar|dragonbane")
CLAIM=words(r"enjoy|help|support|we are|we.re|we.ve|our|my|a new|"
            r"celebrat\w*|our first|presents?|created|create|"
            r"available|introduc\w*|publish\w*|our latest|hand\w*|made|"
            r"to sell|shirt|shirt\w*|order|making|opening|"
            r"receive|comes with|features?|built|design\w*|offering|"
            r"launch\w*|bringing|fund\w*|manufactur\w*")
KINDS = [
 ("printed_comic_delivered", r"comic book|comic series|collected comics|graphic novel|webcomic|"
  r"bande dessin[eé]e|manga (?:volume|anthology)|one.shot comic|a superhero comic",
  r"(?:hard|soft)cover|paperback|pages?|read\w*|print\w*|artwork|panel[s]?|drawn|"
  r"written|issue|color\w*|illustr\w*|bookstore|artist|artist.s cut",
  r"comics|publish|art"),
 ("literary_epistolary_or_audio",r"radio story|audiobook|literary magazine|a collection of (?:essays|short stories|"
  r"illustrated (?:folk|fairy) tales|true stories|poems|personal narratives)|"
  r"printed novel|a work of fiction|historical fiction|personal memoir|my debut book",
  r"read\w*|chapter\w*|a (?:book|tale) (?:about|by)|author|published|tells|"
  r"memoir|illustr\w*|narrat\w*|packed with stories|readers?|pages?|written",
  r"publishing|comics|art|journalism"),
 ("journalistic_actual_coverage",r"news website|daily newspaper|online newspaper|"
  r"news portal|newsroom|news outlet|news podcast|independent news (?:site|service)|"
  r"investigative reporting|investigative journalism|public news station|"
  r"international news|podcast (?:centered around|about)|independent reporting|"
  r"reporting on (?:education|elections|politics|corruption|the environment)",
  r"report\w*|journalis\w*|interviews?|weekly|daily|the news|editors?|",
  r"journalism|film|publishing|technology|news"),
 ("vocal_interview_episodes",r"podcast (?:about|centered around|focused on|focusing on|exploring)|"
  r"an audio series|an interview series|series of interviews|independent podcast|"
  r"podcast season|first season of the podcast|our podcast",
  r"episode[s]?|talk\w*|weekly|hosts?|interview\w*|listeners?|"
  r"podcast\w*|voices?|record\w*|guests?|listen\w*|conversations?",
  r"journalism|film|publishing|technology"),
 ("screen_original_author_medium",r"narrative feature|dramatic short|independent documentary|"
  r"shooting my first|we are making a short|film|documentary|movie|short film|"
  r"web series|feature film|teaser for a (?:new|feature)|screenplay adaptation",
  r"coming to (?:cinemas?|theaters?)|on public television|shooting|cast and crew|"
  r"shown? (?:at|in) (?:a|the|our) (?:film festival|cinema)|directed by|a film by|"
  r"professional actors|post.production|principal photography|"
  r"created and directed|a story of|film\w* to be produced|shooting a|"
  r"star\w*|written by|narrat\w*|movie premiere|subtitles|camera",
  r"film|shorts|documentary|comedy|television"),
 ("paper_goods_crafted",r"washi tapes?|gift wrapping paper|handmade paper|handcrafted paper|"
  r"planner stickers?|sticker books?|handmade notebooks?|personalized notebook|"
  r"calligraphy pens?|wedding invitations?|stationery sets?|"
  r"handbound journals?|bookbinding kits?|scrapbook kits?|"
  r"scrapbook paper|gift cards for weddings|embroidered patches?",
  r"writ\w*|paper|prints?|illustr\w*|stationery|stick\w*|sheets?|"
  r"decora\w*|hand\w*|book|journaling|fabric|cotton|paperstock|foils?|pen|ink|"
  r"binding|pages|gift wrapping|notebooks?|craft\w*",
  r"design|art|crafts|illustration|publishing|fashion"),
 ("identity_jewelry_only",r"enamel pins?|hard enamel pins?|lapel pins?|jewellery pins?|"
  r"brooches|belt buckles?|engraved jewelry|sterling silver (?:ring|pendant|necklace)|"
  r"beaded bracelets?|metal pendants?|bracelets?|necklaces?",
  r"enamel|gold plat\w*|handmade|custom design|"
  r"metal|charm|accessories|necklace|silver|acrylic|jewelry|studs?|pinned|pins?|"
  r"enamel or|decorative|lapels?|pin backs?|clasp\w*|polished|copper|pocket",
  r"fashion|crafts|art|design"),
 ("real_device_utility",r"showerheads?|laser engravers?|electric bike conversion kits?|"
  r"3d printers for|cnc routers?|cnc milling machines?|electric skateboards?|"
  r"portable projectors?|smart projectors?|transcription recorders?|voice recorders?|"
  r"water blasters?|shower filters?|mechanical keyboards?|screen protectors?|"
  r"wireless displays?|portable monitors?",
  r"blades?|laser\w*|mechanic\w*|4k or|pixels?|blur|built.in|battery|"
  r"files?|filters?|monitor|water|wi.fi|usb|wood|light|electric|"
  r"balanc\w*|alumin\w*|water.proof|compress\w*|transcri\w*|"
  r"support\w*|wireless|capac\w*|milliamp\w*",
  r"art|design|technology|film|crafts"),
 ("app_specific_real_use",r"online tutoring|personal trainers?|freelance marketplace|"
  r"fitness community|workout tracker|augmented audio recorder|"
  r"architectural assistance|content management system|"
  r"medical staff scheduling|by cyclists|"
  r"transcription app|doctor (?:booking|appointments)|personal care app",
  r"find\w*|connect\w*|phone|workout\w*|video call|schedule|booking|"
  r"trainers?|notification\w*|checklist|training|tutor\w*|"
  r"coaches?|diagnosi\w*|running|running plans|people who need|"
  r"remote work|local professionals|plumbing|voice recognition|app|users?",
  r"design|technology|film|journalism|food"),
 ("conventional_video_play",r"1st.person shooter|five.?minute mobile game|\bvideo ?game\b|"
  r"videogame|platformer|videojuego|first.person shooter|"
  r"fps horror|mobile online shooter|retro arcade shooter|point.and.click",
  r"online multiplayer|controls|keyboard|retro style|arcade|shoot\w*|"
  r"gameplay|levels?|maps? in game|arcade|steam\b|mouse|controller|"
  r"linux|\bpc\b|game engine|pixel\w*|shoot at|player character|boss(?:es)?|"
  r"console|online|render\w*|android|ios|windows",
  r"games|technology|animation"),
 ("ordinary_built_transport",r"brake lights?|electric car chargers?|"
  r"electric bike conversion kits?|motorcycle luggage|"
  r"folding electric bikes?|foldable e.bike|car roof racks?|"
  r"motorbike helmets?|car phone holders?|dash cameras?|universal car accessories",
  r"motor\w*|roads?|bike|bikes|drivers?|car|cars|brake|vehicle\w*|"
  r"batte\w*|ride|trail|wheels?|bikes?|road|lights?|"
  r"driving|night|pedal\w*|motorcycle",
  r"technology|design|fashion|crafts"),
]
SPECS=[(k,words(o),words(u.strip("|")),words(tag)) for k,o,u,tag in KINDS]

def identify(row):
    title,pitch,tag=(clean(row.get(k)) for k in ("title","pitch","category"))
    full=" ".join((title,pitch,clean(row.get("profile_blurb")),json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)))
    if RISK.search(full) or LANG_DANGERS.search(full):
        return False
    if len(pitch.split())<6:
        return None
    choices=[]
    for rule, object_pattern, use, tag_pattern in SPECS:
        if not tag_pattern.search(tag):
            continue
        i=object_pattern.search(title)
        p=object_pattern.search(pitch)
        if not i and (not p or p.start()>100):
            continue
        if not i and p.start()>32 and not CLAIM.search(pitch[:p.start()]):
            continue
        o=(i or p).group()
        rest=pitch if not p else pitch[:p.start()]+" "+pitch[p.end():]
        used=next((x for x in use.finditer(rest) if x.group() not in o),None)
        if used:
            choices.append((rule,"funded_output_and_function",o,used.group()))
    return choices[0] if len(choices)==1 else None

if __name__=="__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
