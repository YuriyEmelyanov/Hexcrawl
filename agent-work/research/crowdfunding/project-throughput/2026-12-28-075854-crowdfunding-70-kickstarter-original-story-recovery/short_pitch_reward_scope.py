"""Resolve a short creator pitch only when its named funded product is repeated in a specific pledge."""
import re
import unicodedata

def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKD",text.casefold()) if not unicodedata.combining(c)).replace("’","'")


def pattern(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)


CONFLICT=pattern(r"ttrpg\w*|table[ -]?top|role[ -]?play\w*|rpg\w*|hex\w*|point.?crawl|maps?|"
                 r"cartograph\w*|terrains?|miniatures?|modular dungeons?|board games?|card game|gamebook|"
                 r"dungeons? (?:&|and) dragons|d[&n]d|sourcebook|game aids?|game rules?|roleplaying materials|"
                 r"grand campaign setting|playable adventures?|worldbuilding tool|interactive adventure|"
                 r"playtests?|game software|miniature sets?|character creation toolkit")
REWARD_CONFLICT=pattern(r"does not (?:include|contain)|not included|without any|exclude[sd]?|optional purchase|"
                        r"unavailable|est(?:imated)? item pending|you (?:may|might) receive")

DELIVERABLES={
    "read_a_print_edition_or_fixed_periodical": (
        r"printed novel|paperback novel|literary magazine|graphic novel|poetry collection|"
        r"torah commentary|anthology of (?:short )?stories|photography book|illustrated (?:\d+ page )?book|"
        r"lookbook|comic book|limited edition covers",
        r"paperbacks?|hardcovers?|softcovers?|hardbacks?|physical cop(?:y|ies)|print cop(?:y|ies)|"
        r"printed (?:book|magazine|edition)|pdf copy of the book|"
        r"physical issue|novel in print|print editi\w*|books? signed|copies of the (?:anthology|zine|magazine|novel)|"
        r"issue\s*(?:#|no\.? )?\d+|paperback book|commentary (?:in print|ebook)",
    ),
    "operate_a_named_consumer_device": (
        r"usb[ -]?[34c](?: cable|s)?|braided cables?|washing machine(?: microplastic)? filter|"
        r"lo[ -]fi smart display|retro display|dishwasher filter|handheld (?:radio|vacuum)|"
        r"space satellite kit|standing desk|smart(?:phone)? projector|film scanner|bluetooth earphones",
        r"usb[ -]?[34c](?: cable|s)?|filter (?:unit|washing|system)|microplastics? filter|"
        r"tidbyt|display (?:unit|device|kit)|satellite kit|wash(?:ing|er)(?: machine)? filter|"
        r"replacement filter|pack of \d+ cables?|one cable|two cables|filtration unit|film scanner|standing desk|"
        r"display frame|power adapter|camera scanner",
    ),
    "wear_specific_physical_apparel": (
        r"hiking pants|sunglasses|privacy eyewear|panty line|underwear|running socks|tactical jackets?|"
        r"enamel pins?|lapel pins?|embroidered patches?",
        r"sizes? (?:xxs|xs|s|m|l|xl|xxl|xxxl|[0-9]{1,2})|select (?:a|your) size|"
        r"pairs? of (?:sunglasses|eyewear|pants|panties|underwear|socks|glasses)|"
        r"enamel pins?|hard enamel|pins? set|lapel pins?|embroidered patches?|pant(?:s|ies)|"
        r"underwear|sunglasses|eyewear|clothing size|cotton|nylon|frames?",
    ),
    "fixed_model_toy_or_physical_household_play_item": (
        r"vinyl art toy|fully articulated action figures?|magnetic pillow fort|action figures?|"
        r"paper toys?|folding origami kit|foam cushions?",
        r"vinyl (?:toy|figure|collectible)|1:12|inches tall|action figure|toy in|art toy|"
        r"interchangeable (?:heads|hands)|pillow fort|magnetic (?:foam|pieces|panel)|"
        r"cushions?|paper toy|diy origami|build your own fort",
    ),
    "watch_a_named_recorded_or_staged_piece": (
        r"feature film|independent film|short film|new musical|cabaret show|film premiere|"
        r"final performance|documentary|des emissions de divertissement sur youtube",
        r"streaming (?:link|copy)|film (?:download|copy|screening)|dvd|blu[ -]ray|"
        r"screening|premiere|film credits|streaming of the film|recorded (?:show|performance)|"
        r"theater tickets?|orchestra seats?|digital admission|youtube|projections?",
    )
}
DELIVERABLES={r:(pattern(a),pattern(b)) for r,(a,b) in DELIVERABLES.items()}
PRODUCT_REWARD=pattern(r"includes?|cop(?:y|ies)|receive|ships?|shipping|pack(?:age)?|"
                       r"physical|signed|a set of|yours|purchase|one|your|limited edition|"
                       r"pair of|hardcover|paperback|livraison|num[ée]riqu\w*")

def short_pitch_reward_verdict(row):
    title=normalized(row["title"])
    pitch=normalized(row.get("blurb") or "")
    if len(pitch)<20 or len(row.get("story") or "")>1000:
        return None
    rewards=[normalized(reward) for reward in row.get("rewards",[]) if len(reward)>25]
    if CONFLICT.search(" ".join((title,pitch,*rewards))):
        return None
    hits=[]
    for reason,(named,delivered) in DELIVERABLES.items():
        name=named.search(title+" "+pitch)
        if not name:
            continue
        tiers=[(i,reward,delivered.search(reward)) for i,reward in enumerate(rewards,1)
               if not REWARD_CONFLICT.search(reward) and PRODUCT_REWARD.search(reward)]
        match=next((d for d in tiers if d[-1]),None)
        if match:
            i, reward, item=match
            hits.append({"rule":"archived_pitch_and_exact_pledge_"+reason,
                 "offer_evidence":name.group(),"reward_evidence":item.group(),
                 "reward_text_window":re.sub(r"https?://[^\s]+","[source omitted]",reward[max(0,item.start()-60):item.end()+60]),
                 "reward_locator":"Creator pledge description, position in retained public descriptions",
                 "reward_nonempty_position":i,
                 "evidence_terms":[name.group(),item.group()]})
    return hits[0] if len(hits)==1 else None
