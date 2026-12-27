"""Resolve specific garments and food using original composition and deliverable."""
from review_genre_specific_deliverables import clean
from review_direct_software_execution import HOLD, rx
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE

LIMIT=rx(r"\b(?:role[ -]?play\w*|rpg|game(?:s|play)?|gaming|cartograph\w*|"
         r"maps?|companion sourcebook|interactive|gamebook|"
         r"fiction|worldbuilding|quests?|dice|toy|collection of accessories|"
         r"(?:inspired by|based on) (?:a|the|one) (?:book|movie|film|game)|"
         r"cosplay|LARP|film costumes?|halloween costumes?|battle|medieval reenactment)\b")

RULES=(
 ("non_game_apparel",("fashion/","crafts/","design/graphic design","design/product design"),
  rx(r"\b(?:hoodies?|t[ -]shirts?|tee shirts?|socks?|leggings?|"
     r"waterproof jackets?|raincoats?|cycling jerseys?|sweatshirts?|"
     r"denim jeans|wallets?|sunglasses|wristwatches?|"
     r"walking boots|leather goods|canvas shoes|sneakers?|"
     r"silk ties?|neckwear|scarves|headbands?|knitwear|hats?|"
     r"beanies?|costume jewelry|necklaces?|bracelets?|earrings?)\b"),
  rx(r"\b(?:waterproof|breathable|moisture[ -]wicking|workwear|"
     r"upcycl\w*|organic materials?|made from|offer\w* (?:\w+ ){0,3}sizes|"
     r"printed in \w+|hand[ -]printed|made to order|machine washable|"
     r"tanning|full[ -]grain leather|tann\w* leather|stitch\w*|"
     r"sew\w*|dyed|seam\w*|embroider\w*|"
     r"durability|fabric|cotton|polyester|denim|wool|silk|knitting|"
     r"water[ -]resistant|real gold|sterling silver|gemstones|titanium|"
     r"screen[ -]print\w*|ready to wear|streetwear|wear|unisex|"
     r"apparel|clothes|clothing|dress clothes|running|jogging|exercise)\b")),
 ("specified_food_and_drink",("food/","crafts/"),
  rx(r"\b(?:pickles?|ketchup|sauces?|marinades?|spices|pepper\w*|"
     r"beverages?|smoothies?|juices?|jam|marmalade|chutneys?|fermentation kits?|"
     r"herbal teas?|ice cream|gelato|chocolate|truffles?|candy|"
     r"energy bars?|protein bars?|kombucha|cold brew|coffee beans?|"
     r"sourdough|pastries?|cookies?|breads?|bottled drinks?|"
     r"fresh produce|honey|yogurt|yoghurt|waffles?|cakes?|tacos?|"
     r"pickled vegetables|granola|fruit snacks?|meat snacks?|craft beers?)\b"),
  rx(r"\b(?:flavo[u]?rs?|ingredients?|recipes?|bottled|"
     r"hand[ -]made|organic|made with|free of|chemical[ -]free|"
     r"certified vegan|gluten[ -]free|dairy[ -]free|raw|"
     r"plant[ -]based|locally sourced|freshly (?:harvested|made|picked|baked)|"
     r"pickled|pasteuri[sz]\w*|ferment\w*|kilns?|fresh vegetables|"
     r"fresh fruits?|natural sugar|packaging|non[ -]gmo|vegetarian|"
     r"cacao|dairy|coconut|olive oil|high fiber|no added sugar|"
     r"creamy|hard candy|roasted|ground beans|whole grains?|"
     r"maple syrup|raw milk|sea salt|dark chocolate|fermented)\b"))
)


def rule(title,pitch,category):
    title,pitch=clean(title),clean(pitch)
    combined=title+" "+pitch
    if len(pitch)<37 or any(p.search(combined) for p in (HOLD,MIXED_BUNDLE,CORE,LIMIT)):
        return None,None
    for name,prefix,product,spec in RULES:
        if category and category.startswith(prefix):
            equipment=product.search(pitch) or product.search(title)
            feature=spec.search(pitch)
            if equipment and feature and equipment.group().lower()!=feature.group().lower():
                return f"E:creator_specifies_{name}",f"{equipment.group()} | {feature.group()}"
    return None,None
