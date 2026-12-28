"""Resolve a complete fixed card game or miniature-only surface from original text."""
from positive_scope_formats import norm, words

RPG = words(
    r"table.?top rpg|ttrpg|rpg|game.?master|role.play\w*|dungeons? (?:&|and) dragons?|"
    r"world.?build\w*|adventure module|encounter table|campaign (?:mode|expansion|setting)|"
    r"hexcrawl\w*|regional maps?|overland|wilderness|create (?:your own|custom) maps?|"
    r"scale (?:in|of) miles|miles per hex|stretch goal.{0,50}(?:adventures?|supplement)"
)
CARD = words(
    r"trick.taking (?:card )?games?|shedding (?:card )?games?|"
    r"trick.taking (?:card )?(?:mechanic|gameplay)|climbing card games?"
)
PLAY = words(
    r"highest card wins|follow suit|win (?:the|each|a) trick|"
    r"play cards? (?:of |from )?(?:the same|a different) suit|"
    r"empty (?:your|their) hand|first to (?:get rid of|play) (?:all|their last)"
)
CARD_PLEDGE = words(
    r"(?:copy|copies|deck|boxed set) of (?:this|the|our) (?:base |complete )?(?:card )?game|"
    r"(?:one|two|a) (?:deck|copy|copies) of (?:this|the|our) (?:base |complete )?(?:game|deck)"
)
SURFACE = words(r"battle ?mats?|battle ?boards?|skirmish maps?|gaming mats?|battlemaps?|miniature terrain")
LOCAL = words(r"miniature (?:bases?|combat|wargaming)|tabletop miniatures|28\s*mm|32\s*mm|1.inch squares?|5.foot squares?")
GRID = words(r"hex grid|square grid|gridded|1.inch hex(?:es)?|5.foot grid")
PLY = words(r"vinyl|printed cloth|neoprene|plexiglass|laminated|wipe.clean|dry.erase|cardboard tiles?|3d.printable")
SURFACE_PLEDGE = words(
    r"(?:receive|get|includes) (?:one |two |the |your |a |complete ){0,3}"
    r"(?:battle ?mats?|battle ?boards?|gaming mats?|battlemaps?|set of .*? terrain tiles)|"
    r"(?:one|two|a) (?:printed |neoprene |vinyl ){0,2}(?:battle ?mats?|battle ?boards?|gaming mats?)"
)


def proof(rule, title_witness, implementation, pledge):
    return {"verdict": "excluded", "rule": rule, "scope_evidence": {
        "named_pledge_format": title_witness.group(), "fixed_activity": implementation.group(),
        "matching_reward": pledge
    }}


def find_pledge(pattern, offers):
    for offer in offers:
        if hit := pattern.search(offer):
            return offer[max(0, hit.start() - 70):hit.end() + 140]
    return None


def printed_play(row):
    title, pitch, story = map(norm, (row["title"], row["blurb"], row["story"]))
    rewards = [norm(reward) for reward in row["rewards"]]
    if len(story) < 225 or not rewards:
        return None
    joined = " ".join((title, pitch, story, *rewards))
    if RPG.search(joined):
        return None
    first = " ".join((title, pitch, story[:800]))
    if (card := CARD.search(first)) and (turn := PLAY.search(story)):
        if pledge := find_pledge(CARD_PLEDGE, rewards):
            return proof("original_finite_trick_taking_or_shedding_card_match", card, turn, pledge)
    if (surface := SURFACE.search(first)) and (scale := LOCAL.search(story)) and GRID.search(story) and PLY.search(story):
        if pledge := find_pledge(SURFACE_PLEDGE, rewards):
            return proof("original_printed_tactical_miniatures_surface", surface, scale, pledge)
    return None
