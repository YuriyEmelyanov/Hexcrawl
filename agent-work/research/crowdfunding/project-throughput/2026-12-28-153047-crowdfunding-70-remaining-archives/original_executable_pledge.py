"""Resolve a creator's game as executable software when the pledge confirms delivery."""
import re

from positive_scope_formats import norm, words

TABLETOP = words(
    r"table.?top|juego de rol de mesa|jeu de r[oô]le sur table|pen.and.paper|ttrpg|"
    r"playable (?:rulebook|print.and.play)|print.and.play|starter set|game.?master|"
    r"dungeons? (?:&|and) dragons?|character sheets?|tabletop simulator|"
    r"physical (?:board game|card game|miniatures)|"
    r"(?:(?:paper|printed|physical) (?:campaign guide|rulebook|board|adventure module))|"
    r"hexcrawl\w*|world map (?:maker|editor|generator)|maps? (?:editor|generator)|"
    r"virtual tabletop|vtt module|worldbuilding (?:tool|software)|"
    r"separate (?:tabletop|board|physical) (?:mode|module|game)|"
    r"(?:level|campaign|scenario) editor|campaign (?:creation|builder)|"
    r"(?:build|make|create) your game|"
    r"(?:creating|editing|create|edit|build) your own (?:maps?|levels?|scenarios?|campaigns?|games?)|"
    r"tool set.{0,60}(?:build|make|create) (?:any|new|your own) games?"
)
EXECUTABLE = words(
    r"(?:2d|3d|16.bit|8.bit) (?:action |adventure |side.scrolling )?platform(?:er|ers|ing| games?)|"
    r"first.person (?:video game|shooter|psychological thriller)|video games?|videogames?|"
    r"mmorpg|mmog|online multiplayer (?:game|rpg)|"
    r"(?:android|ios|windows|linux|nintendo switch) (?:game|version|build)|"
    r"gameplay trailer|in.game screenshots?|"
    r"game (?:made|built|developed) (?:with|using|in) (?:unity|unreal engine|godot)"
)
DISTRIBUTION = words(
    r"steam key|steam download|steam version|steam greenlight|"
    r"(?:for|on) (?:the |your )?(?:pc|windows|mac|linux|playstation|xbox|android|ios|nintendo switch)|"
    r"pc and mac|mac and windows|pc, mac|keyboard controls?|xbox controller|"
    r"steam early access|unreal engine|unity (?:engine|3d)|downloadable executable|"
    r"(?:google play|the app store|nintendo eshop)|nintendo wii|nintendo ds"
)
REWARD = words(
    r"(?:copy|key|build|version|download(?: copy)?) of "
    r"(?:the |our |this |my |the full )?(?:(?:pc|mac|windows|ios|android) version of the )?"
    r"game(?!['’]s| (?:soundtrack|music|art ?book|trailer|manual|poster|guide|design|encyclopedia|show))|"
    r"(?:download|copy of the game) (?:for|on|via) (?:steam|pc|mac|windows|linux|ios|android)|"
    r"(?:(?:premium|early|beta|alpha) access to (?:the game|the playable (?:alpha|beta)))|"
    r"(?:steam (?:key|code) (?:for|to (?:play|unlock))|license key to unlock the full version of the game)|"
    r"(?:get|receive|download) the game for (?:all platforms|(?:steam|pc|mac|windows|linux|ios|android))|"
    r"(?:\d+xgame[.]pass)|"
    r"(?:copy|key|build|version|download) of (?:the|our|this|my) game['’]s (?:alpha|beta) release"
)


def executable_pledge(row):
    title, pitch, story = map(norm, (row["title"], row["blurb"], row["story"]))
    rewards = [norm(reward) for reward in row["rewards"]]
    witness = " ".join((title, pitch, story, *rewards))
    if len(story) < 225 or TABLETOP.search(witness):
        return None
    medium = EXECUTABLE.search(" ".join((title, pitch, story[:1800])))
    platform = DISTRIBUTION.search(witness)
    pledge = find_pledge(REWARD, rewards)
    if pledge is None and 6 <= len(title) <= 80:
        title_pledge = words(
            r"(?:copy|version|key|download) of " + re.escape(title) +
            r"(?!['’]s| (?:soundtrack|music|art ?book|trailer|manual|poster|guide|design|encyclopedia|show))"
        )
        pledge = find_pledge(title_pledge, rewards)
    if not (medium and platform and pledge):
        return None
    return {
        "rule": "original_executable_software_with_same_campaign_pledge",
        "verdict": "excluded",
        "scope_evidence": {
            "creator_described_software_format": medium.group(),
            "software_platform_or_runtime": platform.group(),
            "creator_pledge_delivery": pledge,
        },
    }


def find_pledge(pattern, offers):
    for offer in offers:
        for match in pattern.finditer(offer):
            context = offer[max(0, match.start() - 48):match.start()]
            if words(r"chance to win|raffle|may win|selected to win").search(context):
                continue
            return offer[max(0, match.start() - 85):match.end() + 140]
    return None
