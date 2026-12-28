"""Resolve a named French campaign output with an explicit, priced production line."""
from pathlib import Path
import re
import sys
import ulule_production as base
from ulule_defined_formats import LANG_RISK

EURO=re.compile(r"\b\d[\d .,]* *(?:€|euros?)|\b\d[\d .,]* *(?:USD|CAD|CHF)\b",re.I)
RISK=base.word(r"murder party|escape game|jeu de societe|bandes? sonores? (?:de |du )?jeu|"
               r"jouer un personnage|jeux? de plateau|jeu a imprimer|livre.jeu|jeux? de cartes|"
               r"jeu video|jeu d.aventure|programme interactif|produit derive de jeux?")
OUTPUTS=[
    ("audio_press_run",r"album en vinyle|album de .{4,38} en vinyle|un disque vinyle|album de chansons|mon album|notre album|un album de jazz|premier album",
     r"pressage (?:a \d+|de \d+|du vinyle|des disques)|mastering|studio d.enregistrement|pressage des vinyles"),
    ("children_reading_edition",r"livre pour (?:les )?enfants|album illustre (?:pour |a destination des )enfants|livre jeunesse|"
                                r"childrens book|children.s book|livres? cartonne[s]? pour enfants|book for young readers",
     r"\d+ exemplaires? (?:du |de ce |de mon )?livres?|impression .{0,55}\d+ pages|frais d.impression|impression de \d+ livres|"
     r"publish \d+ \d+.page (?:softcover|hardcover) books?|printing and binding \d+ copies"),
    ("cinema_fixed_location_production",r"court.metrage|long.metrage|documentaire (?:cinema|sur)|"
                                         r"notre premier documentaire|notre film|mon premier film|premiere projection|docu.serie|feature.length documentary",
     r"louer le materiel|location du materiel|materiel de tournage|frais de post.production|montage sonore|"
     r"equipement lumiere|frais de regie|location de camera"),
    ("hospital_performance_service",r"clowns? a l.hopital|journees? clowns?|clowns? hospitaliers?|ateliers? ludiques? a l.hopital",
     r"une journee supplementaire au chu|remuner\w* (?:les |des )clowns?|interventions? en milieu hospitalier"),
    ("cooked_small_batch_food",r"atelier de cuisine|sauces? artisanales?|production de sauces?|fermentation du pain|"
                               r"biscuits? artisanaux|boisson fermente[e]?",
     r"achat de matieres premieres|volume pour la preparation de|achat de farine|premiere commande d.ingredients|"
     r"premieres cuissons|pots en verre|achat de bouteilles"),
    ("authored_picture_or_print_edition",r"artbook|livre de photographies|illustrations? murales?|tirages? d.art|"
                                          r"poster[s]? illustre[s]?|affiches? serigraphiees?",
     r"impression des affiches|serigraphie|encres? pigmentaires?|frais de (?:tirage|reproduction)|impression du livre"),
    ("real_world_athletic_competition",r"championnat (?:de france|d.europe|du monde)|rallye automobile|cyclotourisme|"
                                        r"marathon de|ironman de|course a la voile",
     r"droits d.inscription|frais d.hebergement|transport de l.equipe|licence sportive|location du bateau"),
    ("physical_therapy_or_material",r"association d.osteopathie|soins osteopathiques|seances? d.osteopathie|cabinet de physiotherapie|"
                                     r"fauteuil roulant|prothese auditive|table de massage",
     r"location de la salle de soins|achat d.une table de massage|financement de la prothese|"
     r"achat du fauteuil|equipement de reeducation"),
]
RULES=[(k,base.word(a),base.word(b)) for k,a,b in OUTPUTS]


def test(row):
    title,pitch=map(base.clean,(row.get("title"),row.get("pitch")))
    story=base.clean(row.get("campaign_description") or row.get("project_description"))
    uses=base.clean(row.get("campaign_uses") or row.get("project_uses"))
    if len(story)<155 or len(uses)<40:
        return None
    rewards=[base.clean(x.get("description")) for x in row.get("public_reward_descriptions") or []]
    joined=" ".join((title,pitch,story,uses,*rewards))
    if any(p.search(joined) for p in (base.RED_FLAGS,base.RISK,LANG_RISK,RISK)):
        return False
    declared=" ".join((title,pitch,story[:900]))
    results=[]
    for group,subject,cost in RULES:
        main=subject.search(declared)
        if not main:
            continue
        for line in cost.finditer(uses):
            local=uses[max(0,line.start()-25):line.end()+70]
            price=EURO.search(local)
            explicit_allocation=base.word(r"le financement (?:va|servira|permettra)|les fonds (?:vont|serviront)|"
                                          r"l.argent permettra|funding is needed|funds will be used|"
                                          r"votre soutien (?:servira|permettra)|a quoi servira la collecte")
            directed=explicit_allocation.search(uses[max(0,line.start()-95):line.start()])
            if price or directed:
                results.append((group,main.group(),"explicit original budget line for the stated output",
                                line.group(),local))
                break
    return results[0] if len(results)==1 else None


if __name__=="__main__":
    base.test=test
    base.main(*map(Path,sys.argv[1:]))
