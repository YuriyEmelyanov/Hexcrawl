"""Recognize concrete products in the original Kickstarter pitch."""
import re
import review_join


def p(text):
    return re.compile(text, re.I)


CORE = p(r"\b(?:hex(?:[ -]?(?:crawl|map|grid|tile|based|agon))|point[ -]?crawl|regional[ -]maps?|"
         r"fantasy[ -]maps?|map[ -]?making|cartograph\w*|wilderness (?:travel|explor\w*)|"
         r"role[ -]?play\w*|TTRPG|RPG|DND|D\s*&\s*D|dungeons and dragons|pathfinder|OSR|OSE|"
         r"rollenspiel|jeu[x]? de r[oô]le|juegos? de rol|gamebooks?|game masters?|"
         r"adventure module|campaign (?:setting|rules)|rulebooks?|virtual tabletop|map (?:editor|generator)|"
         r"also includ\w*|comes with|bundle\w*|stretch goal\w*|along with)\b")


REGULAR_DECK = p(r"\b(?:USPCC|United States Playing Card Company|Bicycle(?: Playing Cards)?|52[ -]card|54[ -]card|"
                 r"standard (?:deck|52)|(?:printed|manufactured|made) by (?:the )?USPCC)\b")
PLAYING_CARDS = p(r"\b(?:playing cards|playing card deck|poker deck|deck of cards|custom deck)\b")
SOFTWARE = p(r"\b(?:app(?:lication)?|software|website|web site|Chrome extension|plugin|online service|browser extension)\b")
PURPOSE = p(r"\b(?:screen spam calls|block(?:s|ing)? (?:scam|spam) calls|zip code|shop for groceries|"
            r"learn music theory|musical notes|hear (?:music|pronunciation)|find parking|"
            r"manage your (?:taxes|finances|blood pressure)|tenant screening|business listings|"
            r"get a job|schedule (?:dentist|medical) appointments|book (?:travel|flights|hotels)|"
            r"garage sales?|yard sales?|classified ads?|get push notifications|"
            r"music theory|share (?:your )?recipes|receive notifications|"
            r"contact (?:your doctor|a therapist)|send (?:text messages|payments)|"
            r"store contacts|keep (?:track of (?:spending|receipts|inventory)|a list of groceries)|"
            r"learn to cook|track (?:calories|sleep|expenses)|weigh[ -]?loss|"
            r"scann?\w* receipts|buy and sell (?:goods|clothes|products|vintage clothing))\b")
PORT = p(r"\b(?:for|on|to|download for|runs on)\s+(?:PC\b|Windows\b|Mac\b|Linux\b|Steam\b|"
         r"iOS\b|the App Store\b|Android\b|Xbox\b|PlayStation\b)|\b(?:Steam Greenlight|"
         r"iTunes App Store|Google Play Store|keyboard and mouse)\b")
V_GAME = p(r"\b(?:online (?:game|puzzle|multiplayer)|video[ -]?game|"
           r"point[ -]and[ -]click|platformer|multiplayer co[ -]op game|first[ -]person shooter|"
           r"tactical[ -]action[ -]puzzler|2D side[ -]scroller|[23]D survival game|"
           r"computer game|mobile puzzle game|online farming simulation)\b")
REGIONAL_OR_TT = p(r"\b(?:table[ -]?top|board[ -]?games?|card[ -]?games?|dice games?|miniatures?|"
                    r"print[ -]and[ -]play|campaign tools|DLC with maps|hex|RPG)\b")
FORMAT = p(r"\b(?:coffee[ -]table book|artist[’']s book|photojournalistic book|scientific journal|"
           r"academic journal|scientific publication|operatic performance|musical production|"
           r"photo[ -]?shoot|opera performance|film[ -]shoot|concert tour|dance troupe)\b")
DETAIL = p(r"\b(?:hard[ -]?cover|page\w*|publish\w*|printing|written|illustrat\w*|"
           r"read\w*|scheduled|production|filming|photos|camera|festival|"
           r"gallery|casting|acting|perform\w*|cast|editi\w*|"
           r"photoshoot|exhibition|world premiere|choir|theatre|theater|actors?)\b")
OBJECT = p(r"\b(?:pocket combs?|paper clips?|hanging canvas clocks?|electric longboards?|"
           r"canvas clocks?|home planters?|wooden desk lamps?|artisan fountain pens?|"
           r"phone (?:cases?|holders?)|leather belts?|handlebar mounts?|skateboards?|"
           r"electric longboards?|bike trailers?|wool jackets?|air purifiers?|"
           r"flame[ -]resistant gloves?|travel wallets?|stamp albums?|wine glasses?|"
           r"drying racks?|garden pots?|sunglass frames?|plant pots?|raincoats?|"
           r"fountain pens?|paper stationery|DIY electronics|microcontroller boards?)\b")
ACTIVE = p(r"\b(?:make|made|hand[ -]made|hand[ -]crafted|build|manufactur\w*|"
           r"produce|producing|designed|molded|release|sell|craft\w*|"
           r"print\w*|customi\w*|patent\w*|recycl\w*)\b")


def exclusion(title, pitch, category):
    c = category or ""
    if len(pitch) < 27 or CORE.search(title + " " + pitch):
        return None, "protected format or insufficient text"
    if c.startswith("games/") and (deck := PLAYING_CARDS.search(pitch)) and (standard := REGULAR_DECK.search(pitch)):
        return "E:specified_standard_card_deck", f"{deck.group()} | {standard.group()}"
    if c in ("games/video games", "games/mobile games") and not REGIONAL_OR_TT.search(title + " " + pitch):
        if (game := V_GAME.search(pitch)) and (platform := PORT.search(title + " " + pitch)):
            return "E:specified_digital_game", f"{game.group()} | {platform.group()}"
    if c.startswith(("technology/", "design/", "journalism/")):
        if SOFTWARE.search(pitch) and (purpose := PURPOSE.search(pitch)):
            return "E:specified_non_game_service", purpose.group()
    if not c.startswith("games/") and (medium := FORMAT.search(pitch)) and (detail := DETAIL.search(pitch)):
        if not (medium.start() <= detail.start() < medium.end()):
            return "E:specified_publication_or_performance", f"{medium.group()} | {detail.group()}"
    if c.startswith(("art/", "crafts/", "technology/", "design/", "fashion/")):
        if (obj := OBJECT.search(pitch)) and (verb := ACTIVE.search(pitch)):
            return "E:specified_physical_product", f"{obj.group()} | {verb.group()}"
    return None, "funded product remains unverified"
