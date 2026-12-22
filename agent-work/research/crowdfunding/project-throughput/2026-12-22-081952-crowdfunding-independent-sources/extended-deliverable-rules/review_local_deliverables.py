"""Recognize explicit hospitality, stage and apparel campaigns in unresolved Kickstarter pitches."""
import re

import review_join
from review_csv import AMBIGUOUS, PROTECT, MIXED_BUNDLE, WIDE_GUARD


def pattern(value):
    return re.compile(value, re.I)


RULES = [
    (
        "restaurant_service", {"food"},
        pattern(r"\b(?:restaurant|café|cafe|bakery|food truck|coffee shop|pizzeria|pop-up kitchen|brewpub)\b"),
        pattern(r"\b(?:freshly baked|menu|daily specials|lunch|dinner|takeaway|baking|breads?|pastries|sandwiches|espresso|pizza|baristas?|tacos|brewing|barbecue|vegan dishes|serving customers|serving up)\b"),
        pattern(r"\b(?:open(?:ing)?|build(?:ing)?|launch(?:ing)?|renovat(?:e|ing|ion)|equip(?:ping)?|food truck|brick[ -]and[ -]mortar|relocat\w*|commercial kitchen|maintain|start(?:ing)?)\b"),
    ),
    (
        "staged_performance", {"theater", "dance", "music"},
        pattern(r"\b(?:stage|premiere|present|perform|produce|tour|fund|mount|creating|bringing|rehearsing)\w*\b"),
        pattern(r"\b(?:playwrights?|theater|theatre|dance compan\w*|dance performance|dancers?|musical theatre|musical theater|opera compan\w*|live musical|concert hall|actors?|choreograph\w*)\b"),
        pattern(r"\b(?:rehearsals?|tickets?|choreograph\w*|cast|playwrights?|live audience|actors?|staged|stage performance|live performance|premier\w*|venue|theatre festivals?|theater festivals?|the cast)\b"),
    ),
    (
        "clothing_manufacture", {"design", "fashion", "crafts"},
        pattern(r"\b(?:t[- ]shirts?|hoodies?|outerwear|sweatshirts?|sportswear|socks|underwear|swimwear|jeans|dresses|sweaters|sports bras?|rain jackets?)\b"),
        pattern(r"\b(?:cotton|fabric|polyester|hemp|denim|wool|nylon|seams|sizing|screenprint\w*|screen print\w*|merino|bamboo fibers?|embroider\w*|breathable|waterproof|sustainable clothing)\b"),
        pattern(r"\b(?:manufactur\w*|our\s+(?:brand|new|line|first)|producing|production|designed|clothing line|wear|collection|handmade|hand[ -]printed|tailor\w*|made from)\b"),
    ),
    (
        "explicit_non_english_media", {"publishing", "comics", "film & video", "theater", "music", "art"},
        pattern(r"\b(?:film documentaire|court[ -]métrage|long[ -]métrage|recueil de poèmes|album de musique|bande dessinée|cortometraje|largometraje|película documental|libro de poes[ií]a|disco de m[uú]sica|livro de poesias?|curta[ -]metragem|longa[ -]metragem|cortometraggio|lungometraggio|Dokumentarfilm|Kurzfilm|Gedichtband)\b"),
        pattern(r"\b(?:tournage|acteur|acteurs|réalis\w*|édition|publier|publicaci[oó]n|rodaje|grabaci[oó]n|rodar|filmaci[oó]n|distribuci[oó]n|actores|musicien\w*|produção|gravaç\w*|regista|riprese|Schauspiel\w*|dreh\w*|Regie)\b"),
        pattern(r"\b(?:pour|notre|nos|création|produire|para|nuestro|nuestra|queremos|nuestra|realizar|producir|documental|realizz\w*|pubblic\w*|unser\w*|Kinofilm|fertig\w*|Produktion)\b"),
    ),
]


def exclude_local(title, blurb, category):
    if len(blurb) < 38 or len(re.findall(r"[^\W\d_]+", blurb)) < 8:
        return None, "Insufficient creator text"
    combined = title + " " + blurb
    if any(regex.search(combined) for regex in (AMBIGUOUS, PROTECT, MIXED_BUNDLE, WIDE_GUARD)):
        return None, "Possible RPG, cartography or mixed deliverable"
    root = (category or "").split("/", 1)[0]
    for name, categories, product, detail, operation in RULES:
        if root not in categories:
            continue
        if (what := product.search(blurb)) and (how := detail.search(blurb)) and (act := operation.search(blurb)):
            return f"E:explicit_{name}", "; ".join(match.group() for match in (what, how, act))
    return None, "No positive product plus concrete detail and activity"


if __name__ == "__main__":
    review_join.exclusion = exclude_local
    review_join.main()