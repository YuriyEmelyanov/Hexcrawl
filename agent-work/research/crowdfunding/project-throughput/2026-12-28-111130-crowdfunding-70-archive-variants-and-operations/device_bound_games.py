"""Credit closed digital release only when the creator names an executable and a device/operation."""
import json
from pathlib import Path
import sys

import direct_offer_clauses as scan
from scope_products import clean, words

MIX = words(r"table[ -]?top|ttrpg|d&d|dnd|pathfinder|resources? for gms?|"
            r"lancer|knave|mork borg|fifth edition|5e|shadowdark|"
            r"hexcrawl|hex craw\w*|hex\w* map|"
            r"physical board|board game|printed board|playing cards|"
            r"card game|miniatures?|dice|pdf rules|game master|"
            r"print.and.play|pnp|physical game pieces|"
            r"map editor|map generator|procedural world|"
            r"world builder|kickstarter again|relaunch\w*|earlier campaign|"
            r"jeu de r[oô]le|juego de rol|rollenspiel")
DEVICE = words(r"nintendo switch|super nintendo|game boy advance|"
               r"game boy color|gameboy|sega genesis|dreamcast|"
               r"nes cartridge|game cartridge|atari|"
               r"steam deck|steam on|steam early access|"
               r"playstation [345]|ps[345]|xbox (?:one|live|series)|"
               r"android|ios|windows|linux|macos|mac os|"
               r"(?:on|for) steam|(?:on|for) pc|"
               r"google play|apple app store")
BOUND = words(r"jump\w*|videogame|video game|"
               r"pixel\w*|fps\b|side.scroll\w*|"
               r"screenshots?|virtual controls?|"
               r"touch controls?|game pad|joysticks?|keybindings?|"
               r"arcade|scoreboard|platformer|"
               r"cartridge|early access|digital download|"
               r"playable demo|alpha demo|graphics engine|"
               r"scoring|leaderboard|"
               r"touchscreen|single player|multiplayer online|"
               r"pixel art|sprite\w*|2d animation|"
               r"next.gen console|vr headset|rhythm game|"
               r"the controller|online multiplayer")
OFFER = words(r"develop\w*|publish\w*|releas\w*|support\w*|"
              r"fund\w*|launch\w*|coming|"
              r"game for|demo|created|download|build\w*|"
              r"my new|game that|game on|available\b|"
              r"finish\w*|port\w*|deliver\w*|first game|"
              r"(?:our|my|a[n]?) [a-z]+ game")
COHORT = words(r"games?|mobile|video games|software|apps|"
               r"technology|design|art|animation")


def identify(row):
    title,pitch,tag = (clean(row.get(key)) for key in ("title","pitch","category"))
    if not COHORT.search(tag) or len(pitch.split())<6:
        return None
    alternates = json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)
    text = " ".join((title,pitch,clean(row.get("profile_blurb")),alternates))
    if MIX.search(text):
        return False
    device = DEVICE.search(pitch)
    only_title = not device
    device = device or DEVICE.search(title)
    if not device or not OFFER.search(pitch):
        return None
    operation = next((match for match in BOUND.finditer(pitch) if match.group() not in device.group()
                      and (only_title or match.end()<=device.start() or match.start()>=device.end())),None)
    if operation:
        return ("device_bound_digital_play", "explicit creator goal", device.group(),operation.group())
    return None

if __name__=="__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
