"""Conservatively classify recovered campaign offers and preserve uncertain records."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

RPG = re.compile(
    r"\b(?:hex(?:es|crawl\w*|agonal\w*|map\w*)?|ttrpg|rpgs?|d\s*&\s*d|dnd|"
    r"table[ -]?top|role[ -]?play\w*|gamemaster|game master|\w+spielroll\w*|rollenspiel|"
    r"jeu(?:x)? de r[ôo]les?|juego(?:s)? de rol|gioco di ruolo|"
    r"map(?:s|maker|making|ping)?|cartograph\w*|world[ -]?build\w*|dungeons?|"
    r"battle[- ]?maps?|regional maps?|campaign setting|sourcebooks?|"
    r"gamebook(?:s)?|choose your own adventure|print[ -](?:and[ -]|&[ -]?)play|"
    r"board[ -]?games?|miniatures?|encounter tables?|campaign guide|"
    r"scenario packs?|adventure supplements?|wilderness adventure|jeux de plateau|"
    r"we also (?:offer|include|make|deliver)|comes with (?:a game|a deck))\b", re.I
)

RULES = (
    ("screen_film", r"^(?:film & video)(?:/|$)", 
     r"\b(?:short film|feature film|documentary film|documentary feature|feature documentary|animated short|student film|"
     r"independent documentary|film project|film documentary|documentary about)\b",
     r"\b(?:filming|film shoot|cinema|screening|on location|post.production|cinematograph\w*|festival premiere|"
     r"on dvd|digital download of (?:the|our) film|director|cast and crew|film's credits)\b",
     "The author identifies a film as the funded deliverable and describes screen production or distribution."),
    ("music_recording", r"^(?:music)(?:/|$)",
     r"\b(?:debut album|full.length album|second album|new album|first album|new ep|debut ep|"
     r"record(?:ing)? (?:our|my|a) (?:first |new |second )?(?:album|record|ep)|"
     r"studio album|new record|first record)\b",
     r"\b(?:recording studio|studio time|vinyl|liner notes|guitar|record label|mastering|mixing|"
     r"songs?|compact disc|musicians?|cd copy|digital album|acoustic|vocals?)\b",
     "The funded offer is a music release with a specified recording, production or distribution element."),
    ("live_stage_production", r"^(?:theater|dance|art/performance art)(?:/|$)",
     r"\b(?:stage production|new musical|one.act play|premiere production|live performance|live theater|"
     r"play at the|theatre production|theatrical production|dance performance|performance at the|"
     r"staged reading|dance company|theatre company|theater company|dance production)\b",
     r"\b(?:rehears\w*|cast|choreograph\w*|venue|tickets?|stage|dancers?|opening night|audience|costumes|sets)\b",
     "The creator specifies a live stage deliverable with a performance occasion, team or production element."),
    ("fiction_publication", r"^(?:publishing|comics)(?:/|$)",
     r"\b(?:short stories|short.story collection|young adult novel|fantasy novel|fiction novel|"
     r"scifi novel|science[ -]fiction novel|graphic novel|comic book|comic series|children's picture book|"
     r"illustrated picture book|poetry (?:book|collection)|collection of poems|book of poems|historical novel)\b",
     r"\b(?:paperback|hardback|hardcover|printing|print run|bookstores?|edition|illustrator|"
     r"book cover|inked|lettering|signed (?:book|copy|copies)|e.book|illustrated|pages)\b",
     "The funded item is a positive, specified literary publication, with printed, digital or production details."),
    ("visual_art", r"^(?:art|photography|crafts)(?:/|$)",
     r"\b(?:photo book|photography book|fine art photography|photography exhibition|photography exhibit|"
     r"art exhibition|solo exhibition|screen.printed (?:art|poster)|limited edition prints?|"
     r"series of paintings|gallery exhibition|public art installation|screen.printed posters?|"
     r"fine art prints?|series of photographs|fine art sculpture|bronze sculpture)\b",
     r"\b(?:gallery|paper|ink|framing|large format|framed|portrait|edition|curator|photos|photographs|"
     r"paint(?:ings?)?|print(?:ed|ing)?|photograph(?:er|y)|materials|canvas)\b",
     "The creator identifies a visual art edition, physical artwork or exhibit with a material or presentation detail."),
    ("food_business", r"^(?:food)(?:/|$)",
     r"\b(?:food truck|coffee shop|chocolate shop|artisan bakery|food cart|coffee roaster|craft brewery|"
     r"working bakery|gourmet food truck|organic farm|farmers market|ice cream (?:shop|parlor)|"
     r"commercial kitchen|our restaurant|new restaurant|first restaurant)\b",
     r"\b(?:supply|bake\w*|bread|coffee beans?|coffee roasting|pastries|meals?|kitchen|"
     r"oven|dining|pizza|cuisine|cook\w*|opening|serve|sandwich\w*|tasting|ferment\w*)\b",
     "The funded food business or service is specified alongside the food, premises or preparation operation."),
    ("wearable_or_decorative_item", r"^(?:fashion|crafts|design|art)(?:/|$)",
     r"\b(?:enamel pins?|sterling silver pendants?|leather handbags?|leather wallets?|"
     r"screen.printed t.shirts?|handmade jewelry|handmade jewellery|silver jewelry|handmade shoes|"
     r"decorative lamps?|wooden pens?|soy candles?|beaded jewelry|stainless steel jewelry)\b",
     r"\b(?:wear|clothing|sterling|leather|stitch\w*|color\w*|colour\w*|cotton|"
     r"finish|metal|sewn|buckle|bead\w*|wax|pendant|printed shirt|ring size|closure)\b",
     "The funded physical fashion or decorative product is specified with a fabrication, material or garment detail."),
    ("audio_series", r"^(?:film & video|journalism|publishing|technology|music)(?:/|$)",
     r"\b(?:podcast|radio show|radio station|radio programme|audio documentary)\b",
     r"\b(?:episodes?|interviews?|audio recording|podcasting|listen\w*|microphones?|broadcast\w*|recording gear)\b",
     "The funded project is audio programming described by its episode, recording or broadcast format."),
    ("french_publication_or_film", r"^(?:publishing|comics|film & video|photography|music)(?:/|$)",
     r"\b(?:court[ -]métrage|long[ -]métrage|film documentaire|roman graphique|album de bande dessinée|"
     r"recueil de poèmes|recueil de nouvelles|roman de science-fiction|album musical|premier album)\b",
     r"\b(?:tournage|acteur\w*|équipe|montage|réalisateur|photograph\w*|livre|imprim\w*|"
     r"exemplaires?|éditions?|papier|enregistrement|chansons?|pochette|vinyle)\b",
     "The French-language offer specifies a film, album or print genre with a concrete production or distribution detail."),
    ("spanish_publication_or_film", r"^(?:publishing|comics|film & video|photography|music)(?:/|$)",
     r"\b(?:cortometraje|largometraje|película documental|novela gráfica|libro ilustrado|"
     r"libro de fotografía|libro de cuentos|libro de poesía|álbum musical)\b",
     r"\b(?:rodaje|actores?|película|director\w*|fotograf\w*|edición|impres\w*|ejemplares?|"
     r"encuadernación|papel|grabación|canciones|cinematograf\w*)\b",
     "The Spanish-language offer names a documentary, film, literary form or music release with corroborating detail."),
)
RULES = [(i, re.compile(category, re.I), re.compile(fmt, re.I), re.compile(detail, re.I), reason)
         for i, category, fmt, detail, reason in RULES]

REGIONAL = re.compile(
    r"\b(?:hex(?:es|crawl\w*|agonal\w*|map\w*)?|overland|wilderness|world[ -]?map|regional|"
    r"gazetteer|cartograph\w*|terrain generation|pointcrawl|west marches|"
    r"campaign setting|sourcebooks?|world[ -]?build\w*|travel rules?|campaign expansion|"
    r"city of|dungeon maps?|create (?:an?|your own) (?:campaign|world))\b", re.I
)
TABLETOP_ROLE = re.compile(
    r"\b(?:rpgs?|ttrpgs?|d\s*&\s*d|dnd|role[ -]?play\w*|game ?masters?|"
    r"pathfinder|osr|ose|campaign guide|dungeons? and dragons?)\b", re.I
)
ACCESSORY_HOLD = re.compile(
    r"\b(?:adventure module|rule books?|rulebook|(?:gameplay|campaign) rules|"
    r"rule system|comes with (?:a|an) (?:game|adventure)|maps?|modular terrain|game expansion)\b", re.I
)
GAME_PRODUCTS = (
    ("conventional_card_deck",
     r"\b(?:Bicycle(?:®|©)? (?:[\w-]+ ){0,3}playing cards?|(?:standard|poker[ -]sized|poker) (?:deck|cards?)|"
     r"(?:52|54|56)[ -]card deck|(?:USPCC|United States Playing Card Company))\b",
     r"\b(?:jokers?|deck|poker|playing card[s]?|cardistry|Bicycle|USPCC|linen finish|tuck box)\b",
     "The physical pledge supplies a conventional playing card deck, with traditional deck size, format, maker or use."),
    ("physical_dice_or_storage",
     r"\b(?:polyhedral dice|d6 dice|d20 dice|d10 dice|dice set[s]?|dice bag[s]?|"
     r"dice tower[s]?|dice storage|dice vault|dice box(?:es)?|dice tra(?:y|ys)|rolling trays?)\b",
     r"\b(?:machined|metal|silicone|fabric|cotton|wood(?:en)?|maple|oak|leather|"
     r"roll(?:ing)? (?:the |your )?dice|pour\w*|resin|opaque|steel|"
     r"cast\w*|glass|color\w*|colour\w*|felt|acrylic|brass|titanium|aluminu?m|polyhedral|seven dice)\b",
     "The funded object is a specified physical dice product or storage item, evidenced by material or fabrication."),
    ("physical_model",
     r"\b(?:28 ?mm|15 ?mm|32 ?mm|30 ?mm|10 ?mm|1\s*[:/]\s*(?:48|56|72|64|100))\b",
     r"\b(?:hand[ -]cast|sculpt\w*|miniatures?|resin models?|metal (?:miniatures?|models|figures)|"
     r"figurines?|acrylic models?|model kits?|3D print\w*|kit parts|scenery|terrain set)\b",
     "The creator defines physical model pieces, using an explicit scale and concrete object or fabrication detail."),
    ("fixed_card_game",
     r"\b(?:competitive card game|card game|party game|dice game|trivia game|board ?game)\b",
     r"\b(?:victory points?|set collection|score(?:s|d|ing)? points|trick[ -]taking|steal(?:ing)? cards|"
     r"collect(?:ing)? sets?|matching pairs?|social deduction|bidding|deduction cards?|"
     r"deck[ -]building|deck construction|roll[ -]and[ -]write|elimination game|"
     r"flip(?:ping)? (?:cards|coins|tiles)|shuffle (?:the|your) deck|worker[ -]placement|"
     r"word association|spelling game|spelling words|tug[ -]of[ -]war|play cards from|player takes turns|"
     r"points to win|questions correctly|win the race|checkmate|bluffing|dexterity game)\b",
     "The campaign positively describes a fixed-format competitive, party, trivia or physical dexterity game and an actual play mechanic."),
    ("standalone_videogame",
     r"\b(?:video game|videogame|platformer|arcade shooter|vertical scrolling shooter|"
     r"browser[ -]based game|computer game|mobile game|pc game|mobile videogame|"
     r"steampowered|Steam Greenlight|Steam Early Access)\b",
     r"\b(?:Android|iPhone|iPad|Steam|Linux|MacOS|Windows|GOG|"
     r"Google Play|App Store|video game console|digital download|browser|Unity3D|OUYA|"
     r"Unreal Engine|DirectX|PlayStation|Xbox)\b",
     "The campaign identifies a digital videogame and its distribution or execution environment."),
)
GAME_PRODUCTS = [(i, re.compile(fmt, re.I), re.compile(detail, re.I), reason)
                 for i, fmt, detail, reason in GAME_PRODUCTS]


def review(row):
    source_only = {k: v for k, v in row.items() if k not in {"blurb", "story", "rewards"}}
    if row.get("reason"):
        return source_only
    title = row["title"]
    pitch = row["blurb"]
    story = row["story"]
    rewards = " ".join(row["rewards"])
    category = row["source_category"] or ""
    scope_text = " ".join((title, pitch, story, rewards))
    if category.startswith(("games", "design/toys", "art/sculpture", "crafts")) and not REGIONAL.search(scope_text):
        strong_offer = " ".join((title, pitch, story[:500]))
        detail_text = " ".join((pitch, story, rewards))
        for rule_id, fmt, detail, basis in GAME_PRODUCTS:
            if rule_id in {"fixed_card_game", "standalone_videogame"} and TABLETOP_ROLE.search(scope_text):
                continue
            if rule_id not in {"fixed_card_game", "standalone_videogame"} and ACCESSORY_HOLD.search(scope_text):
                continue
            target = fmt.search(strong_offer)
            supporting = (next((m for m in detail.finditer(detail_text)
                               if target and m.group().casefold() not in target.group().casefold()), None))
            if target and supporting and len(detail_text) >= 130:
                return {**source_only, "status": "excluded", "rule_id": rule_id, "basis": basis,
                        "evidence_terms": [target.group(), supporting.group()]}
    if RPG.search(scope_text):
        return {**source_only, "reason": "primary_source_mentions_game_or_map_vocabulary"}
    medium_hint = " ".join((title, pitch, story[:650]))
    evidence = " ".join((pitch, story, rewards))
    for rule_id, cat, fmt, detail, why in RULES:
        if not cat.search(category):
            continue
        direct = fmt.search(medium_hint)
        if not direct:
            continue
        corroboration = next((m for m in detail.finditer(evidence)
                              if m.group().casefold() not in direct.group().casefold()), None)
        if not corroboration or len(evidence) < 110:
            continue
        return {**source_only, "status": "excluded", "rule_id": rule_id, "basis": why,
                "evidence_terms": [direct.group(), corroboration.group()]}
    return {**source_only, "reason": "funded_format_not_resolved_by_conservative_batch_rules"}


def main():
    source, destination = (Path(arg) for arg in sys.argv[1:])
    rows = [json.loads(line) for line in source.read_text().splitlines()]
    result = [review(row) for row in rows]
    print(json.dumps({"total": len(rows), "reviewed": sum("status" in r for r in result),
                      "counts": Counter(r.get("rule_id") or r["reason"] for r in result)}, ensure_ascii=False))
    destination.write_text(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
