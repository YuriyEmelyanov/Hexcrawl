"""Isolate civic deliverables in independent original Ulule purpose and spending descriptions."""
from pathlib import Path
import sys
import ulule_production as base

# Keep the original text corpus, campaign and date guards. Look for an
# implemented service with the matching concrete expenditure instead of
# relying on the social-purpose label or on a generic request for donations.
SERVICE_RULES = [
    ("aid_as_actual_meals",
     r"aliment\w*|caritat\w*|benevol\w*|distribu\w*|familles|beneficiaires|aide",
     r"maraudes?|repas (?:chauds?|solidaires?)|colis alimentaires|repas aux sans.abri|"
     r"frigo solidaire|banque alimentaire|distribu\w* des repas",
     r"denrees alimentaires|achats? de nourriture|plats chauds|une soupe|"
     r"colis alimentaire|repas chauds|ingredients|fruits et legumes|conditionnement alimentaire"),
    ("mobility_and_access",
     r"personnes|mobilite|maladie|handicap\w*|handisport|accessibil\w*|enfants|"
     r"associatio\w*|personn\w*|livrai\w*|usagers|equipement",
     r"vehicule adap\w*|vehicule (?:pour le transport|pour l.association)|"
     r"navette (?:solidaire|pour les)|fauteuils? roulants?|"
     r"chiens? guides?|appareils? auditifs?|rampe d.acces",
     r"achat du vehicule|amenagement du vehicule|acquisition d.un vehicule|"
     r"achat d.un fauteuil|acquisition d.un fauteuil|monte.personne|"
     r"rampes? d.acces|lift|transport adapte|prothese|equipement medical"),
    ("actual_veterinary_care",
     r"animaux|chiens?|chats?|refuge|adoption|b[eé]n[eé]vol\w*|rescousse|"
     r"protection|maltrait\w*|spa",
     r"sterilis\w* des chats|sterilis\w* des chiens|refuge pour (?:animaux|chats|chiens)|"
     r"protection des chats errants|protection des animaux|collecte pour les refuges",
     r"frais veterinaires|consultations? veterinaires|sterilis\w*|"
     r"operer les chats|soins des animaux|croquettes|litiere|"
     r"cages de transport|vaccin\w*|ces soins|chirurgie veterinaire"),
    ("community_education_and_improvements",
     r"enfants|formation|classe|education|ecole|eleves|enseign\w*|quartier|"
     r"commune|ville|villages?|public|parents|centre|benevol\w*",
     r"ecole alternative|projet pedagogique|ecole associative|ecole (?:primaire|maternelle)|"
     r"construction de l.ecole|reamenag\w* de l.ecole|renovation de l.ecole|bibliotheque associative",
     r"bureau d.ecolier|ouvrages pedagogiques|salles de classe|salle de classe|"
     r"toiture de l.ecole|livres scolaires|travaux de peinture|"
     r"achats? de (?:fournitures|materiels?) (?:scolaires?|pedagogiques?)|"
     r"tableaux? (?:scolaires?|blancs?)|fournitures scolaires"),
    ("permanent_water_supply",
     r"habitants|commune|boire|sanitaire|villageois|eau potable|approvision\w*|"
     r"agricol\w*|citerne|irrig\w*|hygiene|potable|ecole",
     r"puits d.eau|acces a l.eau potable|construction de puits|forage (?:d.eau|d.un puits)|"
     r"assainissement des eaux|source d.eau potable|pompes? a eau|approvisionnement en eau",
     r"tuyaux|pompes?|forage|depenses de forage|citernes?|installation hydraulique|"
     r"filtration d.eau|materiel de plomberie|percer le puits|reservoir"),
    ("permanent_bicycle_access",
     r"velo\w*|roues?|ateliers?|benevol\w*|usagers|transport|"
     r"quartier|ville|collectivite|repar\w*",
     r"atelier (?:de reparation|solidaire) de (?:velos|cycles)|"
     r"ecole de velo|atelier velo|location de velos|velos? pour les enfants|"
     r"velos? pour les etudiants|recycler\w* (?:les|des) velos",
     r"pieces detachees|achat de velos|outils de reparation|"
     r"outillage|du materiel de reparation|pneus|chambres a air|"
     r"depenses de mecanique"),
    ("material_nature_conservation",
     r"nature|arbres?|especes|habitat|agriculteurs?|pollinis\w*|biodiversite|"
     r"grenouilles?|oiseaux|commune|foret|abeilles?",
     r"plantation de haies|reeforestation|reforestation|plantation d.arbres|"
     r"creation de mares|restaur\w* une mare|"
     r"zone humide|nichoirs pour|nichoirs a|construction de nichoirs|"
     r"inventaire (?:ornithologique|naturaliste)",
     r"plants d.arbres|pepinieres?|semences|plantations?|acheter des arbres|"
     r"protection des jeunes arbres|travaux de terrassement|beche|"
     r"materiaux pour les nichoirs|pose de nichoirs|"
     r"achat et plantation|achat de plants"),
    ("established_craft_facility",
     r"artis\w*|production|artisan\w*|ouvrier\w*|materiel|creation|"
     r"associat\w*|fabric\w*|restaur\w*",
     r"atelier (?:de reliure|de tissage|de menuiserie|de verrerie|de maroquinerie)|"
     r"atelier de reparation|atelier de restauration de meubles|"
     r"studio (?:photo|photographique)|atelier de typographie",
     r"achat d.une machine a coudre|materiel de menuiserie|"
     r"outillage|materiel de tournage|achat d.un appareil photo|"
     r"tables de decoupe|machines industrielles|outils de reliure|"
     r"remise en etat des machines|produits de finition|"
     r"cisailles?|four|encres|machin\w*"),
    ("community_permanent_site",
     r"association|benevol\w*|rural|habitants|vie locale|quartier|"
     r"commune|public|partag\w*|touris\w*|habitantes",
     r"renovation d.une ferme|renovation du local associatif|restauration du moulin|"
     r"restauration de la chapelle|renovation de la salle (?:des fetes|associative)|"
     r"creation d.un jardin pedagogique|construction d.une serre|"
     r"restaurer le patrimoine|cafe associatif|legumerie solidaire",
     r"charpente|plomberie|toiture|chauffage|isolation|ouvriers?|"
     r"panneaux solaires|semences|ciment|maconnerie|tracteur|"
     r"materiaux du chantier|amenagement du local|equipement du cafe"),
]

if __name__ == "__main__":
    base.RULES = [(label, base.word(topic), base.word(thing), base.word(expense))
                  for label, topic, thing, expense in SERVICE_RULES]
    base.main(*map(Path, sys.argv[1:]))
