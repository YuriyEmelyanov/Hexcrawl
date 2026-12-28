"""Reconcile five specific campaign costs from the retained French source cards."""
from pathlib import Path
import sys
import ulule_production as base

BUDGET=base.word(r"servir\w*|permettr\w*|frais|cout|budget|payer|financer|"
                 r"contribution|achat|acheter|couvrir|depenser|depenses")
PROTECT=base.word(r"jeux? de cartes|jeu d.aventure|jeux? numeriques?|"
                  r"jeux? de plateau|livre.jeu|murder party|escape game|"
                  r"personnages? a jouer|jeu immersif|simulation ludique|jeu de societe")
FAMILIES=(
 ("specific_animal_treatment",
  r"refuge pour animaux|refuge animalier|association de protection animale|"
  r"faire operer (?:mon|ma|notre)|animaux abandonnes|chiens errants",
  r"frais veterinaires|sterilisation des chats|nourriture des animaux|"
  r"consultations veterinaires|operer (?:notre|mon) chien|achat de croquettes"),
 ("specific_aid_delivery",
  r"collecte alimentaire|aide alimentaire|banque alimentaire|distribuer des repas|"
  r"maraudes? pour les sans.abri|distribu\w* des (?:v\w*tements|repas|colis)",
  r"achat de denrees|achat de nourriture|achat de vivres|"
  r"achat de couvertures|achat de repas|cout des repas|payer les repas"),
 ("equipment_for_clinical_service",
  r"un cabinet dentaire|cabinet de kine|centre de soins|centre medical|"
  r"renover le dispensaire|construction d.un dispensaire|campagne de vaccination",
  r"fauteuil dentaire|materiel de soins|acheter des vaccins|"
  r"materiel medical|achat de medicaments|materiel steril\w*"),
 ("replacement_public_building_part",
  r"renover (?:la|les|le|notre) (?:toiture|salle|batiment|local|atelier|temple|eglise)|"
  r"renovation (?:du toit|de la toiture)|restaurer (?:une|la|l.) (?:chapelle|eglise|salle communale)",
  r"un devis de couvreur|achat de (?:tuiles|ardoises|poutres)|"
  r"materiaux de construction|payer les artisans|travaux de charpente|changement des fenetres"),
 ("museum_or_gallery_show",
  r"exposition (?:de photographies|photo|artistique|de peintures)|"
  r"exposer mes (?:photographies|peintures)|accrocher mes tableaux",
  r"tirages photographiques|l.encadrement des|cout des tirages|"
  r"achat de cadres|location de la galerie|location du lieu d.exposition"),
)
RULES=[(key,base.word(a),base.word(b)) for key,a,b in FAMILIES]

def test(row):
    title=base.clean(row.get("title"))
    pitch=base.clean(row.get("pitch"))
    story=base.clean(row.get("campaign_description") or row.get("project_description"))
    uses=base.clean(row.get("campaign_uses") or row.get("project_uses"))
    rewards=" ".join(base.clean(x.get("description")) for x in row.get("public_reward_descriptions") or [])
    full=" ".join((title,pitch,story,uses,rewards))
    if any(regex.search(full) for regex in (base.RED_FLAGS,base.RISK,PROTECT)):
        return False
    if len(story)<155 or len(uses)<40 or not BUDGET.search(uses):
        return None
    results=[]
    for rule,subject,cost in RULES:
        main=subject.search(" ".join((title,pitch,story[:1200])))
        amount=cost.search(uses)
        if main and amount:
            edge=max(0,amount.start()-45)
            results.append((rule,main.group(),"explicit campaign goal paired with cost",amount.group(),uses[edge:amount.end()+45]))
    return results[0] if len(results)==1 else None


if __name__=="__main__":
    base.test=test
    base.main(*map(Path,sys.argv[1:]))
