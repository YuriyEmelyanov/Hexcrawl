"""Generate review tranches from explicit offers, supported by source labels."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys

ROOT=Path(__file__).parent

# Categories only corroborate the specific deliverable text. These rules
# neither mark unexamined descriptions as negatives nor reject a category
# across the board. The review queue retains conflicting thematic signals.
HOLD = re.compile(
    r"(?<!\w)(?:ttrpg|rpg\w*|dnd|d20|d&d|jdr|rol\w* playing|role.?play\w*|table.?top|wargam\w*|"
    r"hex\w*|map\w*|dice|decks?|cards?|cardstock|kartens?piel|dungeons?|donjons?|quests?|scenarios?|"
    r"fantas\w*|creatures?|monsters?|game\w*|gaming|jeux?|puzzles?|fighting|skirmish|wargam\w*|"
    r"terrain|print.and.play|worldbuilding|sandbox|adventur\w*|miniatures?|figurines?|resin prints?|stls?|"
    r"tokens?|stretch goals?|add.ons?|zines?|rule\w*|bundle\w*|licensed|official adaptation|expansion|"
    r"relaunch\w*|retry|remake|reboot|second launch|second chance|previous project|refund\w*|cance?lled|canceled)(?!\w)", re.I
)

RULES = [
    ("Existing city venue, food and drink premises",
     r"^(?:Food|Drink|Restaurants|Spaces|Art|Technology|Small Batch|Food Trucks|Public Art|Community)$",
     r"\b(?:our|my|a|the|new|community|local|craft|brick.and.mortar|neighborhood) (?:first |own |new |local |community |brick.and.mortar |vegan )?(?:food truck|café|coffee shop|tea shop|deli|breakfast shop|craft brewery|microbrewery|tap room|gastropub|burger shop|pizza shop|mobile bakery|small bakery|wine bar|wine shop|chocolate shop|beauty salon|hair salon|tattoo studio|pottery studio)\b",
     r"\b(?:open\w*|liv\w*|start\w*|fund\w*|launch\w*|build\w*|renovat\w*|permit\w*|street|kitchen|retail|market|location|chef|expansion|community|city|pop.up|county|business)\b"),
    ("Physical retail packaging and food products",
     r"^(?:Food|Small Batch|Vegan|Drinks|Drink|Product Design|Crafts|Farms|Accessories|Restaurants|Technology|Drinkware)$",
     r"\b(?:beeswax wraps?|bottled kombucha|craft kombucha|cold brew|coffee concentrate|small.batch coffee|hot sauce|dark chocolate|fruit preserves?|olive oil|balsamic vinegar|organic granola|vegan dessert|chocolate truffles|specialty tea|gluten.free flour|rice noodles|protein bars?|cookie dough|tomato sauce|craft beer|hot chocolate|cheese maker|juicer)\b",
     r"\b(?:blend\w*|brew\w*|artisana\w*|brand|recipes?|small.batch|packag\w*|fla[vw]ou?r\w*|food|small farm|grow\w*|jar|drinks?|ingredients?|bottled|premium|organic|natural|sustainable|ferment\w*|produce|chocolat\w*|manufacturer|quality|cooking|kitchen)\b"),
    ("Book of nonfiction for family, cooking, health or career",
     r"^(?:Nonfiction|Publishing|Academic|Children.s Books|Print|Periodicals|Journalism|Food|Narrative|Art Books)$",
     r"\b(?:read (?:this|my|our) (?:family|personal|childhood) story|recipe collection|memoir (?:about|of|by)|memoirs? (?:from|about) my|(?:a|the) (?:comprehensive |full |practical |illustrated )?guide (?:to|for) (?:parenting|brain health|homeschooling|public speaking|new parents|pregnancy|raising children|woodworking|sewing|hair care|health and fitness|the unemployed|personal finance|starting a business|local history|plant identification)|(?:book|story) (?:about|on) (?:the author.s|my|her|his) (?:own |personal )?(?:childhood|cancer|foster care|military service|recovery|depression|parenting|experience raising|recovery from|battle with cancer))\b",
     r"\b(?:book|guide|story|non.fiction|memoir|autobiograph\w*|author|print|press|publish\w*|editi\w*|recipes|e.book)\b"),
    ("Visual book whose subject and format are separately named",
     r"^(?:Art Books|Art|Illustration|Graphic Design|Painting|Photobooks|Photography|Crafts|Children.s Books|Nonfiction|Publishing)$",
     r"\b(?:picture book|art book|coffee.table book|photobook|photography book|colouring book|coloring book|albo illustrato|album illustré|libro ilustrado|livre illustré)\b",
     r"\b(?:animals?|gardens?|garden\w*|city life|watercolo[u]?rs?|oil paintings|paintings?|artist|photograph\w*|modern art|fine art|artwork|architecture|volcano\w*|wildlife|fashion|family|babies|toddler|school|our children|photography|calm|relax|portraits?|dogs?|cats?|birds?|pigeons?|mandalas?)\b"),
    ("Specialized everyday personal software",
     r"^(?:Apps|Software|Technology|Web|Journalism|Food|Publishing|Design)$",
     r"\b(?:iOS|Android|mobile app|phone app|smartphone app|(?:mobile|tablet) application|website|online marketplace|software|an app|the app|app for)\b",
     r"\b(?:appointments?|park\w* spaces|prescriptions?|hearing aids?|workout\w*|fitness routine|police reports|tax returns|accounting|bookkeeping|baby (?:monitor|feeding|tracker)|menstrual cycle|pregnan\w*|first aid|electric (?:bikes?|charging stations)|hotel (?:rooms?|bookings?|reservations?)|new jobs|job seekers|job postings|pet owners|dog walk\w*|breastfeed\w*|real estate|landlords?|tenants?|social network|dating app|restaurant (?:bookings?|reviews?|reservations?)|medical records|caregiver\w*|local business\w*|dentists?|diabet\w*|blood pressure|blood tests?)\b"),
    ("Theatrical or event production with explicitly named format",
     r"^(?:Experimental|Festivals|Performance Art|Public Art|Theater|Dance|Plays|Musical|Comedy|Music|Classical Music|Drama|Film & Video|Shorts|Events|Documentary|Webseries|Narrative|Live Games)$",
     r"\b(?:stage production|dance performance|dance festival|spoken word performance|theater festival|theatre festival|film festival|chamber orchestra|drama series|documentary series|animated short|short film|concert tour|opera production|film premiere|horror film|comedy pilot|commercial shoot|concert series|one.woman show|one.man show|school musical|community theatre|theatrical production|youth theatre|youth theater|fiction podcast|radio drama|television series|comedy sitcom|stand.up comedy)\b",
     r"\b(?:film\w*|perform\w*|concert\w*|musical\w*|produc\w*|stag\w*|video\w*|perform\w*|music\w*|shoot\w*|audienc\w*|record\w*|festiv\w*|liv\w*|show\w*|playwright\w*|screen\w*|act\w*|cast|crew|arts|solo|recital\w*)\b"),
    ("Ordinary audio albums",
     r"^(?:Music|Indie Rock|Rock|Pop|Country & Folk|Hip-Hop|Jazz|Blues|Classical Music|Metal|Electronic Music|World Music|Faith|Audio|Punk|R&B|Gospel)$",
     r"\b(?:debut (?:album|ep|studio recording|CD)|first (?:album|ep|CD)|first full.length|full.length (?:album|CD)|new (?:album|ep|CD)|new music video|VINYL|ongoing music project|an (?:album|ep|CD)|studio album|second record|album recording|album release)\b",
     r"\b(?:album|audio|band|musici\w*|music|record\w*|songs?|tracks?|concert|guitar|studio|rhythm|rock|jazz|piano|drum\w*|choir|vocal|artist|singer\w*|cd|ep|LP)\b"),
    ("Native printed or physical textile deliverable",
     r"^(?:Fashion|Accessories|Apparel|Ready-to-wear|Footwear|Product Design|Crafts|Textiles|Jewelry|Art|DIY|Graphic Design|Printing|Design)$",
     r"\b(?:leather goods|textile goods|cotton shirts?|screen.print(?:ed|ing) (?:t.shirts?|totes?|posters?|prints?)|custom (?:shirts?|shoes|boots|jewelry|necklaces?|bags|sneakers?)|recycled cotton|waterproof jackets?|denim jeans|baby shirts?|baby clothes|hair extensions?|wedding dresses|printed tees|printed t.shirts?|tote bags?|running shoes|outerwear collection|custom fitted clothing|fashion line|apparel brand)\b",
     r"\b(?:brand|made|handmade|designed|manufactur\w*|crafted|make|wear|custom\w*|styles?|product\w*|premium|print\w*|collect\w*|fashion|launch\w*|business|company|factory|material\w*|cotton|denim|leather|fabrics?|recycled|design)\b"),
    ("Specific transport, hygiene or domestic devices",
     r"^(?:Gadgets|Hardware|Product Design|Technology|Design|DIY|Wearables|Accessories|Rides|Robots|Farms|Space Exploration)$",
     r"\b(?:baby monitor|smart thermostat|garage door opener|charging station|bicycle trailer|e.bike conversion|wheelchair cushions?|electric wheelchair|solar oven|tire pressure|respirator masks?|flashlight attachment|headlamp|garden irrigation|drip irrigation|electric scooter|solar panel|smart locks?|thermos bottle|smart smoke detector|water leak alarm|water filtration|smart alarm clock|tool box|ceramic tile|cutting boards?|storage containers?|shoe rack|luggage rack|standing desk|computer stand|cable organizer|portable speaker|home security camera|drone camera|fishing rod|tactical flashlight|home automation|LED lamps?|LED lights?)\b",
     r"\b(?:designed|built|produ\w*|manufact\w*|portable|prototype|new|launch\w*|construct\w*|recharge\w*|batter\w*|control\w*|wireless|adjust\w*|safety|wearable|patent|volt|solar|compatible|device|system|remote|compact|lightweight)\b"),
    ("Galleries, public art and cultural facilities",
     r"^(?:Public Art|Art|Painting|Sculpture|Ceramics|Photography|Photobooks|Places|Performances|Performance Art|Community|Spaces|Sculpture|Installation)$",
     r"\b(?:art gallery|photography exhibition|public art|oil paintings|sculpture park|open studios|art exhibition|solo show|art installation|community mural|large.scale mural|sculpture garden|photo exhibition|ceramics studio|pottery studio|raku kiln|art car (?:at|for) burning man|gallery shows?|screenprinting studio|urban murals?|ceramic sculptures?)\b",
     r"\b(?:exhib\w*|open\w*|mural\w*|paint\w*|ceramic\w*|potter\w*|gallery|studios?|design\w*|photograph\w*|open\w*|build\w*|artist\w*|fund\w*|commun\w*|artworks?|museum|poster\w*|kiln\w*|sculpt\w*|exposure|artist|metalworker\w*|festival\w*)\b"),
    ("Described known-purpose community and charity work",
     r"^(?:Community|Spaces|Projects|Education|Academic|Farms|Food|Nonfiction|Web|Public Art|Art|Journalism|Apps|World Music|Events|Documentary)$",
     r"\b(?:water wells?|clean water for|school library|food bank|little free library|animal rescue|homeless shelter|community garden|community food|women.s shelter|animal sanctuary|mobile health clinic|support homeless|children.s hospital|orphanage|food pantry|after.school program|youth mentorship|veterinary bills|school supplies|medical supplies|hearing loss charity)\b",
     r"\b(?:donat\w*|fund\w*|friends|charity|help\w*|provi\w*|educat\w*|animal\w*|care\w*|children|famil\w*|communit\w*|benefit|school|create|build|homeless|public|volunteer\w*)\b"),
]
RULES=[(label,re.compile(cat,re.I),re.compile(offer,re.I),re.compile(topic,re.I)) for label,cat,offer,topic in RULES]

def main():
    archive=Path(sys.argv[1])
    counts=Counter()
    for c in ("early","later"):
        with gzip.open(archive, "rt") as source, (ROOT/f"{c}-provisional.ndjson").open("w") as out:
            for line in source:
                row=json.loads(line)
                if (row["launch_utc"][:4]<="2018") != (c=="early"):
                    continue
                title,pitch,tag=row["title"],row["pitch"],row["subcategory"]
                if not title or not pitch or HOLD.search(title+" "+pitch):
                    continue
                for label,category,offer,topic in RULES:
                    if not category.fullmatch(tag.strip()):
                        continue
                    m=offer.search(pitch)
                    field="pitch"
                    context=title+" "+pitch[:m.start()]+pitch[m.end():] if m else ""
                    if not m:
                        m=offer.search(title)
                        field="title"
                        context=pitch
                    if m and topic.search(context):
                        counts[(c,label)] += 1
                        row.update(status="excluded_explicit_non_target_offer",rule=label,offer_locator=m.group(),offer_field=field)
                        print(json.dumps(row,ensure_ascii=True),file=out)
                        break
    print(json.dumps([[c,k,v] for (c,k),v in counts.most_common()],indent=2))

if __name__=="__main__":
    main()
