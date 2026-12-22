"""Use archived primary Gamefound blurbs and original dated campaign identities."""
import json
import re
from collections import Counter
from pathlib import Path


def p(text):
    return re.compile(text, re.I)


SCOPE = p(r"\b(?:hexcrawl\w*|hex[ -]crawl\w*|regional maps?|hex[ -]tiles?|"
          r"regional hex\w*|world[ -]building tools?|map edit\w*|map generat\w*|"
          r"table[ -]top RPG|TTRPG|TRPG|taletop role[ -]?play\w*|"
          r"role[ -]?play\w*|RPG|rollenspiel|jeux? de r[oô]le|"
          r"gra fabularna|5E|dungeons & dragons|D\s*&\s*D|"
          r"Pathfinder|OSR|OSE|miniatures and a campaign|"
          r"physical and digital gaming|mixed rewards|setting supplement|"
          r"gamebook(?:s)?|campaign setting)\b")


RULES = (
    (
        "board_game_mechanics",
        p(r"\b(?:board[ -]?game|card[ -]?game|boardgame|euro[ -]?game|worker[ -]placement|"
          r"kartenspiel|gra planszowa|jeu de plateau|jeu de cartes|"
          r"trick[ -]taking|roll[ -]and[ -]write|deck[ -]?builder|deck[ -]?build(?:er|ing)?|"
          r"asymmetrical strategy|social deduction|battler|party game|"
          r"game of area control|engine[ -]building|dexterity game|"
          r"TCG|trading card game|kolekcjonerska gra karciana|"
          r"juego de mesa|juego de cartas|jeu de société)\b"),
        p(r"\b(?:players?|(?:1|2) to (?:[2-9]|1\d)|[1-9][–-][2-9]|victory|"
          r"victory points|cooperat\w*|co[ -]op|compet\w*|recruit\w*|"
          r"conquer\w*|taking control|asymmet\w*|(?:claim|earn|score)\s+|"
          r"powers?|race\w*|choos\w*|collect\w*|resource\w*|"
          r"deck[s ]|boosters?|cards?|rounds?|turns?|take turns|"
          r"duel\w*|combin\w*|puzzl\w*|boss\w*|racing|campaign board|followers|"
          r"spielen|spieler\w*|spielst|joueurs?|joueuses?|jouez|"
          r"juga\w*|gracze|gracz|ambiance|hand management)\b"),
    ),
    (
        "historical_or_tactical_wargame",
        p(r"\b(?:wargame|war game|tactical battle|tabletop skirmish|wargaming game|"
          r"hexagonal battlefield|hexagons? and counters|tactical system|"
          r"kriegsspiel|jeu de guerre|skirmish game)\b"),
        p(r"\b(?:battalion\w*|squads?|battles?|troops|armies|"
          r"commander\w*|military|historical|counters|"
          r"regiments?|napoleonic|world war [12i]+|battlefield|"
          r"frontlines?|infantry|tanks|aerial combat|combat resolution|"
          r"friendly faction|opponents?|siege|solitaire army)\b"),
    ),
    (
        "physical_accessory_or_material",
        p(r"\b(?:premium sleeves|card sleeves|terrain trays|magnetic card trays|"
          r"modular holder\w*|tabletop terrain|3d (?:printed|printable) "
          r"(?:scenery|terrain|models?|miniatures)|"
          r"battle mat\w*|play[ -]?mats?|sculpted dungeon doors|"
          r"hand[ -]painted modular terrain|hobby paint|"
          r"game tables?|miniature paints?|carry bags?|fundas premium|"
          r"miniature sets?|resin miniatures|acrylic stands?)\b"),
        p(r"\b(?:magnetic|magnetized|physical|hand painted|"
          r"cards?|playing space|modular|wood|printed|"
          r"acrylic|resin|colour|colors?|dyes?|wear|scale|mm|"
          r"figurines?|ink|primer|compatible|organize|"
          r"put away|storage|display|hang|paint|shelf|size|"
          r"customizable|customise|tables?|cultured|market)\b"),
    ),
    (
        "positive_local_dungeon_or_arena",
        p(r"\b(?:boss[ -]?battl\w*|arena combat|dungeon[ -]?crawler card game|"
          r"dungeon[ -]?crawl (?:card game|board game)|"
          r"(?:cooperative|asymmetric) survival game)\b"),
        p(r"\b(?:inside (?:a|the|one)\s+|dungeon|arena|castle|sewer|"
          r"fighters?|tactical combat|monsters?|fixed|boss|fighting|puzzle|"
          r"turn[ -]based combat|each match|house|hero\w*|win\w*|"
          r"ruins|siege|locked room|asymmetric|enemies)\b"),
    ),
)


def verdict(row):
    summary = row.get("summary","")
    title = row["name"]
    body = title + " " + summary
    if len(summary) < 30 or SCOPE.search(body):
        return None
    if not row.get("native_id") or not row.get("url") or not row.get("ref"):
        return None
    for label, named, detail in RULES:
        if a := named.search(body):
            for b in detail.finditer(summary):
                if a.start() < len(title)+1 or (b.start()+len(title)+1 >= a.end() or b.end()+len(title)+1 <= a.start()):
                    return f"E:verified_{label}", f"{a.group()} | {b.group()}"
    return None


if __name__ == "__main__":
    path = Path(__file__).parent
    original = json.loads((path / "run072443-gf-pending.json").read_text())
    rows, rest = [], []
    for row in original:
        outcome = verdict(row)
        if not outcome:
            rest.append(row)
            continue
        category, reason = outcome
        rows.append(dict(platform="Gamefound",native_id=row["native_id"],launch_year=int(row["original_start_utc"][:4]),
                         launch_utc=row["original_start_utc"],title=row["name"],source_url=row["ref"],
                         canonical_url=row["url"],status=category,
                         basis="Creator description identifies "+reason,
                         original_text_sha256=row.get("source_sha256")))
    (path / "0924-gf-reconsidered.json").write_text(json.dumps(rows,ensure_ascii=False))
    print(len(original),len(rows),len(rest),dict(Counter(r["status"] for r in rows)))
