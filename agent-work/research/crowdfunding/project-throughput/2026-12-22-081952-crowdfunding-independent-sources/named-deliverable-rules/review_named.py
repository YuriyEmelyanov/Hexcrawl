"""Add specific product evidence from author title and pitch in archived native joins."""
import re

import review_join
from review_csv import AMBIGUOUS, PROTECT, MIXED_BUNDLE, WIDE_GUARD


def pattern(text):
    return re.compile(text, re.I)


RULES = [
    (
        'screen_production', {'film & video', 'journalism', 'art', 'theater', 'comics'},
        pattern(r'\b(?:short film|feature film|drama film|documentary|independent film|film project|student film|film festival|web[ -]series|TV series|TV pilot|cinema film|motion picture|movie|stop[ -]motion film)\b'),
        pattern(r'\b(?:cast|actors?|actress|director|cinematograph\w*|shooting|film\w*|filmmaker|scene\w*|production|screenplay|animation|(?:series|episode|story|pilot)\s+(?:about|follows?|of|for)|starring|broadcast|character\s+drama|television|post[ -]production)\b'),
    ),
    (
        'printed_narrative', {'publishing', 'comics', 'art'},
        pattern(r'\b(?:novel|poetry collection|short story collection|autobiography|memoir|poetry book|picture book|children[’\x27]s book|travelogue|graphic novel|comic book|webcomic|cookbook)\b'),
        pattern(r'\b(?:novel\w*|readers?|writ(?:e|ing|ten|er)|print\w*|publicat\w*|publish\w*|poems?|poetry|recipes?|children|pages?|book\w*|paperback|hardcover|anthology|read(?:ing|s)?|stories|written|illustrat\w*)\b'),
    ),
    (
        'music_release', {'music', 'art', 'film & video'},
        pattern(r'\b(?:debut album|[a-z]+ album|[a-z]+ EP|full[ -]length album|recording album|debut record|vinyl album|music video|concert series|choir tour)\b'),
        pattern(r'\b(?:record\w*|songs?|band|symphony|mastering|musicians?|music|studio|release|concert|touring|vocals?|guitar|acoustic|LP|vinyl|press[ -]ing)\b'),
    ),
    (
        'app_for_specified_market', {'technology', 'journalism', 'design', 'food', 'publishing', 'fashion', 'film & video'},
        pattern(r'\b(?:app|website|portal|web service|mobile platform|online marketplace|mobile application|Android app|iPhone app|iOS app|web platform|WordPress plugin)\b'),
        pattern(r'\b(?:car parking|parking|grocery|coupons?|school attendance|local businesses|credit cards?|food delivery|restaurants?|budgeting|financial literacy|accounting|landlords?|real estate|dating|storefronts?|public transit|insurance quotes|job seekers|flights?|childcare|daycare|freelancers?|furniture|business directory|dentists?|employment|job hunting|physical fitness|gardening|medical records|healthcare|fitness|blood pressure|habit tracker|laundry|vet appointments?|tax returns?|lost pets|recipes|ecommerce|online learning|job board|home automation|home security|cooking|salons?|city services|grants)\b'),
    ),
    (
        'consumer_object', {'technology', 'design', 'fashion', 'crafts', 'art', 'food', 'photography'},
        pattern(r'\b(?:tent|camping stove|toothbrush|phone holder|cell phone case|phone case|bicycle|bike lock|stroller|surfboard|skateboard|glasses|umbrella|backpack|fountain pen|coffee mug|wristwatch|jacket|hoodie|kitchen knife|sunglasses|portable charger|coffee maker|coffee grinder|camera lens|drinking bottle|water bottle|running shoes|flip flops|earrings|necklace|bracelet|portable speaker|keychain|planter|yoga mat|bottle opener|lunchbox|wallet)\b'),
        pattern(r'\b(?:hand[ -]?(?:made|crafted)|eco[ -]?friendly|patent\w*|designed|engineer\w*|build\w*|buil[dt]|outdoors?|accessor\w*|silicone|rubber|stainless steel|recycled|reusable|leather|fold\w*|charges?|cable|device|crochet\w*|knit\w*|heating|handles?|alumin\w*|battery|durable|kitchen|bicycle|holds?|lenses|portable|fabrics?|recharge\w*|seat|wheels?|containers?|wear|makeup|make[ -]up|beads)\b'),
    ),
]


def exclude_named(title, blurb, category):
    if len(title) < 3 or len(blurb) < 28 or len(re.findall(r"[^\W\d_]+", blurb)) < 6:
        return None, "Short or empty pitch"
    combined = title + " " + blurb
    if any(regex.search(combined) for regex in (AMBIGUOUS, PROTECT, MIXED_BUNDLE, WIDE_GUARD)):
        return None, "Possible game, role-playing, mapping or bundled formats"
    root = (category or "").split("/", 1)[0]
    for name, categories, stated_type, purpose in RULES:
        if root in categories and (product := stated_type.search(title)) and (detail := purpose.search(blurb)):
            return f"E:named_{name}", f"title: {product.group()}, description: {detail.group()}"
    return None, "Insufficient joint title and product-purpose evidence"


if __name__ == "__main__":
    review_join.exclusion = exclude_named
    review_join.main()