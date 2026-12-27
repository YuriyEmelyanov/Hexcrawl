"""Recognize complete explicit descriptions of funded nonregional products."""
import re
import review_join
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE


def p(text):
    return re.compile(text, re.I)


RULES = [
    (
        "film_or_episode",
        ("film & video/", "art/", "journalism/", "theater/"),
        p(r"\b(?:film(?:ing|makers?)?|movie|screenplay|web[ -]?series|TV[ -]pilot|"
          r"animated series|sitcom|indie film|short documentary|documentary|"
          r"independent web show|comedy sketch(?:es)?|YouTube series)\b"),
        p(r"\b(?:actors?|actress(?:es)?|cinematograph\w+|camera crew|film(?:ing)?\s+a\s+pilot|"
          r"starrings?|starring|filming|shoot(?:ing)?|screenplay|DVD|"
          r"episodes?|Netflix|TV channels?|"
          r"editing (?:our|the) (?:film|footage)|broadcas\w*|voiceover|"
          r"filming gear|produc(?:e|ing|tion) (?:a|our|the)|post[ -]production)\b"),
    ),
    (
        "recorded_or_performed_music",
        ("music/", "art/", "film & video/", "theater/"),
        p(r"\b(?:album|EP|LP|vinyl|recording studio|songwriting|single release|music video|"
          r"live concert|music festival|concert series|tour dates|choir|orchestra)\b"),
        p(r"\b(?:studio|producer|songs?|record(?:ed|ing)?|album|track(?:s|list)?|guitar|band|"
          r"percussion|vocals?|press (?:on |to )?vinyl|touring|"
          r"music (?:release|distribution)|singers?|sound engineer|symphony|piano|stage)\b"),
    ),
    (
        "positive_nonfiction_print",
        ("publishing/", "journalism/", "comics/", "photography/", "art/"),
        p(r"\b(?:book|memoir|illustrated (?:history|guide)|newsletter|magazine|journal|"
          r"photographic book|photo book|photobook|photography collection|"
          r"anthology|oral history|interview collection)\b"),
        p(r"\b(?:parenting|local history|social justice|parenthood|families raising|"
          r"immigration|genealogy|autobiograph\w+|"
          r"photographed|tattoos?|photographs?|watercolor prints?|cancer survivors?|"
          r"weight loss|civil rights|recipes?|history of|biograph\w+|"
          r"interviews with|historical retrospective|scien(?:ce|tific) (?:research|publication)|"
          r"covers (?:the news|local news)|cook(?:ing|book)|"
          r"(?:record|hear|publish|listen to) (?:the )?(?:life stor\w+|testimon(?:y|ies)))\b"),
    ),
    (
        "public_art_or_exhibition",
        ("art/", "design/", "photography/", "crafts/"),
        p(r"\b(?:studio exhibition|art exhibition|solo exhibition|group exhibition|"
          r"museum exhibit|public mural|mural painting|art installation|gallery show|"
          r"gallery exhibition|photography exhibition|photographic exhibit|"
          r"art residency|artist residency|oil painting series|sculpture installation)\b"),
        p(r"\b(?:sculpt\w*|paint\w*|exhibit\w*|artists?|gallery|"
          r"texture|portrait|stencil|printing|watercolor|surface|"
          r"public (?:access|building)|fund[s ]|material\w*|wood|"
          r"rent(?:al)?|install\w*|studio|curat\w*|commission)\b"),
    ),
    (
        "specialty_consumer_item",
        ("technology/", "design/", "fashion/", "crafts/", "art/"),
        p(r"\b(?:headphones|earbuds|sunglasses|fountain pen|dress shirts|denim jeans|"
          r"shirts?|reusable bags?|backpacks?|sports bras?|wristwatches?|"
          r"convertible bags?|phone cases?|cell phone cases?|"
          r"leather wallets?|socks|posters?|handbags?|"
          r"stationery|jewel(?:l)?ery|earrings|necklace|bracelets|"
          r"ceramic mugs?|ink pens?|stamps|stencil packs?|ceramic bowls?|"
          r"handmade soap|candle(?:s)?|notebooks?|"
          r"dish racks?|kitchen knives|coffee machines?|camping chairs?|"
          r"solar charger|drinking bottles?|coffee grinders?|bicycle fenders?)\b"),
        p(r"\b(?:hand[ -]made|hand[ -]crafted|custom[ -]made|3D[ -]print\w*|"
          r"cotton|linen|leather|stainless steel|silver|low profile|"
          r"wool|carbon fiber|nylon|recycl\w*|aluminum|fabric|"
          r"wallet|wooden|copper|silicone|sizing|decorat\w*|"
          r"embroider\w*|stitch\w*|handcrafted|everyday carry|"
          r"usb|battery|Bluetooth|foldable|windproof|waterproof|"
          r"screen[ -]print\w*|wax|laser[ -]cut|wood material|"
          r"folds into|patented|durable|washable|titanium|bamboo)\b"),
    ),
]


def exclusion(title, pitch, category):
    c = category or ""
    if len(pitch) < 30 or CORE.search(title + " " + pitch) or MIXED_BUNDLE.search(title + " " + pitch):
        return None, "protected format or limited original text"
    if re.search(r"\b(?:gaming|games?|gameplay|playtest|atlas|maps?|board[ -]?games?|"
                 r"miniatures?|dice|playing cards|digital tools for storytellers)\b", title + " " + pitch, re.I):
        return None, "possible optional game or mapping component"
    for label, prefixes, product, process in RULES:
        if not c.startswith(prefixes):
            continue
        for m in product.finditer(pitch):
            for d in process.finditer(pitch):
                if m.start() < d.end() and d.start() < m.end():
                    continue
                if abs(m.start()-d.start()) <= 105:
                    return f"E:premise_{label}", f"{m.group()} | {d.group()}"
    return None, "funded deliverable not determined by the applied rules"
