"""Resolve specific computer and competitive board offers from edition-specific reward terms."""
import re
from positive_scope_formats import norm,words

DICE_CONTROLS=words(r"character sheets?|character creation rules|"
                    r"game.?masters?|(?:download|receive|get|copy of).{0,55}(?:"
                    r"adventure module|a new (?:rpg|game) system|"
                    r"sourcebook|campaign guide|"
                    r"core rulebook|setting book|adventure book|"
                    r"hex map|hex grid|maps? and dice)|"
                    r"rules for your (?:rpg|campaign)|"
                    r"created for (?:d&d|dnd|shadowdark)|"
                    r"table.?top (?:rpg|role.play\w*)")
RERUN=words(r"relaunch\w*|our former project|previous kickstarter|"
            r"this is our second kickstarter|formerly launched")
FINITE_SYSTEM=words(r"victory points?|the winner is|highest (?:score|points?)|"
                    r"wins the game|win the game|be the first to|"
                    r"count your points|most points wins?|"
                    r"most money wins?|last (?:player|team) standing|"
                    r"reach the finish line|collect (?:the most|enough) (?:"
                    r"cards?|gold|money|coins|sets?)|"
                    r"win by (?:the|scor\w*|collect\w*|"
                    r"captur\w*|complet\w*)")
BOARD=words(r"table.?top board game|board game|party game|card game|"
            r"tile placement game|tile laying game|worker placement game|"
            r"deck building game|abstract strategy game|"
            r"print.and.play board game|"
            r"word association game|quiz game|educational card game|"
            r"family game night|family card game")
BOARD_OPERATES=words(r"initiative tokens?|victory point tokens?|"
                     r"draw\w* (?:a|one|three|two) cards?|"
                     r"take turns|on your turn|"
                     r"shuffle (?:your|the) deck|score points|"
                     r"place a (?:piece|marker|token|tile)|"
                     r"move a (?:piece|marker|token)|"
                     r"discard (?:tiles?|cards?)|"
                     r"round ends|end of (?:each|the) round|"
                     r"bid\w*|rolling for points|win the round|"
                     r"collect sets|collect coins|play a (?:card|tile)")
DECK_MIXED=words(r"compatible with any rpg|game master|solo role.play\w*|"
                 r"narrative role.play\w*|character sheets?|table.?top rpg|"
                 r"rpg adventure|role.play\w* (?:game|rules)|"
                 r"built.in hex|hexcraw\w*|campaign setting|"
                 r"(?:comes with|includes) an rpg")
DELIVERY=words(r"includes?|you (?:get|receive|will receive)|"
               r"pledge|full copy|download|reserve|access|copy|"
               r"early bird|includes all|delivered|shipping")
GAMES_PLATFORM=words(r"steam key|steam download|steam version|steam early access|"
                     r"pc version|pc game|mac version|linux version|"
                     r"game for (?:the |your )?(?:pc|mac|windows|linux)|"
                     r"cartridge for|"
                     r"android devic\w*|iphone app|"
                     r"nintendo switch|xbox live|playstation (?:3|4|vita)|"
                     r"drm.free|download for (?:pc|windows|mac|linux)|steam release")
SOFTWARE=words(r"unity(?:3d)?|unreal engine|cryengine|"
               r"sprites?|pixel art|framerates?|fil\w* shaders?|"
               r"controllers?|keyboard controls?|xbox controller|"
               r"touch controls?|load screens?|motion controls?|"
               r"cross.platform|game assets|developer builds?|"
               r"alpha builds?|beta builds?|computer graphics|"
               r"video demo|game traile\w*|save files?|render\w*")
DIGITAL=words(r"video games?|videogames?|pc games?|computer games?|"
              r"online games?|mobile games?|downloadable game|"
              r"game trailer|first.person|pixel art|platformer[s]?|"
              r"game console|real.time strategy|"
              r"3d game|2d game|ios game|game for"
              r" (?:the |a )?(?:iphone|mac|pc|console)")


def exact_mode(row):
    title,pitch,story=map(norm,(row["title"],row["blurb"],row["story"]))
    joined=" ".join((title,pitch,story[:12000]," ".join(row["rewards"])))
    if not row["rewards"] or len(story)<280 or DICE_CONTROLS.search(joined) or RERUN.search(joined):
        return None
    goal=title+" "+pitch+" "+story[:1800]
    if (digital:=DIGITAL.search(goal)) and (binary:=SOFTWARE.search(story)):
        delivery=next((lot for lot in row["rewards"] if DELIVERY.search(lot) and GAMES_PLATFORM.search(lot)
                       and not words(r"wallpapers? only|soundtrack only|"
                                     r"art prints?|earlier campaign").search(lot)),None)
        if delivery:
            return dict(rule="creator_executable_delivery_and_operating_platform",verdict="excluded",
                        scope_evidence={"offered_product":digital.group(),"operating_mechanism":binary.group(),
                                        "distribution_platform":GAMES_PLATFORM.search(delivery).group(),
                                        "reward_locator":delivery[:185]})
    if DECK_MIXED.search(joined):
        return None
    if ((board_game:=BOARD.search(goal)) and (win:=FINITE_SYSTEM.search(story))
        and (action:=BOARD_OPERATES.search(story))):
        delivery=next((lot for lot in row["rewards"] if BOARD.search(lot) and DELIVERY.search(lot)),None)
        if delivery:
            return dict(rule="creator_closed_competitive_board_rules_and_physical_game",verdict="excluded",
                        scope_evidence={"offered_product":board_game.group(),"winner_condition":win.group(),
                                        "operation":action.group(),"reward_locator":delivery[:185]})
    return None
