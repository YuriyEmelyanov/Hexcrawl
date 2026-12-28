"""Resolve a finite competitive or cooperative product from its original unit and endpoint."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import sys

from adjudicate_retained_creator_stories import NATIVE_FIELDS, norm, words
from reconcile import replay

RPG = words(r"hexcrawl\w*|point.?crawl|hex[ -]?(?:maps?|tiles?|grids?|crawl\w*)|"
            r"wilderness|overland|world maps?|regional maps?|make your own (?:maps?|worlds?|adventures?)|"
            r"role[ -]?play\w*|ttrpg|rpg|game[ -]?master\w*|"
            r"dungeons? (?:and|&) dragons|ose|pathfinder|d\s*&\s*d|dnd|"
            r"campaign (?:mode|expansion|setting|adventure|kit)|scenario[s]?|map creation|"
            r"world[ -]build\w*|dungeon[ -]?crawl\w*|adventure module|"
            r"narrative campaign|character sheets?|travel between|hexagonal (?:tiles?|grid)|"
            r"cooperative campaign|rpg elements|one shots?|create (?:your|a) character|"
            r"roleplay\w*|jeu de role|choose your own (?:adventure|story)|open[ -]world")
OFFER = words(r"board ?games?|card games?|party games?|tabletop (?:strategy|party|family) games?|"
              r"tabletop version|physical puzzle game|strategy tabletop|"
              r"physical card deck|playing card game|playing card deck|"
              r"jeu (?:de societe|de cartes|de plateau)|juego (?:de cartas|de mesa)")
FINITE = words(r"(?:final|last|end of the) round|(?:for|with) \d+(?: ?[-–to]+ ?\d+)? players?|"
               r"each player (?:starts|takes|selects|places|plays|rolls)|"
               r"every turn|on (?:a|their|your|his|her) turn|after (?:the|each|four|five|six|\d) turn|"
               r"a game lasts|per (?:game|round|match)|turn order|"
               r"rules (?:for|include) \d+ players?|\d+ ?[-–] ?\d+ players?|"
               r"minute (?:game|match)|from (?:two|three|four) to (?:six|five|four) players?")
ENDPOINT = words(r"(?:player|team) (?:who|with) (?:the )?most|highest (?:score|points?)|"
                 r"first (?:player|team) to (?:get|collect|reach|solve|find|make|score|play|empty)|"
                 r"(?:final|end) scoring|(?:player|team) with (?:the )?highest|"
                 r"(?:player|team) that (?:wins|loses|finds|earns|collects|gets)|"
                 r"most victory points|(?:game|round) (?:ends|is over) when|"
                 r"to win (?:the game|a round),? (?:you|players?|the player|teams?)|"
                 r"(?:winning|victory) condition|winner is (?:the|determined)|"
                 r"(?:win|wins|loses|lose) when|(?:all players|everyone|nobody) (?:wins|loses)|"
                 r"(?:win|wins) by (?:collecting|emptying|removing|finishing|capturing|playing|drawing|discarding)|"
                 r"games? with (?:no|one) winner|longest (?:line|track) wins|earn points (?:by|when)")
GOODS = words(r"(?:the|our) (?:game|deck) (?:contains|includes|comes with|consists of)|"
              r"box (?:includes|contains)|\d{2,3} (?:cards|game cards|pieces|tiles)|"
              r"(?:wooden|plastic|metal|board) (?:pieces|tokens|pawns)|"
              r"rulebook and|punchboard|game boards?|(?:print.and.play|pnp) (?:files?|game)|"
              r"cards? (?:per player|total)|card backs?|physical cop(?:y|ies)|complete deck")
BASE_FAMILY = {
    "fixed_economy_and_resource_exchange": r"collect (?:resources?|coins?|sets of)|"
      r"buy and sell|pay (?:the bank|coins?|tokens)|income phase|auction (?:cards|resources|assets)|"
      r"trade (?:goods|resources|cards)|spend (?:coins|tokens|resources)|production phase|"
      r"resource management|worker placement|victory point tokens",
    "closed_word_and_puzzle_duel":r"(?:solve|guess) (?:the|a) (?:puzzle|word|clue|phrase|answer)|"
      r"place (?:a|letters|letter tiles)|draw a (?:clue|word)|"
      r"correct (?:guess|answers?|words?)|word tiles?|crossword|jigsaw puzzle|"
      r"(?:question|trivia) cards?|answer (?:questions|before the timer)",
    "named_deck_and_hand_mechanics":r"discard (?:a card|cards)|play (?:a card|cards) from (?:your|their) hand|"
      r"deal (?:out|\d|three|four|five)|cards? in (?:your|their) hand|"
      r"draw (?:\d|two|three|a card|cards)|draw pile|play (?:cards|a card)|"
      r"cards? of (?:the same|different) suit|swap cards?|draw and discard|shuffle the deck",
    "fixed_dexterity_and_abstract_competition":r"(?:flick|stack|slide|flip) (?:a|the|your) (?:disc|piece|tile|token|block)|"
      r"roll (?:the ball|marbles)|scoring areas?|toss (?:the|a) (?:dice|die|coin|ball)|"
      r"(?:checkers|chess|dominoes|connect four)|"
      r"pieces (?:to the|on the) (?:opposite side|adjacent square)|place a token",
    "scheduled_sport_simulation":r"quarterback|touchdowns?|field goals?|base hits?|"
      r"batting order|penalty shots?|puck movement|dribbl\w*|passing the ball|"
      r"basketball hoops?|soccer penalties|strike outs?",
}
FAMILIES = {key: words(value) for key,value in BASE_FAMILY.items()}


def identify(row):
    title=norm(row.get("title"))
    pitch=norm(row.get("blurb"))
    story=norm(row.get("story"))
    if len(story) < 280:
        return None, "original_story_too_short"
    format_hit=OFFER.search(" ".join((title,pitch,story[:1750])))
    if not format_hit:
        return None, "missing_closed_medium_identity"
    rewards=[norm(tier) for tier in row.get("rewards") or []]
    alternate=" ".join(norm(text) for field in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts")
                       for text in row.get(field, []))
    if RPG.search(" ".join((title,pitch,story,*rewards,alternate))):
        return None, "regional_or_roleplaying_indications"
    ruleset=FINITE.search(story)
    end=ENDPOINT.search(story)
    components=GOODS.search(story)
    if not (ruleset and end and components):
        return None, "missing_finite_sequence_component_or_outcome"
    action=next(((label,m.group()) for label,pat in FAMILIES.items() if (m:=pat.search(story))),None)
    if not action:
        return None, "named_operational_mechanics_not_found"
    return dict(rule="creator_original_covered_match_"+action[0],
                funded_match_type=format_hit.group(), mode_action=action[1],
                finite_sequence=ruleset.group(), end_condition=end.group(),
                tangible_pledged_game_components=components.group()),None


def main(repo, prev, source, output):
    _,reviewed=replay(repo,prev)
    findings=defaultdict(list)
    holds=Counter()
    for line in source.open():
        row=json.loads(line)
        if ("Kickstarter",int(row["native_id"])) in reviewed:
            continue
        proof,reason=identify(row)
        if not proof:
            holds[reason]+=1
            continue
        findings[proof["rule"]].append({**{k:row.get(k) for k in NATIVE_FIELDS},**proof,
                 "verdict":"excluded","reason":"Original description positively identifies the product as a bounded contest with components, a mechanical action and an explicit end state."})
    with (output/"original-match-objectives-decisions.ndjson").open("w") as stream:
        for records in findings.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(635)
    audit=dict(holds=dict(holds),candidates={k:len(v) for k,v in findings.items()},
               samples={k:rng.sample(v,min(23,len(v))) for k,v in findings.items()})
    (output/"original-match-objectives-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
