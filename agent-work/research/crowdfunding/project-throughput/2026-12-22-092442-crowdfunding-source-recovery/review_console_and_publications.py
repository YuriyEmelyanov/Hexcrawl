"""Recognize platform-specific game software and clearly declared standalone print products."""
import re
import review_join


def p(text):
    return re.compile(text, re.I)


DIGITAL_HOLD = p(
    r"\b(?:table[ -]?top|board[ -]?game|card[ -]?game|play[ -]with[ -]cards|"
    r"paintable miniature\w*|play[ -]and[ -]print|print[ -]and[ -]play|"
    r"pencil[ -]and[ -]paper|virtual[ -]?tabletop|map[ -]?editor|"
    r"regional maps?|hex[ -]crawl|hexcrawl|hex[ -]tiles?|world[ -]building tool|"
    r"RPG toolkit|Dungeons & Dragons|Dungeons and Dragons|D\s*&\s*D|"
    r"Pathfinder|playing cards|physical game|dice game|"
    r"wargame miniature\w*|adventure module|bundle|tabletop mode)\b"
)
CONSOLE = p(
    r"\b(?:PlayStation(?:\s+[345V]|VR)?|Nintendo (?:3DS|Wii|Wii U|Switch)|"
    r"Xbox(?: One|\s360| Series)?|Steam (?:on |for |Early Access|Greenlight)|"
    r"Steam\s*[,/&+;]|Game[ -]?Boy|AmigaOS|Dreamcast|Oculus Rift|"
    r"Unreal Engine|Unity (?:3D|Engine)|PlayStation Network|"
    r"iOS\s+(?:and|&)\s+Android|PC\s*,\s*Mac|"
    r"Windows\s*,\s*Mac|release on Steam|for Steam|"
    r"App Store|Google Play Store|GameMaker Studio)\b"
)
MECHANIC = p(
    r"\b(?:video[ -]?game|software|pixel (?:art|graphics)|graphics|soundtrack|screens?\b|"
    r"digital download|downloadable|[23]D (?:game|rpg|action|adventure|puzzle|graphics?|platformer)|"
    r"action[ -]platformer|platformer|playable (?:demo|levels?)|level editor|"
    r"co[- ]?op(?:erative)?|campaign mode|multiplayer|boss battle|"
    r"real[ -]time (?:strategy|combat|action)|third[ -]person|first[ -]person|"
    r"online (?:multiplayer|puzzle)|side[ -]scrolling|shooter|puzzle game|"
    r"point[ -]and[ -]click|controls?|levels?|"
    r"creat\w* a game|gameplay|game (?:for|set|with|where))\b"
)
PRINT_HOLD = p(
    r"\b(?:hex|worldbuilding (?:game|tools?|system)|hexcrawl|RPG|role[ -]?playing|"
    r"table[ -]?top|games?|gaming|map|maps|atlas|rulebook|quest book|"
    r"board[ -]?game|card[ -]?game|book[ -]of[ -]adventures|d20|Pathfinder|"
    r"interactive fiction|choose your own|bundle|augmented reality)\b"
)
NAMED_PRINT = p(
    r"\b(?:comic|manga|webcomic|story[ -]?(?:book|collection)|"
    r"graphic novel|novella|novel|poem collection|"
    r"colouring book|coloring book|calendar|photography book|"
    r"art[ -]?book|zine|magazine|annual|poster|"
    r"collection of essays|cookbook)\b"
)
DELIVER = p(
    r"\b(?:pledge to|out in (?:print|hardcover)|getting (?:it|this) into print|"
    r"print (?:it|this|copies)|print (?:run|edition)|print[ -]on[ -]demand|"
    r"printing (?:costs?|run|copies|the)|"
    r"launch (?:the|my|our) (?:first )?(?:book|novel|magazine)|"
    r"publish (?:my|our|the|this|it)|"
    r"creating (?:a|our|my) (?:book|zine|novel|magazine)|"
    r"first[ -]edition|first (?:print|book|issue)|"
    r"compil(?:e|ing) (?:a|my|our|the)|printing and shipping|"
    r"editi(?:ng|on) of (?:this|the|my|our)|hard[ -]bound|"
    r"bound (?:book|volume)|book design|laid out for print)\b"
)


def exclusion(title, pitch, category):
    c = category or ""
    if len(pitch) < 30:
        return None, "original description too short"
    both = title + " " + pitch
    if c in ("games/video games", "games/mobile games", "technology/apps", "technology/software") and not DIGITAL_HOLD.search(both):
        if (env := CONSOLE.search(both)) and (detail := MECHANIC.search(pitch)):
            return "E:specified_distributed_game_software", f"{env.group()} | {detail.group()}"
    if c.startswith(("art/", "photography/", "publishing/", "comics/", "journalism/")) and not PRINT_HOLD.search(both):
        if (named := NAMED_PRINT.search(both)) and (d := DELIVER.search(pitch)):
            return "E:specified_published_offering", f"{named.group()} | {d.group()}"
    return None, "need a more explicit deliverable"
