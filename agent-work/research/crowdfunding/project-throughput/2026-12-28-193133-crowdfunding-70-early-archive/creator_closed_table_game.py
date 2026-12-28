"""Recognize complete finite board or card matches from the original funded offer."""
import re
import unicodedata


def rx(terms):
    return re.compile(r"\b(?:" + terms + r")\b", re.I)


FORMAT=rx(r"(?:board|card) games?|tabletop (?:strategy|party) game")
LOCAL=rx(r"(?:\d|two|three|four|five|six)[–-](?:\d|two|three|four|five|six) players?|"
         r"(?:\d{1,2}|ten|twenty|thirty|sixty) minutes? per (?:match|game|round)|"
         r"(?:one|two|three|four|five|six|\d) (?:player boards?|scoreboards?|scoring tracks?)")
VICTORY=rx(r"(?:wins?|win) the (?:game|match)|(?:highest|most) (?:score|points?)|"
           r"victory points?|(?:score|achieve|earn|collect) (?:\d+|the most) points?|"
           r"(?:first|last) player (?:to score|remaining)|opponents? (?:lose|score)|"
           r"one player wins|declare a winner")
DELIVERY=rx(r"(?:you get|you.ll receive|receive|includes?) (?:one |two |a |an? |the )?"
            r"(?:copy|copies|boxed set|complete deck)|"
            r"(?:copy|copies) of (?:the |our |this )?(?:board |card )?game|"
            r"(?:base|complete) (?:game|box) (?:plus|with)")
ROLE_OR_REGION=rx(r"hexcrawl\w*|hex[ -]?(?:maps?|tiles?|grids?|crawl\w*)|"
                  r"wilderness|overland|world maps?|regional maps?|"
                  r"custom maps?|make your own (?:maps?|worlds?|adventures?)|"
                  r"tabletop rpg|role[ -]?play\w*|ttrpg|rpg|game[ -]?master\w*|"
                  r"dungeons? (?:and|&) dragons|ose|pathfinder|d&d|dnd|"
                  r"campaign (?:mode|expansion|setting|adventure|kit)|"
                  r"adventure module|solo (?:adventure|campaign)|world[ -]?build\w*|"
                  r"narrative campaign|travel between|hexagonal (?:tiles?|grid)|"
                  r"cooperative campaign|rpg elements|one shots?")


def clean(text):
    return " ".join(unicodedata.normalize("NFKC", text or "").split())


def closed_table_game_verdict(row):
    title,pitch,story=map(clean,(row["title"],row["blurb"],row["story"]))
    blank=title+" "+pitch+" "+story[:1170]
    reward=" ".join(map(clean,row["rewards"]))
    if not reward or ROLE_OR_REGION.search(blank+" "+story+" "+reward):
        return None
    format_hit=FORMAT.search(blank)
    instance=LOCAL.search(blank+" "+story)
    goal=VICTORY.search(story)
    delivery=DELIVERY.search(reward)
    if not (format_hit and instance and goal and delivery):
        return None
    clean_row={key:value for key,value in row.items() if key not in {"blurb","story","rewards"}}
    return {**clean_row,"status":"excluded_verified_original_funded_offer",
            "rule":"creator_delivers_finite_board_or_card_match_with_explicit_win_condition",
            "evidence_terms":[m.group() for m in (format_hit,instance,goal,delivery)]}
