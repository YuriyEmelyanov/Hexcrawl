"""Find positively asserted single offers in the French Ulule pitch ledger."""
from collections import Counter
import json
import re
import sys
import unicodedata
from pathlib import Path
def normalize(text):
    return "".join(char for char in unicodedata.normalize("NFKD", text.casefold())
                   if not unicodedata.combining(char))
RULES = [
    ("food_venue", r"boulangerie|patisserie|chocolaterie|epicerie|restaurant|food.truck|pizzeria|creperie|microbrasserie|torrefaction|poissonnerie|boucherie|fromagerie|glacier|confiserie",
     r"ouvr\w*|ouverture|install\w*|reouvr\w*|creation|creer|fournil|farine|boulanger\w*|patisser\w*|chocolat\w*|plats?|service|emporter|menu|cultiv\w*|magasin|magasins|artisan\w*|frais|crepes|gaufres|gourmand\w*|circuit court|produits locaux|zero dechet|alimenta\w*|cuisi\w+|cuisson|labo\w*|degust\w*|restaurant\w*|barista|ferment\w*|brassa\w*|bieres?"),
    ("music_recording", r"premier album|nouvel album|nouveau disque|premier disque|premier ep|nouvel ep|release party|vinyle|album en construction|cd|enregistrement",
     r"enregistr\w+|mixage|mastering|musiqu\w+|studio|musiciens?|orchestre|groupe|chant\w*|composit\w*|sonor\w*|musical\w*|concert\w*|symphon\w*|financer (?:mon|notre|le) (?:premier |nouvel )?album|sortie de (?:notre|mon) (?:premier |nouvel )?album"),
    ("cinema_production", r"court.metrage|long.metrage|documentaire|film de fin d.etudes|film d.animation|film etudiant|post.production|cinema documentaire|festival de films",
     r"tournage|montage|projection|sortie (?:du|de notre) film|acteurs?|actrices?|cine\w+|realisateur\w*|realisatrice\w*|realis\w* (?:un|le|ce|notre) film|documentaire|coproduct\w+|post.production|scenar\w*|court.metrage|long.metrage|equipe du film"),
    ("humanitarian_transport", r"minibus|bus scolaire|camion solidaire|camion frigorifique|velo.cargo|bibliobus|transport scolaire|ambulance|bus associatif",
     r"ecole\w*|associa\w*|enfants?|eleves?|etudiant\w*|recolt\w*|medic\w*|handicap\w*|mobilite|commune|securite|achat|equip\w*|transform\w*|collect\w*|acquerir"),
    ("sport_participation", r"marathon|trail solidaire|traversee a velo|defi cycliste|championnats?|competition sportive|tournoi de football|raid aventure|semi.marathon|ultra.trail|triathlon",
     r"courir|course\w*|sportif\w*|sportiv\w*|equipe\w*|athlet\w*|entrain\w*|sport|kilometres?|particip\w*|cyclis\w*|cyclabl\w*|velos?|entrain\w*|piste|descentes?|competition|velo\w*|equipement"),
    ("readable_publication", r"livre de recettes|livre de photographies|recueil de poesie|recueil de poemes|livre de cuisine|ouvrage photographique|photobook|biographie|album jeunesse|revue (?:independante|culturelle|litteraire)|magazine (?:independant|sportif|local|culinaire)|fanzine (?:musical|culinaire)",
     r"impression|photogra\w+|publication|editorial\w*|editi\w+|illustr\w+|pages?|recett\w+|culinair\w+|exemplaires?|sortie|librair\w+|lect\w*|abonn\w*|numero|poes\w*|poem\w*|auteur\w*|ecriv\w*"),
    ("physical_clothing", r"collection de vetements|robe de mariee|lingerie|maillots? de bain|chaussures?|sneakers?|sweat.shirts?|chaussettes?|sacs? a main|maroquinerie|lunettes de soleil|culotte menstruelle|accessoires de mode|jupes? de protection",
     r"tissu|textile\w*|mode|styl\w*|coton|laine|couture|lin|chanvre|fabric\w+|cousu\w*|coudre|patronage|produi\w*|vestiment\w*|createur\w*|taille\w*|collection|cuir|confection\w*|atelier|port\w*|vetement\w*|personnalis\w+|chaus\w*"),
    ("plants_animals_or_venue", r"refuge pour (?:animaux|chiens|chats)|ecole maternelle|creche parentale|centre equestre|ferme pedagogique|atelier ceramique|atelier de poterie|atelier de couture|atelier de menuiserie|jardin partage|jardin pedagogique|jardin urbain|ferme maraichere",
     r"ouvr\w*|creer|creation|plant\w*|jardin\w*|sem\w*|eleves?|pedagog\w*|accueil\w*|espace|especes?|local|terr\w+|aid\w*|animaux|enfants?|solidaire|legum\w*|cultiv\w+|financ\w+|apprendre"),
    ("performing_arts", r"spectacle de danse|festival de danse|festival de musique|festival de theatre|festival de cirque|concert solidaire|production theatrale|piece de theatre|spectacle vivant|comedie musicale|festival de jazz|festival de guitare|theatre itinerant|concert de soutien|spectacle musical",
     r"musiqu\w+|chants?|africain\w*|danse\w*|groupe\w*|choreograph\w+|concert\w*|scene\w*|spectacle\w*|representations?|cultur\w*|theatre\w*|compagnie\w*|public|realisation|program\w+|artis\w+"),
]
HOLD = re.compile(r"\b(?:cartes?|card|jeu\w*|game\w*|ttrpg|jdr|rpg|aventures?|hex\w*|table.?top|livre.jeu|murder|role\w*|lud\w*|collectio[nn]ner|espion\w*|dungeons?|donjon\w*|regles?|fantas\w*|mondes? imagin\w*|actual play|relanc\w*|nouvelle campagne|redite|jeu de societe|board\s*game|jeu video)\b")
def main():
    source = Path(sys.argv[1])
    guards = {json.loads(line)["native_id"] for path in map(Path, sys.argv[2:])
              for line in path.open()}
    rules = [(name, re.compile(rf"\b(?:{title})\b"), re.compile(rf"\b(?:{pitch})\b"))
             for name, title, pitch in RULES]
    tally = Counter()
    for line in source.open():
        row = json.loads(line)
        title, pitch = (normalize(row[key]) for key in ("title", "pitch"))
        if row["native_id"] in guards or HOLD.search(f"{title} {pitch}"):
            continue
        matching = [(name, term.group(), details.group())
                    for name, noun, witness in rules
                    if (term := noun.search(title)) and (details := witness.search(pitch))]
        if len(matching) != 1:
            continue
        name, term, details = matching[0]
        print(json.dumps({**row, "rule":name, "title_match":term, "pitch_match":details}, ensure_ascii=False))
        tally[name] += 1
    print(json.dumps(tally), file=sys.stderr)
if __name__ == "__main__":
    main()
