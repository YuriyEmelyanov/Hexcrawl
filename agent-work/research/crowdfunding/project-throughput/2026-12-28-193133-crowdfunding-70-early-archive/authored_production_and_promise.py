"""Resolve specific creator-stated outputs when the pledge supplies the same output."""
from positive_scope_formats import norm, words

MIXED = words(
    r"rpg[s]?|role.play\w*|table.?top|dungeons? (?:&|and) dragons?|dnd|d&d|"
    r"hex\w*|game.?master|wilderness exploration|world.?build\w*|"
    r"map editor|map generator|maps? and rules|rulebook|campaign setting|"
    r"choose your own adventure|interactive (?:book|story|comic|film)|"
    r"video game|board game|card game|miniatures?|playtest\w*|"
    r"relaunch\w*|a second kickstarter|our previous (?:kickstarter|campaign)|"
    r"includes? (?:the |our |a |an )?(?:full |new )?(?:game|adventure module)"
)
QUANTITY_OR_DELIVERY = words(
    r"receiv\w*|includes?|(?:one|two|three|four|five|a) (?:copy|set|pair|unit|pack)|"
    r"(?:get|order|buy|download) (?:a|the|one|your)|yours? (?:to keep|in|will)|"
    r"(?:one|two|three|1|2) (?:x |× )?|copy of|edition of|own (?:copy|set)"
)
SIDE_OFFER = words(r"also (?:fund|produce|make|include|buy)|(?:game|world) soundtrack|campaign add.on")
CONCRETE = [
    ("coffee_brewing_tool", r"french press|coffee grinder|espresso maker|coffee brewer|pour.over dripper|coffee roasting machine",
     r"ground coffee|coffee grounds|brew\w*|grind settings?|water temperature|plung\w*|extraction|roast\w*"),
    ("personal_timepiece", r"wristwatch(?:es)?|timepieces?|calendar watches?|wooden watches?|analog watches?|wall clocks?|alarm clocks?",
     r"watch movement|watch face|watch dial|quartz|chronograph|wrist strap|hour hand|minute hand|mechanical movement|sapphire crystal"),
    ("printed_wall_art", r"art prints?|digital art prints?|silkscreen prints?|screenprinted posters?|poster series|letterpress posters?|lithographs?",
     r"print edition|pigment ink|fine art paper|paper stock|print runs?|archival paper|letterpress|silkscreen|screen.print\w*|framing"),
    ("printed_wall_calendar", r"wall calendars?|desk calendars?|paper calendars?|printed calendars?|12.month calendars?",
     r"(?:twelve|12) months|each month|calendar months|staple.bound|wall hanging|calendar pages|paper stock|printed on"),
    ("stationery_notebook", r"notebooks?|sketchbooks?|writing journals?|stationery sets?|lined journals?",
     r"unlined pages|blank pages|lined pages|paper stock|page count|book binding|stitched binding|saddle.stitched|fountain pen|writing paper"),
    ("cast_or_printed_display_art", r"enamel pins?|lapel pins?|art figurines?|resin sculptures?|art sculptures?|challenge coins?",
     r"enamel colors?|metal plat\w*|die.cast|metal finish|resin cast\w*|signed and numbered|sculpted|bronze|antique finish|pin backs?"),
    ("camera_or_optics_hardware", r"camera mounts?|camera straps?|camera rigs?|camera cases?|lens mounts?|dslr rigs?|camera sliders?|camera drones?",
     r"focal length|mounting points?|motion control|quick release|tripod|camera body|lens cap|adapters?|shutter|image sensor"),
    ("bicycle_component", r"cycle lights?|bicycle racks?|bicycle mounts?|bicycle locks?|bike locks?|bicycle saddles?|bike saddles?|bicycle helmets?|bike helmets?|pedal sets?",
     r"frame mount|seat post|bike frame|wheel|lumen\w*|bicycle frame|helmet shell|safety light|rear rack|handlebars?|cycling"),
    ("fabricated_sport_equipment", r"skate sharpeners?|longboard decks?|skateboards?|ski poles?|ski goggles?|sports jerseys?|climbing harness(?:es)?",
     r"skate blades?|hockey skates?|grinding wheel|skate wheels?|plywood|deck flex|goggle lenses|binding|adjustable straps?|fabric"),
    ("cooked_consumables", r"hot sauce|coffee beans?|chocolate bars?|boxes of chocolate|artisan cheese|tea blends?|honey jars?|honey sampler|food spice blends?",
     r"roast\w*|brew\w*|ingredients|a batch of|recipe|liquid ounces|spice blend|chocolate makers?|cocoa|tasting notes|net weight"),
    ("printed_nonfiction_specialty", r"photography books?|cookbooks?|poetry collections?|poetry books?|volumes? of poetry|nonfiction memoirs?|family memoirs?",
     r"recipes?|poems?|chapters?|manuscript|printed edition|hardback|hardcover|paperback|print run|isbn|proofread\w*"),
    ("instrument_or_studio_tool", r"effects pedals?|guitar pedals?|guitar strings?|synthesizers?|microphone stands?|microphone mounts?|guitar amplifiers?|trombone mouthpieces?",
     r"guitar signal|audio signal|sound levels?|amplification|preamp|oscillator|synth engine|signal path|instrument cable|guitar pickups?"),
    ("named_non_interactive_documentary", r"documentary (?:film|feature|short|series)|short documentary|feature length documentary",
     r"film crew|principal photography|color grading|cinematograph\w*|post.production|film festival|original footage|interviews"),
]
FAMILIES = [(name, words(subject), words(use)) for name, subject, use in CONCRETE]


def decide(row):
    title, pitch, story = (norm(row.get(key) or "") for key in ("title", "blurb", "story"))
    rewards = [norm(reward) for reward in row.get("rewards", []) if reward]
    if len(story) < 225 or not rewards:
        return None
    alternates = [norm(alt) for key in ("alternate_blurbs", "alternate_topic_texts", "alternate_reward_texts")
                  for alt in (row.get(key) or []) if alt]
    primary = " ".join((title, pitch, story, *rewards, *alternates))
    if MIXED.search(primary):
        return None
    first = " ".join((title, pitch))
    found = []
    for name, obj, behavior in FAMILIES:
        subject = obj.search(first)
        early = obj.search(story[:1200])
        operation = behavior.search(story)
        if not (subject and early and operation):
            continue
        pledge = None
        for reward in rewards:
            match = obj.search(reward)
            if not match or SIDE_OFFER.search(reward):
                continue
            prefix = reward[max(0, match.start() - 48):match.start()]
            triggers = list(QUANTITY_OR_DELIVERY.finditer(prefix))
            if triggers and len(prefix) - triggers[-1].end() <= 28 and not any(
                separator in prefix[triggers[-1].end():] for separator in ".;!?"
            ):
                pledge = reward
                break
        if pledge:
            found.append({
                "rule": "original_same_product_in_pitch_and_pledge_" + name,
                "verdict": "excluded",
                "scope_evidence": {
                    "title_or_pitch_product": subject.group(),
                    "creator_story_product": early.group(),
                    "documented_use_or_production": operation.group(),
                    "original_reward_scope": pledge[:300],
                },
            })
    return found[0] if len(found) == 1 else None
