"""Resolve named finite board/card products from their original round rules and terms of delivery."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import sys

from adjudicate_retained_creator_stories import NATIVE_FIELDS, norm, words

FORMAT = words(r"board ?games?|card games?|tabletop (?:strategy|party|family) games?|"
               r"jeu (?:de societe|de cartes|de plateau)|juego (?:de cartas|de mesa)")
DELIVERY = words(r"(?:copy|copies) of (?:the |our |this )?(?:board |card |base )?game|"
                 r"(?:receive|get|includes) (?:one |two |a |an? |the )?(?:copy|copies|boxed set|complete deck)|"
                 r"(?:base|complete) (?:game|box) (?:plus|with)|"
                 r"(?:the|our) (?:standard|deluxe|retail|complete|print.and.play) (?:game|edition|box)|"
                 r"(?:one|two|three|1|2|3) (?:copy|copies|complete decks?|full games?|boxed set)|"
                 r"(?:exemplaire|exemplaires) du jeu|(?:un|deux) jeux complets")
RISK = words(r"hexcrawl\w*|point.?crawl|hex[ -]?(?:maps?|tiles?|grids?|crawl\w*)|hexagonal (?:tiles?|grids?|maps?)|"
             r"wilderness|overland|world maps?|regional maps?|tile placement|map tiles?|world[ -]build\w*|"
             r"custom maps?|make your own (?:maps?|worlds?|adventures?)|game[ -]?master\w*|"
             r"role[ -]?play\w*|ttrpg|rpg|rpg elements|meneur de jeu|maitre du jeu|jeux? de role|"
             r"dungeons? (?:and|&) dragons|ose|pathfinder|d\s*&\s*d|dnd|"
             r"campaign (?:mode|expansion|setting|adventure|kit)|scenario[s]?|map creation|"
             r"(?:modular|variable) board|solo (?:adventure|campaign)|"
             r"dungeon (?:crawl\w*|tiles|maps)|narrative campaign|travel between|"
             r"cooperative campaign|story (?:mode|book)|adventure module|"
             r"expansion to (?:any|a variety|your favorite)|standalone adventure|"
             r"(?:playable|available) on steam|for use in any|legacy game")
PHASE = words(r"first (?:round|turn|player)|each (?:round|turn|player)|end of (?:a|the|each|your) (?:round|turn|match)|"
              r"on (?:each|your|their|his|her) turn|after (?:each|every|all|(?:six|five|four|three|\d+) ) ?rounds?|"
              r"at the end of the game|until (?:each|all|one) players?|round begins|up to \d+ players?|"
              r"chaque (?:manche|tour|joueur)|a votre tour|fin de (?:la partie|la manche)")
VICTORY = words(r"wins? the (?:game|match|round)|(?:highest|most) (?:score|points?)|"
                r"victory points?|(?:score|achieve|earn|collect) (?:\d+|the most) points?|"
                r"first player to (?:collect|reach|earn|discard)|last (?:remaining player|player standing)|"
                r"declare a winner|le premier joueur a|le plus de points|remporte la partie")
MECHANICS = {name:words(pattern) for name,pattern in {
    "trick_taking":r"trick[ -]taking|win (?:a|the) trick|trump suit|playing the highest card",
    "closed_hand_and_card_combinations": r"set collection|sets of (?:matching |identical )?cards|"
                    r"pair of matching cards|draft (?:a card|cards) from|discard pile|melds?|one card at a time",
    "in_person_party_and_dexterity":r"flick(?:ing)? (?:the |a |your )?(?:disc|disk|puck|token)|"
                    r"stack(?:ing)? (?:wooden |the |a )?(?:blocks|cups|discs)|charades|"
                    r"guess the (?:word|answer|phrase|caption|picture)|draw (?:the|a) (?:word|phrase)|"
                    r"guess what (?:the|another) player|quickest answer",
    "bounded_auction_or_economy":r"auction phase|bidding round|highest bidder|secret bids?|"
                    r"put (?:a|the) card up for auction|auction winner|bid with (?:coins|tokens|your money)|"
                    r"purchase (?:stocks|shares)|market price of|pay rent",
    "fixed_abstract_board": r"[23456789] ?[x×] ?[23456789] (?:board|grid)|play(?:ed)? on (?:a|the) chessboard|"
                    r"line of (?:three|four|five) (?:pieces|tokens|stones)|"
                    r"(?:surround|capture) (?:opposing|enemy|opponent.s) (?:pieces|stones)|"
                    r"adjacent (?:squares|intersections)|chess variant",
}.items()}


def identify(row):
    title = norm(row.get("title"))
    pitch = norm(row.get("blurb"))
    story = norm(row.get("story"))
    rewards = [norm(tier) for tier in row.get("rewards") or []]
    others = " ".join(norm(text) for field in ("alternate_blurbs", "alternate_topic_texts", "alternate_reward_texts")
                     for text in row.get(field, []))
    if len(story) < 280 or not rewards:
        return None
    format_hit = FORMAT.search(" ".join((title, pitch, story[:1700])))
    if not format_hit:
        return None
    if RISK.search(" ".join((title,pitch,story,*rewards,others))):
        return None
    phase = PHASE.search(story)
    score = VICTORY.search(story)
    pledge = next((found for x in rewards if (found := DELIVERY.search(x))), None)
    if not (phase and score and pledge):
        return None
    mechanics = next(((rule, hit.group()) for rule, pattern in MECHANICS.items() if (hit := pattern.search(story))), None)
    return dict(rule="retained_finite_board_card_" + mechanics[0], creator_format=format_hit.group(),
                turn_or_round=phase.group(), explicit_end_goal=score.group(), bounded_action=mechanics[1],
                reward_deliverable=pledge.group()) if mechanics else None


def main(folder):
    duplicate = {str(r["native_id"]) for r in map(json.loads,(folder/"kickstarter-stocked-products-decisions.ndjson").open())}
    verdicts = defaultdict(list)
    source = folder / "retained-creator-unreviewed.ndjson"
    for line in source.open():
        row=json.loads(line)
        if str(row["native_id"]) in duplicate:
            continue
        if proof := identify(row):
            record={key: row.get(key) for key in NATIVE_FIELDS}
            verdicts[proof["rule"]].append({**record, **proof, "verdict":"excluded",
                        "reason":"The original story and pledge show a closed-match product with a specific round action and end goal."})
    with (folder/"retained-closed-round-decisions.ndjson").open("w") as stream:
        for records in verdicts.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng = random.Random(30)
    audit = dict(candidates={k:len(v) for k,v in verdicts.items()}, samples={k:rng.sample(v,min(25,len(v))) for k,v in verdicts.items()})
    (folder/"retained-closed-round-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(audit["candidates"])


if __name__ == "__main__":
    main(Path(sys.argv[1]))
