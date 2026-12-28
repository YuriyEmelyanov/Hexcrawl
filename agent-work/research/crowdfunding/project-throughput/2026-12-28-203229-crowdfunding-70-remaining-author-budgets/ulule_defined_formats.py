"""Reconcile native launch identity, then read original non-target outputs in multiple author fields."""
import re
from pathlib import Path
import sys
import ulule_production as base

# Each rule names a concrete source medium, an independent implementation
# witness, and a different end result or delivery. Game words in adjacent
# fields suppress the automated verdict.
LANG_RISK=base.word(r"meneur de jeu|maitre du jeu|joueurs? de jeu|jeu de role|rpg|rpgs|"
                    r"histoire interactive|scenario interactif|fiction interactive|"
                    r"univers de jeu|gamebook|jdr|avec votre groupe de joueurs|"
                    r"tableau de rencontres aleatoires|univers a explorer|"
                    r"relance de la campagne|seconde campagne pour|premiere campagne de financement|"
                    r"projet deja finance|nouvelle version du jeu|jeu grandeur nature|"
                    r"live action roleplay|complement du jeu|tarot|cartes oracles")
SPEC=(
    ("book_linear", r"roman (?:policier|historique|autobiographique|jeunesse|d.amour|graphique)|"
     r"mon (?:premier|deuxieme|nouveau) roman|livre de (?:cuisine|poesie|temoignages|recettes)|"
     r"bande dessinee (?:historique|jeunesse|documentaire)|recueil (?:poetique|de nouvelles|de poemes)|"
     r"mon autobiographie|carnet de voyage|livre illustre pour enfants|livre de litterature|"
     r"album (?:pour enfants|jeunesse)|livre jeunesse|ouvrage litteraire|"
     r"livre autobiographique|mes memoires|livre photographique",
     r"ecriva\w*|lecteur\w*|accompagner la lecture|illustra\w*|narrat\w*|"
     r"premieres pages|manuscrit|page\w*|chapitre\w*|auteur\w*|citation\w*|"
     r"edition photographique|photographie\w*|couv\w*|texte|poesie|ecrit",
     r"impression|exemplaires?|tirage|reliure|dedicac\w*|edition papier|"
     r"distribution|lecteurs?|imprime\w*|librair\w*|depot legal|"
     r"lire|livraison|envoi postal|lecture aux enfants|"
     r"vous recevr\w*|format pdf|isbn"),
    ("linear_movie", r"un (?:film documentaire|court.metrage|long.metrage)|"
     r"notre (?:premier |prochain )?(?:film|court.metrage|long.metrage)|"
     r"le film raconte|film (?:documentaire|de fiction|d.animation)|"
     r"documentaire (?:animalier|sur |historique|de television)|"
     r"documentaire qui|film (?:court|long) metrage|"
     r"production d.un film|la realisation du documentaire|"
     r"film\.documentaire|un film sur",
     r"scenar\w*|realisateur\w*|realisatrice\w*|camera|tournage|"
     r"storyboard|scenes?|montage|producteur\w*|post.production|"
     r"plans de tournage|cadreur\w*|capture d.images|prises de vues|"
     r"comediens?|acteurs?|du film|une camera|chef operateur",
     r"projection|dvd|blu.ray|copie numerique|en festival|"
     r"sous.titrage|dans les cinemas|dans les salles|"
     r"festival de cinema|liens? de visionnage|"
     r"vous pourrez voir|remise des copies|premiere du film|"
     r"soutenir la realisation|tournage du film"),
    ("performed_music", r"notre (?:premier|nouveau|nouvel|prochain) (?:album|ep|cd)|"
     r"mon (?:premier|nouveau|nouvel|prochain) (?:album|ep|cd)|"
     r"album de (?:musique|jazz|chansons)|"
     r"enregistr\w* notre (?:disque|album|premier album)|"
     r"enregistr\w* (?:un album|un disque|mon album|un premier album)|"
     r"vinyle de notre album|album acoustique|disque de musique",
     r"compositeur\w*|pianiste\w*|guitare|musiciens?|doubles cordes|"
     r"studio|mastering|chanteu\w*|piano|chansons?|"
     r"enregistrement|ingenieur du son|batterie|mixage|"
     r"tournee|composition|demonstration acoustique",
     r"telechargement|disque vinyle|support cd|vinyle|album en cd|"
     r"dedi\w*|exemplaire|livret|pochette|sortie de l.album|"
     r"pressage|fabrication du cd|sortie officielle|"
     r"disponible sur|ecoutez|livraison des cd|duplication"),
    ("public_stage_and_art",r"notre spectacle|piece de theatre|"
     r"comedi\w* musicale|concert de (?:jazz|chambre|musique classique)|"
     r"spectacle (?:de danse|de marionnettes|de cirque|musical)|"
     r"exposition (?:de peintures|de photographies|photographique|collective)|"
     r"exposition au musee|festival de (?:musique|danse|cinema|theatre)|"
     r"lecture publique|sur les planches|tournee musicale",
     r"artistes?|musiciens?|comediens?|choregra\w*|theatre|"
     r"entre en scene|costumes|galerie|vernis\w*|repetition\w*|"
     r"chef d.orchestre|installation|mise en scene|danseurs?|salle|tournant",
     r"billet\w*|places? pour|representations?|tournee|"
     r"vernissage|expo\w* ouverte|le public|les spectateurs|"
     r"accueillir les artistes|projections?|presentation sur scene|"
     r"accueil du public|salle de spectacle"),
    ("food_place_or_deliverable",r"ouvrir (?:un restaurant|un cafe|une boulangerie|une epicerie)|"
     r"restaur\w* solidaire|notre (?:restaurant|cafe|boulangerie|patisserie|fromagerie|brasserie)|"
     r"notre food truck|production (?:de fromages?|de biscuits?|de biere|de chocolat)|"
     r"cafe associatif|une micro.brasserie|cuisine de rue|cuisine du monde a emporter",
     r"plats?|ingredients?|levure|artisan\w*|ferment\w*|farine|"
     r"ingredients|benevol\w*|fabric\w*|cuisin\w*|brass\w*|"
     r"four a pain|barista|mouture|cuisson|petriss\w*|recett\w*",
     r"servi\w* en salle|repas|clients?|menus?|a emporter|bouteille|"
     r"degustation|produits alimentaires|horaires d.ouverture|"
     r"aux habitants|vous pourrez acheter|faire livrer|stand de vente|"
     r"venir gouter|boissons?|viennoiseries"),
    ("ornaments_or_craft",r"bougies parfumees|bougies artisanales|savons? artisanaux|"
     r"bijoux (?:artisanaux|en bois|en argent|faits main)|"
     r"trousse (?:de toilette|de couture)|"
     r"robes (?:sur mesure|de mariee)|vetements? (?:de sport|en lin|pour enfants)|"
     r"atelier de couture|atelier de ceramique|"
     r"sacs (?:en cuir|en toile|en tissu)|chaussures? (?:de course|de sport)|"
     r"objets en ceramique|poterie artisanale",
     r"fabric\w*|atelier|main|a la main|tissu|coton|"
     r"cuisson|moul\w*|model\w*|argile|terre cuite|creations?|bois|"
     r"bronze|bague|boucles d.oreilles|verre|decoupage",
     r"livrai\w*|soutenir l.atelier|mes clients?|vos commandes|"
     r"expedi\w*|boutique|vente en ligne|"
     r"offrir|quatre parfums|bijou|vendu\w*|emball\w*|"
     r"production locale|trouver nos|recevoir|un lot de"),
    ("documented_sport_or_civic_work",
     r"participer au championnat|championnat de france|championnat du monde|"
     r"competition de danse|tournoi de football|tournoi de tennis|"
     r"financer notre voyage scolaire|voyage (?:pedagogique|scolaire)|"
     r"participer au marathon|inscrire au marathon|restauration du village|"
     r"financement du voyage|mettre aux normes notre local",
     r"entrain\w*|competition\w*|athlet\w*|ecolier\w*|"
     r"eleves|encadrant\w*|enseignant\w*|gymnase|tournoi|"
     r"equipe|participants?|logement|hebergement|classe|"
     r"jeunes|deplacement|handicap|delegation",
     r"billets|avion|trains?|inscription|stages?|jours de|transport|"
     r"frais|logement|hebergement|equipement|habillement|"
     r"repas|transports? en commun|reservation|groupes? scolaires?"),
)
RULES=[(k,base.word(a),base.word(b),base.word(c)) for k,a,b,c in SPEC]

def examine(row):
    title=base.clean(row.get("title"))
    pitch=base.clean(row.get("pitch"))
    story=base.clean(row.get("campaign_description") or row.get("project_description"))
    uses=base.clean(row.get("campaign_uses") or row.get("project_uses"))
    rewards=[base.clean(r.get("description")) for r in row.get("public_reward_descriptions") or []]
    full=" ".join((title,pitch,story,uses,*rewards))
    if len(story)<155:
        return None
    if base.RISK.search(full) or base.RED_FLAGS.search(full) or LANG_RISK.search(full):
        return False
    scope=title+" "+pitch+" "+story[:480]
    tail=" ".join((uses,*rewards,story[170:]))
    candidates=[]
    for rule, shape, operation, delivery in RULES:
        main=shape.search(scope)
        if not main:
            continue
        op=next((x for x in operation.finditer(story) if x.group() not in main.group()),None)
        shipped=next((x for x in delivery.finditer(tail)
                      if op and x.group()!=op.group() and x.group() not in main.group()),None)
        if not shipped:
            continue
        # The parallel short and full sources retain the original date,
        # project ID, evidence offsets and references to this operation.
        candidates.append((rule,main.group(),op.group(),shipped.group(),
                           tail[max(0,shipped.start()-32):shipped.end()+52]))
    return candidates[0] if len(candidates)==1 else None
if __name__=="__main__":
    base.test=examine
    base.main(*map(Path,sys.argv[1:]))
