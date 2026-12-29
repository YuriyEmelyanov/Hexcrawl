"""Find funded real-world objects in two explicit author claims, without categories."""
import re

def word(s):
    return re.compile(r"\b(?:"+s+r")\b",re.I)

VETO=word(
    r"tt?rpg|tabletop|jdr|dnd|d20|rollenspiel|juego[s]? de rol|jeu[x]? de role|"
    r"jeu[x]? de (?:societe|plateau|figurines|cartes|table)|gamebook|livre.jeu|"
    r"livres? dont vous etes|dice|miniatures?|figurine[s]?|board games?|jeu(?:x)? video|"
    r"sandbox|meneurs? de jeu|hexagones?|hexcrawl|pointcrawl|carte de campagne|"
    r"carte[s]? (?:du monde|de regions?)|cartograph\w*|monstres? jouables?|"
    r"deck.building|a jouer|jeu[x]? ludique|aventure[s]? jouable[s]?|jeu[x]? collaboratif[s]?|"
    r"dungeon|donjons? et dragons?|jouable|le scenario du jeu|extension pour|illustrations pour un jeu|"
    r"kickstarter|backerkit|gamefound|boomstarter|tombola.*jeu|comprend un jeu|role.playing"
)
FUNDING=word(
    r"budget|collecte|cagnotte|financ\w*|nos fonds|vos dons|vos contributions|objectif|"
    r"materiel necessaire|achat[s]?|installation|amenagement|impression|frais|depens\w*|"
    r"besoin de|precommande[s]?|cette campagne|fournitures|aidez|production|conception|"
    r"tournage|creation|production|invest\w*|tirage|locations?|acquer\w*|perspective|fabric\w*|"
    r"notre service|une prestation|travaux|renov\w*|la gamme|sortie|demarr\w*|"
    r"enregistr\w*|livrais\w*|logisti\w*|equip\w*|presser|recolter|soutenir"
)
RAW={
 "civic_or_school_sport":(
  r"terrain de (?:foot|basket|tennis|futsal)|equipe (?:de|du) (?:rugby|football|sport)|"
  r"club (?:de|du) (?:football|rugby|tennis|basket|judo|p[aá]del|sport)|"
  r"competition[s]? sportive[s]?|championnats? (?:de france|du monde|d.europe)|course solidaire",
  r"championnats?|deplacement|miss\w* sportive|transports? des joueurs|entrain\w*|club|licence[s]?|"
  r"frais d.inscription|vestiaires?|equipement[s]? sportif[s]?|inscription[s]?|sport",
 ),
 "local_food_shop":(
  r"(?:epicerie|restaurant|cantine|boulangerie|patisserie|traiteur) (?:bio|artisanal\w*|solidaire|ambulant\w*|participativ\w*|local\w*|vegan|familial\w*|citoyenn\w*|vegetarien\w*|durabl\w*|associativ\w*)|"
  r"(?:ouverture|reouverture|installation) (?:d.une|d.un|du|de notre|de la) (?:epicerie|restaurant|cafe|boulangerie|patisserie|cantine)|"
  r"futur(?:e)? (?:boulangerie|epicerie|patisserie|restaurant)|food truck",
  r"four a pain|cuisine|pains|patisseries|provision|frais de local|"
  r"travaux|amenag\w*|commerce|camion|livraison|investissement|achat|equipement|bail|local|ouvrir|materiel",
 ),
 "bookshop_or_cultural_venue":(
  r"(?:librairie|cafe|atelier|galerie|theatre) (?:independant\w*|associatif\w*|solidaire|de proximite|de ceramique|culturel\w*|participatif\w*|dansant\w*)|"
  r"cafe.librairie|librairie.cafe|cafe.theatre|future librairie|creer (?:une|notre) librairie|"
  r"(?:sauvons|soutenez|ouvrons|ouvrir) (?:la|notre|une) (?:librairie|cafe|galerie)|"
  r"ouverture (?:d.une|de la|de notre) (?:librairie|maison de quartier|salle de theatre|salle de danse)",
  r"investir|grande salle|theatre|loyer|travaux|vitrine|rayonnage|bibliotheque|"
  r"amenag\w*|mobilier|public|depot de garantie|livres|inauguration|ouvrir|local",
 ),
 "animal_care_or_rescue":(
  r"refuge (?:pour|animalier|animaliere)|sauver (?:les|ces|nos|des) (?:chiens|chats|animaux|chevaux)|"
  r"soigner (?:notre|ce|mon|un) (?:chat|chien|cheval)|soins veterinaires|frais veterinaires",
  r"veterin\w*|clinique|soins|croquettes|adoption|operation|remise.en.forme|materiel|alimentation|"
  r"amenag\w*|nourriture|chatterie|chenil|transport|enclos",
 ),
 "printed_illustrations_or_catalogue":(
  r"(?:calendrier|agenda) (?:illustre|perpetuel|photo|photographique|solidaire|d.art|[0-9]{4})|"
  r"(?:livre|album|recueil|exposition) (?:de peinture|de photographie|de photographies|photographique|de portraits|de dessins|d.illustrations|de recettes|de cuisine|de poesie)|"
  r"(?:illustrations|dessins) (?:a l.aquarelle|en tirage|sur papier)|"
  r"(?:calendrier|agenda) .{0,14}imprime",
  r"impression|editeur|edition|imprime\w*|tirages?|aquarell\w*|exemplaires?|affiches?|"
  r"papier|pages|imprimeur|livraison|photograph\w*|cadrage|dedicac\w*",
 ),
 "printed_specific_novel_or_comic":(
  r"(?:roman|bd|manga|bande dessinee) (?:graphique|jeunesse|fantasy|de fantasy|historique|policier|fantastique|illustre|relie|cartonne|dedicace)|"
  r"(?:roman|manga|bande dessinee) (?:au format papier|en version papier|en auto.edition)|"
  r"(?:mon|notre) (?:premier|deuxieme|nouveau) (?:livre|roman|tome)|"
  r"(?:recueil|anthologie) (?:de contes|de nouvelles|de poesies|de poemes)|"
  r"(?:roman|bd|manga) (?:de|du|des) [a-z]+",
  r"exemplaires|[0-9]+\s*pages|cartonne\w*|reliure|dedicac\w*|couverture|"
  r"imprimeur|correction litteraire|broche\w*|isbn|epub|maquett\w*|mise.en.page|édition|impression",
 ),
 "audio_release":(
  r"pressage (?:du|de notre|de mon|des) (?:vinyles?|disques?|albums?|cd)|"
  r"album (?:studio|musical|de chansons|de musique|de jazz|de rock|en vinyle)|"
  r"(?:mon|notre) (?:premier|deuxieme|nouvel) (?:ep|album|disque)|"
  r"(?:financer|enregistrer|sortir) (?:un|le|notre|mon) (?:album|ep|cd|vinyle)|"
  r"(?:nouvel|nouveau) (?:album|ep|disque) (?:de|du|en)|concert (?:de sortie|de lancement) de l.album",
  r"enregistrement|studio|vinyle|mixage|mastering|titres|marque.de.disque|"
  r"production musicale|concert|livret|enregistrer|album physique|distribution",
 ),
 "film_or_video_release":(
  r"(?:court.metrage|long.metrage|film) (?:documentaire|de fin d.etudes|de fiction|d.animation|animateur)|"
  r"produire (?:un|le|ce|notre) (?:film|court.metrage|clip)|"
  r"(?:mon|notre|ce|du) (?:premier |prochain |dernier )?(?:court.metrage|long.metrage|clip musical)|"
  r"(?:tournage|realisation) (?:du|de notre|d.un|de mon) (?:documentaire|film|clip)|"
  r"serie (?:web|animee|audiovisuelle)|creation audiovisuelle (?:independante|etudiante)|documentaire (?:sur|de)",
  r"tournage|post.production|acteurs?|actrices?|prise de son|monteur|location de camera|"
  r"salle de projection|distribution|generique|budget|logement de l.equipe|sequences?|decors",
 ),
 "ambient_live_performance":(
  r"festival (?:de musique|de cinema|de danse|de theatre|de spectacles|de cirque|du film|de marionnettes)|"
  r"concert (?:de jazz|de rock|de metal|classique|symphonique|choral|au profit)|"
  r"spectacle (?:de cirque|de danse|de theatre|de marionnettes|musical|vivant)|"
  r"creation (?:du|d.un|d.une) (?:spectacle|festival|concert|piece de theatre)",
  r"salle|spectateurs?|troupe|location|billets?|scene|tournee|programmation|representations?|cachets?|acteurs?|actrices?",
 ),
 "devotional_oracle_cards":(
  r"(?:cartes|jeu) (?:divinatoires?|d.oracle|de guidance|de meditation)|"
  r"oracle (?:de guidance|divinatoire|intuitif|spirituel)|"
  r"tarot (?:divinatoire|intuitif|spirituel)|guidance (?:spirituelle|divinatoire)|tirages? divinatoires?",
  r"divinat\w*|guidance|meditation|spirit\w*|oracle|tarot|cartes?|[0-9]+\s*lames?|coffret|lecteur\w*|impression",
 ),
 "clothing_and_wearable_design":(
  r"marque (?:de|de mode) (?:lingerie|mode|vetements|pret.a.porter|chaussures|chaussettes|bijoux)|"
  r"(?:collection|gamme|paire) (?:de|d.) (?:lingerie|vetements|chaussures|chaussettes|sandales|bijoux|vestes|jeans|t.shirts|lunettes)|"
  r"culottes? menstruell\w*|robe[s]? (?:de soiree|de mariee|en lin|en coton)|"
  r"vestes? (?:en laine|en lin|en coton)|linge (?:de maison|de lit)",
  r"confection|textile|tissu|fibre|tailles|matiere|coton|dentelle|tissage|cuir|atelier|coloris|broderie|"
  r"usine|fournisseur|chutes|recyclage|patronage|livraison",
 ),
 "cosmetic_or_personal_care_items":(
  r"(?:marque|gamme|collection) (?:de |d.)\s*(?:cosmetiques|savon[s]?|parfums?|shampoings?|cremes? de soin|soins pour la peau)|"
  r"savonnerie (?:artisanale|solidaire|bio)|shampoing solide|savon surgras|serum hydratant",
  r"laboratoire|compos\w*|ingredients|excipients|distribution|savon|huiles|formul\w*|parfum|"
  r"packag\w*|flacon|stock|conservation|livraison|recharge",
 ),
 "food_manufacturing":(
  r"production (?:de|du|des|d.)\s*(?:miel|chocolat|the|cafe|cidre|biere|fromage|confitu\w*|biscuits|epices)|"
  r"(?:lancement|creation) (?:de notre|d.une) (?:microbrasserie|chocolaterie|torr[eé]fact\w*|gamme de boissons)|"
  r"biere (?:artisanale|de fermentation)|torr[eé]faction (?:de notre|du|de) caf[eé]|"
  r"(?:mon|notre) (?:atelier|premiere gamme) (?:de chocolat|de fromage|de confitures)",
  r"aliment\w*|ingredients|grain|sucre|recette|bouteilles|mise.en.bouteille|apiculture|"
  r"recolte|chocolat|ferment\w*|cafe|saveurs|livraison|etiquett\w*|laboratoire|moules",
 ),
 "manual_craft_and_furniture":(
  r"(?:fabriquer|fabrication|creer|production) (?:de|du|d.un|d.une|nos) (?:mobilier|meubles|luminaires?|lampes?|poteries?|ceramiques?|maroquinerie|sacs en cuir)|"
  r"atelier (?:de poterie|de ceramique|de couture|de maroquinerie|d.ebenisterie)|"
  r"(?:gamme|collection) (?:de|d.) (?:paniers|artisanat|bougies|luminaires|lampes|meubles|tables|ceramiques)",
  r"matiere|tissu|bois|ceramique|four|cire|pigments?|outils?|machine|pieces|lignes|atelier|"
  r"argile|patine|pi[eè]ces|visserie|transport|prototypes?|achat",
 ),
 "community_service_or_environment":(
  r"repas (?:chauds|solidaires|pour les sans.abri)|paniers alimentaires|fournitures scolaires|"
  r"restauration (?:d.une ecole|d.un batiment|de l.ecole)|ambo?ulance pour|"
  r"achat (?:d.un|du) (?:terrain|tracteur|fauteuil roulant)|"
  r"(?:planter|plantation) (?:d.arbres|[0-9]+ arbres|des arbres)|"
  r"protection (?:des abeilles|des oiseaux|des tigres|des tortues)|sauver (?:une|la|notre) foret|"
  r"potager (?:solidaire|collectif|pedagogique|urbain)|chantier (?:participatif|ecologique|educatif)",
  r"benevol|association|agricultur|epicerie|alimentaire|contenants|maintenance|medicaux|"
  r"plantes|jardin|acces|habitants|commune|outils|dechets|ecole|aider|ateliers|materiel|transport",
 ),
 "photographic_equipment_or_work":(
  r"(?:nouvel|nouveau|acheter un) (?:appareil photo|objectif photo|boitier photo)|"
  r"film (?:photographique|argentique)|studio (?:photo|photographique)|exposition (?:de photos|photographique)",
  r"tirage|papier|impression|developp\w*|argentique|numerique|objectif|projecteur|"
  r"lumieres|cadres|supports|photos|fotograph|pellicules?|negatifs?",
 ),
}
PATTERNS={label:(word(a),word(b)) for label,(a,b) in RAW.items()}

def evidence(paragraphs, normalize):
    # The first paragraph is the author's public title and subtitle; distinguish it from body.
    if not paragraphs or VETO.search(" ".join(paragraphs)):
        return None
    possibilities=[]
    for rule,(subject,detail) in PATTERNS.items():
        a=next((i for i,p in enumerate(paragraphs) if i<9 and subject.search(p)),None)
        if a is None:
            continue
        b=next((j for j,p in enumerate(paragraphs) if a!=j and detail.search(p) and FUNDING.search(p)),None)
        if b is None:
            continue
        # The funded object is named in the display heading or in a purposeful intro.
        if a>0 and not (FUNDING.search(paragraphs[a]) or detail.search(paragraphs[0])):
            continue
        possibilities.append((a,b,rule))
    if len(possibilities)==1:
        return possibilities[0]
    return None
