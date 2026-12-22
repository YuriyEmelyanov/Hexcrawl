"""Find specifically described screen games, recordings, and static print editions."""
import importlib.util
from pathlib import Path
import re
import sys

module_path = Path(__file__).with_name("native-creator-purpose-rules.py")
spec = importlib.util.spec_from_file_location("native_offers", module_path)
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)

# A digital genre alone might refer to a physical adaptation. Require actual play, platform or controller evidence.
specific = [
    (
        "screen_game_genre_and_execution",
        ("games/video games","games/mobile games","technology/software","technology/apps","games/gaming hardware"),
        r"\b(?:metroidvania|side[ -]scrolling|first[ -]person shooter|third[ -]person shooter|"
        r"point[ -]and[ -]click|shoot[ ’'\-]*em[ -]up|bullet hell|pixel[ -]art platformer|"
        r"(?:2d|3d|16[ -]bit|8[ -]bit|32[ -]bit) (?:action |adventure |puzzle )?(?:platform\w*|shooter|"
        r"fighting game|video game|arcade game|arcade shooter|survival horror)|survival horror video game|"
        r"fps|real[ -]time strategy (?:video )?game|rogue[ -]?lite (?:game|shooter|platformer)|"
        r"turn[ -]based video game|rhythm video game|mobile (?:puzzle|fighting|simulation|racing) game|"
        r"jeux? vidéo|videogiochi?o?|videojuego[s]?|videospiel[e]?)\b",
        r"\b(?:Steam|Unity|Unreal Engine|Godot|Windows|MacOS|Linux|gamepad|console[s]?|"
        r"Nintendo|PlayStation|Xbox|Game Boy|Gameboy|controller[s]?|keyboard|"
        r"video[ -]games?|downloadable demo|alpha build|beta build|"
        r"play through|unlock\w+|level[s]?|bosses|combos|screen[s]?|Android|iOS|"
        r"sprites?|single[ -]player|multiplayer|Dreamcast|Sega Genesis|"
        r"pixel art|sprites?|save points?|couch co[ -]op|arcade mode|"
        r"launched on mobile|coming to pc|pc game|mobile devices?|digital release|"
        r"graphics engine|computer game|VR headset|levels over|speedruns?)\b",
    ),
    (
        "screen_game_port_or_controller",
        ("games/video games","technology/software","games/mobile games","games/gaming hardware","technology/apps"),
        r"\b(?:PC video game|Linux game|Windows game|Nintendo Switch|PlayStation ?[1-5]?|Xbox(?: One| Series X| 360)?|"
        r"Game Boy(?: Advance| Color)?|NES cartridge|Sega Genesis|PC game|mobile game|"
        r"Steam game|Android game|iPhone game|console ports?|Steam demo|arcade machine|arcade cabinet)\b",
        r"\b(?:side[ -]scroll\w*|button mapping|button combinations|port(?:ed|ing)|"
        r"run smoothly|joysticks?|arcade buttons?|install|download a copy|"
        r"gameplay|levels|3d action|2d action|demo|animate sprites|touchscreen|"
        r"survival horror|classic arcade|pixel graphics|engine|controller|couch co[ -]op|"
        r"play against|boss fights|cabinets?|hardware|retro computer|"
        r"bombs in game|coins to unlock|character animation|native res\w+|want to release)\b",
    ),
    (
        "short_or_feature_film_crew_and_story",
        ("film & video/", "film & video"),
        r"\b(?:horror short|short of [a-z]+ minutes|film adaptation|ten[ -]minute film|"
        r"12[ -]minute film|graduate film|thesis film|sci[ -]?fi short|student production|"
        r"indie (?:short|feature)|animated film|episodic animation|"
        r"sci[ -]?fi webseries|fictional drama|short animated film|animation series|"
        r"pilot episode|short thriller|short comedy|romantic short)\b",
        r"\b(?:film school|filmmaker[s]?|written by|director[s]?|directed by|"
        r"actor[s]?|actress\w*|shoot[s]?|filming|filmed|camera[s]?|pitch video|"
        r"Festival|edit(?:ing|or)|post[ -]production|vfx|special effects|cast|crew|"
        r"makeup|make.up|story (?:of|about)|tells the story|sound mixing|locations? in|"
        r"sets? in|location scouts?|principal photography|dialogue|film students?)\b",
    ),
    (
        "static_illustration_edition",
        ("art/", "photography/", "publishing/", "crafts/", "comics/"),
        r"\b(?:hardcover collection|collector[’']?s edition book|limited print run|"
        r"screen[ -]printed posters?|art prints?|illustrated calendar|wall calendar|calendar art|"
        r"printed calendar|coffee[ -]table book|sketchbook|catalogue raisonné|picture book|"
        r"childrens book|children[’']s storybook|read[ -]aloud book|colouring book|coloring book)\b",
        r"\b(?:pages?|per month|charcoal|watercolou?r|drawing[s]?|"
        r"print\w+|artwork|writers?|illustrat\w*|artist[s]?|edition|paper|paintings?|"
        r"photograph[s]?|full[- ]bleed|large format|images?|month[s]?|"
        r"portrait[s]?|by hand|reading|children aged|"
        r"poems?|short stories|pen[ -]and[ -]ink|chapter[s]?|painting[s]?|"
        r"all ages)\b",
    ),
    (
        "musical_performance_named_recording",
        ("music/", "music", "theater/", "dance/", "performing arts"),
        r"\b(?:live studio recording|CD release|studio sessions?|album recording|orchestral recording|"
        r"recording vocals|press [0-9]+ (?:vinyl|copies)|recording (?:our|my) (?:debut|first|second)|"
        r"record a new EP|limited edition LP|dubplate|new single|debut single|"
        r"full[ -]length record|full[ -]length cd|original music video|audio master|choir recording|"
        r"soundtrack album|master my music)\b",
        r"\b(?:audiences?|instrumental|music|melod\w+|piano|guitar|record (?:label|studio)|"
        r"songs?|artist[s]?|singer[s]?|track[s]?|musicians?|quartet|orchestra|"
        r"vocals|lyric[s]?|music video|video production|vocals?|voice|living rooms?|"
        r"jazz|trumpet|opera|country music|choir|concerts?|stage|venues?|rehears\w+)\b",
    ),
]

native.PATTERNS = [(name, prefixes, re.compile(medium,re.I), re.compile(extra,re.I))
    for name,prefixes,medium,extra in specific]
# Explicit crossover or tools that could make tabletop maps go to review.
native.HOLD = re.compile(
    native.HOLD.pattern[:-3] + r"|digital map|cartographer|virtual tabletop|vtt|foundry vtt|"
    r"scenario generator|card deck|supplement|campaign guide|miniature[s]?|standee[s]?|"
    r"print and play|print.and.play|paper miniatures|physical (?:version|edition|adaptation)|"
    r"accessory for (?:gamers|tabletop)|quests? for your|card battles?)\b",
    re.I,
)

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("decided_ids", type=Path)
    parser.add_argument("output", type=Path)
    native.execute(parser.parse_args())
