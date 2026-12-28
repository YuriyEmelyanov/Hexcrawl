"""Resolve French original offers tied to named physical procurement or travel costs."""
from pathlib import Path
import sys

import ulule_production as base
from ulule_defined_formats import LANG_RISK
from ulule_explicit_work_and_cost import ADJACENT

AIM = base.word(
    r"achat|acquisition|cout|budget|charges|financer|fabrication|frais|"
    r"location|obtention|payer|prix|remuneration|renovation|travaux|remplacement"
)
PURPOSES = (
    ("equipment_for_special_education", r"ecole primaire|classe de maternelle|salle de classe|ecole maternelle",
     r"fournitures scolaires|mobilier scolaire|tableaux scolaires|tables et chaises|manuels scolaires|classes mobiles"),
    ("veterinary_health_supply", r"refuge pour (?:les |des )?(?:chiens|chats|animaux)|chiens abandonnes|chats errants|animaux abandonnes",
     r"soins veterinaires|frais veterinaires|croquettes|vaccination|sterilisation|enclos pour"),
    ("specific_room_insulation", r"isolation thermique|renovation energetique|reparer le toit|rehabilitation des locaux",
     r"panneaux isolants|isolant thermique|isolation de la toiture|changement des fenetres|nouvelle toiture|travaux de chauffage"),
    ("craft_baking_procurement", r"patisserie artisanale|pain au levain|production de biscuits|fabrication de chocolats|boulangerie",
     r"four a pain|four professionnel|moule a chocolats?|achat de farine|premiere fournee|fournisseur de cacao|petri[nr]"),
    ("school_or_social_group_trip", r"voyage scolaire|colonie de vacances|echange scolaire|sejour linguistique|classe de mer|sortie de classe",
     r"car de tourisme|billets de train|billets d.avion|transport en car|logement|nuit a l.hotel|frais de transport"),
    ("physical_competitive_sports", r"gymnastique artistique|competitions? de judo|championnat de france de|championnat d.europe de|championnat du monde de|course cycliste",
     r"licence sportive|inscription au championnat|frais d.inscription|inscriptions? aux|equipement de protection|tenues de competition|inscription a la course|frais de voyage"),
    ("news_documentary_publication", r"publication de notre revue|magazine de photographie|livre de photographies|photographies argentiques|reportage photographique",
     r"developpement des pellicules|tirage photographique|impression de la revue|achat de pellicules|papiers? photo|tirage des photos|reliure"),
    ("venue_or_instrument_purchase", r"ecole de musique|cours de musique|choeur d.enfants|choeur de chambre|jazz band|orchestre symphonique",
     r"partitions pour|achat des partitions|instruments de musique|location de salle|location de la salle|d.un piano|d.un violon"),
    ("physical_bicycle_workshop", r"reparation de velos|atelier de reparation|atelier velo|atelier cycliste|recycler des velos",
     r"pieces detachees|pieds? d.atelier|demonte.?pneus|stock de pneus|l.outillage|les outils?|outils de reparation"),
    ("independent_live_performance", r"spectacle de cirque|troupe de danse|troupe de theatre|fanfare|comedie musicale",
     r"cachets des|frais de costumes|costumes de scene|location du theatre|location de la salle|location d.une salle|location de materiel de sonorisation"),
    ("locally_installed_food_service", r"cantine de quartier|cantine scolaire|cantine solidaire|repas pour les sans.abri|repas aux sans.abri",
     r"assiettes et couverts|ustensiles de cuisine|achat des aliments|denrees alimentaires|local pour la cuisine|nouvelle cuisine"),
    ("actual_equestrian_club", r"centre equestre|ecurie associative|club equestre|chevaux de club|equi.?therapie|club hippique",
     r"entretien des boxes|mangeoires|achat du foin|foin pour|baremes veterinaire|clotures des pres|sellerie|paille pour"),
    ("tangible_audio_recording", r"disque de jazz|album de jazz|album de chansons|album de reprises|disque vinyle|premier e\.p\.",
     r"remuneration des musiciens|frais de mixage|frais de mastering|fabrication des cd|pressage des vinyles|pressage vinyle|location du studio"),
)
RULES = [(label,base.word(output),base.word(expense)) for label,output,expense in PURPOSES]


def test(row):
    title, pitch = (base.clean(row.get(key)) for key in ("title", "pitch"))
    story = base.clean(row.get("campaign_description") or row.get("project_description"))
    uses = base.clean(row.get("campaign_uses") or row.get("project_uses"))
    if not (len(story)>140 and len(uses)>35):
        return None
    full = " ".join((title,pitch,story,uses,*(base.clean(x.get("description")) for x in row.get("public_reward_descriptions") or [])))
    if any(regex.search(full) for regex in (base.RED_FLAGS, LANG_RISK, ADJACENT)):
        return False
    matches = []
    for label, subject, expense in RULES:
        main = subject.search(" ".join((title,pitch,story[:1100])))
        if not main:
            continue
        for line in uses.split(". "):
            if (cost := expense.search(line)) and (anchor := AIM.search(line)) and abs(cost.start()-anchor.start()) <= 96:
                matches.append((label,main.group(),"specific product or service confirmed by original budget",cost.group(),
                                line[max(0,cost.start()-35):cost.end()+45]))
                break
    return matches[0] if len(matches)==1 else None


if __name__=="__main__":
    base.test=test
    base.main(*map(Path,sys.argv[1:]))
