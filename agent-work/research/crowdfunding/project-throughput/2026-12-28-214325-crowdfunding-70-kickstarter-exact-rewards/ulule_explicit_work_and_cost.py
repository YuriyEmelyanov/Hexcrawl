"""Resolve French original offers when the allocation names a particular activity already introduced."""
from pathlib import Path
import sys
import ulule_production as base
from ulule_defined_formats import LANG_RISK

FAMILIES=(
 ("in_person_appearance_show",
  r"jouer (?:en concert|sur scene)|"
  r"concert de lancement|concert acoustique|concert en plein air|"
  r"j.organise (?:un concert|une exposition)|"
  r"nous invitons .{0,30} sur scene|"
  r"participer a (?:cette|notre|la) representation|"
  r"un spectacle de (?:danse|theatre|clown|marionnettes)|"
  r"spectacle (?:de fin d.annee|jeune public|theatral|ouvert au public)",
  r"tickets? d.entree|billets? de spectacle|billets? de concert|"
  r"location (?:de la salle|d.une scene|de la scene|"
  r"de la sonorisation|de la lumiere)|"
  r"(?:payer|remuner\w*) .{1,35}(?:artistes?|techniciens?|"
  r"musiciens?|eclairagistes?)|"
  r"frais (?:de son|de deplacement|de repas|de location)"),
 ("classes_with_equipment_or_teacher",
  r"des ateliers (?:d.ecriture|de photographie|de danse|"
  r"de couture|de patisserie|de cuisine|de dessin|de peinture)|"
  r"formations? (?:a la couture|de photographie|de musique)|"
  r"atelier d.(?:art plastique|illustration|initiation a la)|"
  r"atelier de (?:poterie|ceramique|modelage) pour",
  r"l.achat du materiel|location d.une salle|"
  r"(?:achat|location) (?:de pinceaux|des fournitures|"
  r"de la salle|de tabliers|d.outils|des outils)|"
  r"financement des intervenants|"
  r"payer (?:les formateurs|un professeur|les professeurs)|"
  r"cout des intervenants|materiel pedagogique"),
 ("physical_clothing_order",
  r"(?:collection|serie) de (?:t.shirts|manteaux|foulards|pantalons|tabliers)|"
  r"des t.shirts (?:brodes|imprimes)|"
  r"des (?:robes|sacs) (?:artisanaux|sur mesure)|"
  r"une marque de (?:vetements|t.shirts|sacs|chaussures)|"
  r"(?:sommes|je suis) (?:createur|creatrice) de vetements",
  r"buy|tissu|frais d.impression|emballages?|"
  r"frais de confection|cout de fabrication|"
  r"premieres matieres|frais de port|"
  r"prix des matieres premieres|"
  r"achat de tissu|stock de tissu|machines a coudre"),
 ("new_venue_hardware",
  r"epicerie (?:de quartier|solidaire|en vrac|ambulante)|"
  r"des produits (?:locaux|en vrac|artisanaux)|"
  r"restauration rapide|food.truck|restaurant de quartier|"
  r"pizzeria|cafe associatif|biscuiterie|"
  r"faire notre propre pain|nouvelle brasserie",
  r"amenagement du local|equipement de cuisine|"
  r"gros travaux|travaux d.amenagement|"
  r"materiel frigorifique|materiel de cuisine|"
  r"machine a cafe|materiel de restauration|"
  r"investir dans le materiel|"
  r"fournitures pour la cuisine|une chambre froide|"
  r"tables et chaises|location du local|un four professionnel"),
 ("exact_documentary_or_series",
  r"film documentaire (?:sur|de)|"
  r"un webdocumentaire|"
  r"une serie documentaire|episode documentaire|"
  r"documentaire de (?:long|court) metrage|"
  r"realiser des films|filmer le parcours|"
  r"court.metrage (?:comedie|documentaire|dramatique|historique|musical)",
  r"materiel de tournage|location d.une camera|"
  r"frais de montage|frais de tournage|frais de post.production|"
  r"montage sonore|frais de deplacement pour le tournage|"
  r"payer (?:les acteurs|la monteuse|le monteur|les comediens)|"
  r"sous.titrage|prises de son"),
 ("school_or_team_finite_trip",
  r"(?:faire|financer|participer a) (?:une|un|notre) (?:voyage|sortie|sejour)|"
  r"participer au (?:championnat|tournoi|marathon|rallye)|"
  r"notre equipe participe|defendre nos couleurs|"
  r"rencontre sportive|voyage (?:de classe|scolaire|pedagogique)",
  r"frais de transport|frais d.hebergement|"
  r"achat de billets|reservation (?:du train|de l.hotel)|"
  r"logement et transport|billets? d.avion|"
  r"frais de sejour|prix du sejour|"
  r"prise en charge des frais|les deplacements|payer l.inscription"),
 ("published_tangible_book_or_art",
  r"mon (?:livre d.art|album photo|recueil de poemes)|"
  r"un (?:livre d.art|album photo|recueil de poesie|ouvrage de photographies|"
  r"livre illustre pour enfants)|"
  r"financer le tirage|"
  r"un exemplaire (?:du roman|du recueil|de ce livre)|"
  r"une revue (?:litteraire|annuelle)|"
  r"la parution de (?:ce|mon|notre) (?:livre|roman|album|magazine)",
  r"l.impression|frais (?:de correction|d.impression|de mise en page)|"
  r"frais de publication|frais de maquette|financement du graphisme|"
  r"correction du manuscrit|frais d.envoi|travail d.illustration|"
  r"le devis de l.imprimeur|frais d.edition"),
)
RULES=[(k,base.word(a),base.word(b)) for k,a,b in FAMILIES]
STRONG=base.word(r"financ\w*|collecte|permett\w*|frais|frais de|"
                 r"la somme|a quoi .{0,45} servira|aider|contribu\w*|"
                 r"votre soutien|prix|cout\w*|achat|acheter|"
                 r"renover|amenager|les fonds|budget|payer")
ADJACENT=base.word(r"bibliotheque de jeux|jeux de plateau|"
                   r"escape game|jeux de societe|jeux en realite virtuelle|"
                   r"univers de jeu|murder party|"
                   r"magasin de jeux|cafe jeux|livre.jeu|role play|"
                   r"permet de jouer|jeu immersif|"
                   r"equipement militaire|replique d.arme")

def test(row):
    title=base.clean(row.get("title"))
    pitch=base.clean(row.get("pitch"))
    story=base.clean(row.get("campaign_description") or row.get("project_description"))
    uses=base.clean(row.get("campaign_uses") or row.get("project_uses"))
    if not (len(story)>180 and len(uses)>55):
        return None
    if any(regex.search(" ".join((title,pitch,story,uses))) for regex in (base.RED_FLAGS,LANG_RISK,ADJACENT)):
        return False
    if not STRONG.search(uses):
        return None
    offer=title+" "+pitch+" "+story[:1800]
    matches=[]
    for group,output,spend in RULES:
        main=output.search(offer)
        cost=spend.search(uses)
        if main and cost:
            matches.append((group,main.group(),"distinct work introduced by campaign author",cost.group(),
                            uses[max(0,cost.start()-35):cost.end()+47]))
    return matches[0] if len(matches)==1 else None


if __name__=="__main__":
    base.test=test
    base.main(*map(Path,sys.argv[1:]))
