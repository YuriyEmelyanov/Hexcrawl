"""Verify ordinary campaign offers from category, title and original pitch."""
import re

from review_csv import MIXED_BUNDLE
from review_feb2026_native_snapshot import HOLD, RPG
from review_creator_offer_v2 import PROTECTED


STRONG = [
    ("book_production", ("publishing/", "art/books", "journalism/", "comics"),
     r"\b(?:publish|publishing|print|printing|produce|release|presell|pre.order|pre.sale|finish writing|edit|illustrate|illustrating)\b[^.!?]{0,40}\b(?:a |an |my |the |our |this )?(?:[\w-]+\s+){0,4}(?:memoir|cookbook|book of poems|book of recipes|poetry chapbook|photobook|nonfiction book|short stories|illustrated (?:novel|book)|novel|autobiography|biography|coffee table book|graphic memoir)\b"),
    ("specified_film_story", ("film & video/", "film & video"),
     r"\b(?:a |an |our |my |the |new )?(?:short|feature[- ]length|animated|narrative|documentary|experimental) (?:[\w-]+ ){0,3}(?:film|movie|thriller|documentary|animation)\s+(?:about|depicting|exploring|inspired by|based on|following|that (?:tells|follows|captures|documents|explores)|set in)\b|\b(?:creat(?:e|ing)|produc(?:e|ing)|film(?:ing)?|record(?:ing)?)\b[^.!?]{0,22}\b(?:educational videos|documentary series|animated short films|YouTube videos|music videos|stop[- ]motion shorts)\b"),
    ("non_english_music", ("music/", "music"),
     r"\b(?:producci[oó]n discogr[aá]fica|musikalbum|[ée]dition vinyle|disco solista|le nouvel album|mon premier album|registreremo (?:il|un) (?:disco|album)|mein erstes Album|ein neues Musikvideo|musikalbum på vinyl|album de [mM][uú]sica|[0-9]+\s*[-x×]\s*CD digipack)\b"),
    ("visual_art_production", ("art/", "photography/", "art", "photography"),
     r"\b(?:create|creating|paint|painting|photograph|photographing|display|displaying|sell|print|printing|exhibit|showcase)\b[^.!?]{0,34}\b(?:oil paintings?|tintype photographs?|photographic portraits?|art prints?|watercolou?r paintings?|sculptures? in (?:clay|bronze|wood)|ceramic sculptures?|fine art prints?|an art exhibition|at the (?:local |annual )?art fair|giclée prints?)\b"),
    ("legacy_print_publication", ("publishing/", "journalism/", "comics", "art/", "photography/"),
     r"\b(?:essays and interviews|a (?:collection|series) of (?:original |personal |illustrated )?(?:short stories|drawings|photographs|poems|portraits|essays)|a [0-9]+[- ]page (?:manga|comic|graphic novel|photo book))\b"),
    ("literal_food_product", ("food/", "food", "design/product design"),
     r"\b(?:manual espresso machine|coffee bean roaster|craft beer brewery|artisanal cheese|smoked meats|bacon subscription|sourdough bakery|organic (?:vegetable|plant) nursery|farm[- ]to[- ]table restaurant|frozen (?:pizzas?|dumplings?|pastries)|custom cake bakery|brewery taproom|italian gelato|crêpe truck|pastry shop|food cart launch|chicken wing (?:bar|restaurant)|[\w-]+ sports bar)\b"),
    ("measurable_personal_gear", ("fashion/", "design/", "crafts/", "technology/hardware"),
     r"\b(?:necklace (?:made from|with a pendant)|pendant (?:cast|made from|made of|crafted)|waterproof rain jacket|merino wool (?:sweater|shoes)|adjustable ergonomic office chair|fitted (?:shirts?|jacket|jeans)|stainless steel (?:watch band|drink bottle)|waterproof socks|recycled cotton (?:shirt|bag)|handcrafted leather (?:wallets?|sneakers?|shoes|belts?)|[\w-]+[- ]lumens? (?:flashlight|bike light)|shoe (?:designed for|designed on)|travel backpack with|rucksack (?:built|designed) (?:for|from))\b"),
    ("live_ticketed_format", ("theater/", "dance/", "games/live games", "music/events"),
     r"\b(?:tickets?\s+(?:for|to)\s+(?:a |an |the |our )?(?:comedy |dance |live |music )?(?:performance|concert|escape room|theatre show)|a (?:[0-9]+[- ]minute |physical |live |in.person |immersive )?(?:escape room|dance performance|comedy performance) (?:in|for|about|opens)|a humorous play that|local youth (?:theater|dance|art) camp)\b"),
    ("sports_or_craft_uses", ("design/", "crafts/", "technology/", "fashion/"),
     r"\b(?:custom golfing balls?|golf balls?|training (?:mat|bench) for|weighted jump rope|bicycle repair stand|saddle bag for|cutting boards?\s+(?:and|made|for|with)|embroidery (?:kits?|machines?)|craft(?:ed|ing) (?:tree ornaments|greeting cards|ceramic pots)|tufting workshop|plant pots made of)\b"),
]

TAGGED = [(name, prefixes, re.compile(p, re.I)) for name, prefixes, p in STRONG]
PRINT_TITLE = re.compile(r"\b(?:hardcover (?:edition|book)|illustrated (?:book|novel|memoir)|fiction anthology|graphic novel|art book|photo(?:graphy)? book|zine about|manga|paperback (?:book|edition))\b", re.I)
PRINT_PITCH = re.compile(r"\b(?:full[- ]colou?r|[0-9]+[- ]pages?|bound in|short stories|photos of|photographs by|essay collection|illustrated .{0,26}(?:story|memoir|poetry|journal|hardcover)|print run|signed (?:copies|hardcover)|typeset|edition of the book)\b", re.I)
CRAFT_TITLE = re.compile(r"\b(?:pendant|wristwatch|travel backpack|bike lock|notebooks?|earphones?|candle holders?|towels?|cutting boards?|sneakers?|coffee grinder|leather wallet|desk lamp|flower pots?|stroller|art prints?|cat bed|dog collars?|pens?|rings?|jackets?|scarves|pencils?|necklaces?)\b", re.I)
CRAFT_PITCH = re.compile(r"\b(?:hand[- ]crafted|hand[- ]made|hand[- ]painted|[0-9]+\s*(?:mm|cm|inches|watts)|made (?:from|of|with|in)|recycled (?:wood|cotton|metal|plastic)|woven |built (?:from|to last|in)|solid (?:wood|brass|gold|copper)|premium leather|solid brass|carbon fiber|high quality [\w-]+ materials|artist.s original (?:design|artwork))\b", re.I)
ADDITIONAL_HOLD = re.compile(r"\b(?:roll[- ]and[- ]write|choose[- ]your[- ]own[- ]path|for players|in-game|gamified|kit for a game|creating (?:a|your own) world|for your next adventure|with new game|theme park map|companion book for|rules to|includes? a map|map sheets?|interactive materials?)\b", re.I)


def rule(title, pitch, category):
    """Return a literal purpose and matching author wording."""
    if len(pitch) < 33 or len(pitch.split()) < 6:
        return None, None
    combined = title + " " + pitch
    if any(guard.search(combined) for guard in (HOLD, RPG, PROTECTED, MIXED_BUNDLE, ADDITIONAL_HOLD)):
        return None, None
    for label, prefixes, pattern in TAGGED:
        if category.startswith(prefixes) and (match := pattern.search(pitch)):
            return "E:creator_offers_" + label, match.group()
    if category.startswith(("publishing/", "photography/", "art/", "comics")):
        format_match, fact = PRINT_TITLE.search(title), PRINT_PITCH.search(pitch)
        if format_match and fact:
            return "E:creator_identifiable_print_offer", f"{format_match.group()} | {fact.group()}"
    if category.startswith(("design/", "crafts/", "fashion/", "technology/hardware")):
        title_product, pitch_product, fact = CRAFT_TITLE.search(title), CRAFT_TITLE.search(pitch), CRAFT_PITCH.search(pitch)
        if title_product and pitch_product and fact and title_product.group().lower().rstrip("s") == pitch_product.group().lower().rstrip("s"):
            return "E:creator_identifiable_fabrication", f"{pitch_product.group()} | {fact.group()}"
    return None, None
