"""Recognize explicit deliverable pairs while reserving RPG and map leads."""
import re

def pattern(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)

RULES={
    "food_service": (r"food[ .-]truck|epicerie|restaurant|cantine|salon de the|cafe associatif|bar a (?:vin|bieres?|cocktails?)|snack|coffee shop|boulangerie|patisserie|traiteur|creperie|pizzeria|fromagerie|gaufres|glac[eé]s artisan|brasserie|table d.hotes|bar a jeux",
                     r"repas|gratuit\w*|diner|brunch|pizza|cocktail|boisson|burger|menus?|sandwich|cuisine|patisserie|boulangerie|pain|fromage|viennoiserie|commande|fours?|terrasse|camion|livraison|cafe|epicerie|biere|circuit court|tablier|tasses?|reservation"),
    "physical_food_product": (r"miel|sauf mousses|jus de|pastilles|sauces?|biscuits|epices|tisanes?|chocolats?|granola|fruit[s]? secs|coffee|cafe artisan\w*|charcuterie|vin[s]? (?:naturel[s]?|bio|blanc[s]?|rouge[s]?)|infusions?|pates a tartiner|boisson \w+|kombucha|cidre|huile d.olive|jus bio|coffret \w+ gourmand|produits fermiers",
                             r"pots? de|degustation|bouteilles?|boite|canette|grammes?|centilitres?|[0-9]+\s*(?:g|cl|ml|kg)|pack degustation|sachets?|recettes?|coffrets?|lots? de|decouverte|saveurs|abonnement|pour cuisiner"),
    "music_release_or_live_show": (r"nouvel album|premier album|premier ep|dernier album|album (?:solo|live|photo\w*|de|musical|vinyle)|[1-9](?:er|e|eme) (?:ep|album)|mini.album|clip musical|prochain (?:album|ep|clip)|chanson (?:in[eé]dite|francaise)|musicien|groupe de (?:musique|metal|jazz|rock)|album cd",
                                 r"disque|telechargement|vinyle|album|concert|enregistrement|studios?|mastering|mp3|wav|cd|mp4|spotify|deezer|mixage|pressage|guitare|livret|paroles|titre"),
    "seated_event_or_recorded_film": (r"court.metrage|long.metrage|film (?:documentaire|de fin d.etudes|de fiction|d.animation)|serie documentaire|documentaire (?:sur|de|en)|projection du film|premier film|festival de (?:theatre|musique|film|danse)|spectacle (?:de|musical)|piece de theatre|theatre musical|compagnie de danse|prochains spectacles",
                                      r"tournage|acteu\w*|theatre|comedien\w*|projections?|realisation|remerciements au generique|scenes?|montage|diffusion|bande annonce|billets?|places?|billetterie|cast|coproducteur|film|costumes|reservation|spectacle"),
    "fiction_or_comic": (r"mon (?:premier|deuxieme|nouveau) roman|tome [1-9]+ (?:de|et|du)|tome [1-9]+ (?:papier|broche|relie)|roman[s]? (?:de|d.|dystopique|policier|jeunesse|romance|fantasy|d.aventures)|roman[ .-]graphique|roman a lire|livre roman|bande dessinee|ma bd|notre bd|notre premier manga|le manga|livre illustre pour enfants|conte(?:s)? illustre[s]?|livre (?:de contes|pour enfants)|recueil de (?:poemes|nouvelles)|livre[ .-]jeunesse|album[ .-]jeunesse",
                         r"broch[eé]|reli[eé]|epub|isbn|livre papier|en papier|signe\w*|edition originale|tome [1-9]+|exemplaire|chapitre\w*|pages|impression|illustr\w*|couverture|serie|papeterie|precommande|tirage|format|publication|le livre|ebook|en librairi\w*"),
    "sport_participation_or_equipment": (r"course cycliste|tournoi de football|championnat[s]? (?:de|du|europe)|marathon|parcours sportif|clubs? de (?:football|basket|natation|escalade|rugby|danse)|gymnase|piste (?:de ski|de vtt|cyclable)|mi[- ]marathon|cyclotouriste|kitesurf|ra[l]?lye (?:raid|automobile)|participer au [a-z]+ trophy|practice de golf|cyclo\w* solidaire",
                                        r"equipement|licen\w*|transport|hebergement|federation|maillot|dossard|stages?|inscription|competition|location|entrainement|peloton|parcours|participant|trajectoire|deplacement"),
    "textile_and_body_goods": (r"(?:sweats?|chaussettes?|jeans?|chaussures?|vestes?|pulls?|lunettes?|bijoux|parfum[s]?|savon[s]?|shampoings?|creme[s]?|dentifrice|serums?|linge de lit|masques? facia\w+|soutien.gorge|lingerie|serviettes?)|t.shirt",
                               r"tissu|coton|fibres|matieres?|doublure|modes?|cuir|ateli\w*|bijou|verres|chaussettes|paire|poche|personnalis\w*|flacon|pack|coffret|formule|serums?|peau|routine|confection|taille \w+|parfum\w*|sans plastique|bio|naturel\w*"),
    "school_trip_or_nonfiction_education": (r"voyage scolaire|classe de mer|sortie scolaire|sortie educative|micro.creche|my first [a-z]+ dictionary|soutien scolaire|manuels? scolaires?|livre[s]? (?:de cuisine|de recettes|de coloriage|de formation|de vulgarisation)|guide (?:culinaire|pour parents|d.education)|formation (?:professionnelle|de secourisme)|livre de photographie|carnet de voyage|guide (?:touristique|pratique de)|photo de mode",
                                         r"eleves|classe|enfants|garderie|sortie|transport|deplacement|parents|materiel scolaire|participation|frais|accueil|repas|location|thermometre|cours|quotidien|recettes?|photos?|manuel|ouvrage"),
    "physical_facility_or_hospitality": (r"salon de coiffure|salon de beaute|institut de beaute|maison d.hotes|gite rural|gites?|salle de sport|salle de yoga|atelier (?:de poterie|de ceramique|de creation|de menuiserie)|local (?:commercial|d.activite)|librairie (?:independante|itinerante)|magasin (?:bio|de proximite)|boutique (?:de jeux|physique)|centre (?:de formation|de soins|equestre)|maison medicale",
                                      r"nuit[s]?|equiper|travaux|renovation|materiel|mobilier|equip\w*|salle|peinture|four|cuisine|location|loyer|cours|seances?|clients?|atelier|sur place|espace|venir|ouverture"),
    "charity_or_animal_funding": (r"refuge (?:animalier|canin|felin)|aide alimentaire|sans.abris|payer (?:les|des) frais d.avocat|frais veterinaire[s]?|denrees alimentaires|operations? (?:chirurgicales?|medicales?)|forage (?:d.eau|du puits)|creuser un puits|aide humanitaire|mission humanitaire|cancer (?:du|de|d.)|aider (?:mon|ma|notre) (?:chien|chienn[eé]|chat|cheval)",
                                   r"beneficiaires?|dons?|cliniqu\w*|frais|associations?|achat|soins|medicam\w*|transport|familles|paiement|soutenir|factures?|collecte|paniers repas|distribu\w*|operation|veterinaire|equipement"),
    "physical_toy_or_fixed_activity": (r"puzzles? (?:en bois|en carton|de [0-9]+ pieces)|puzzle educatif|peluches?|jeu[x]? educatif[s]?|jouets? (?:en bois|sensoriels?|d.eveil)|jeu de memoire|memory educatif|jeu de calcul|carnet de jeux (?:pour |a )|mots m[eé]les|jeux d.observation|jouets? didactiques?|escape game a domicile",
                                      r"puzzles?|pieces|creer|ages? de|enfants|montage|assemblage|cartes|cubes?|combinaisons?|famille|en bois|coffret|peleuche|pochon|carre[s]?"),
    "oracle_and_divination": (r"oracle (?:de |d.|intuitif|divinatoire|les |du)|cartes divinatoires|tarot (?:intuitif|divinatoire|therapeutique|spirituel)",
                              r"tirage divinatoire|guidance|intuition|coffret|[0-9]+ cartes|illustrations des cartes|livret explicatif|livret d.accompagnement"),
    "travel_or_transport_service": (r"service de (?:transport|vtc|taxi)|location de (?:velos|voitures|voiliers)|transport scolaire|organis\w+ [a-z]+ voyages?|guide touristique|camping (?:ecologique|familial)|van (?:amenage|itinerant)|tiny house|salle de reception",
                                     r"voyage|service|frais|transport|reserver|sejour|billet|vehicule|assurance|trajets?|chauffeurs?|camion|caravane|permis|remorque|hebergement|travaux|tourist\w*"),
    "fixed_tabletop_format": (r"jeu[x]? de (?:plis|bluff|memoire|rapidite|strategie economique|duel|devinettes|commerce|cooperation familiale|quiz)|jeux? de societe pour enfants|jeu[x]? d.ambiance|party game|jeu de cartes educatif|jeux? d.association d.idees|quiz musical",
                              r"partie|manche|vainqueur|points?|joueurs?|deck|cartes|tour de table|decompte|jetons|boite|tour de jeu|pions|defis"),
    "periodical_non_rules": (r"magazine (?:independant|sportif|jeunesse|culinaire|scientifique|culturel|de voyage)|journal (?:local|imprime|independant|satirique)|mook (?:litteraire|auto|lifestyle)|revue (?:independante|culinaire|scientifique|artistique|culturelle)|[1-9](?:er|eme) numero du",
                            r"redaction|article[s]?|reportages?|abonnement|imprimer|revue|journal|impression|prochain numero|exemplaire|parution|nombre de pages"),
    "craft_and_studio_prints": (r"figurines? decoratives?|photographies? de (?:paysage|voyage)|exposition (?:photograph\w+|de peintures?|de sculptures?)|lithographies?|peinture a l.huile|jouet en bois|impressions? photographiques?|creations? artisanales en|atelier creatif en|kit (?:de crochet|de tricot|pour tricoter)|modele[s]? au crochet|tissage mural",
                               r"tirage|impression|encadr\w*|statuettes?|modelage|location|vernissage|fils? de|laine|papiers?|peintures?|format[s]?|sign[eé]|coton|kit|posters?|[0-9]+\s*cm"),
}
RULES={rule:(pattern(a),pattern(b)) for rule,(a,b) in RULES.items()}
RPG=pattern(r"ttrpg|rpg|jdr|jeu[x]? de role|roleplaying game|role.playing game|systeme de jeu de role|roleplay\w*|hexcrawl\w*|hex.crawl\w*|hexagones?|hexmap\w*|carte[s]? hexagonale[s]?|game master|dungeon master|dungeons? [ &]+ dragons?|dnd|d&d|donjons? [ &]+ dragons?|osr|shadowdark|pathfinder|module d.aventure|aventure medievale.fantastique|simulation tactique|sword and sorcery|fiction interactive|livre dont vous etes|regional sandbox|jeu de figurines|worldbuilding|monde ouvert|dependances? de campagne")
PURPOSE=pattern(r"financ\w*|pour (?:acheter|acquerir|creer|lancer|amenager|realiser|produire|ouvrir|payer|fabriquer)|cette collecte|cout\w*|budget\w*|frais|contreparties?|vos dons|precommand\w*|soutenir|nos recettes|fournisseur")
def classify(loc,body):
    # Explicit game/hex mentions in the author text or the offer are left for a source check.
    if any(RPG.search(s) for s in body): return None
    for name,(head,detail) in RULES.items():
        subjects=[i for i,(l,*_) in enumerate(loc) if head.search(body[i]) and
                  (l in ("title","subtitle") or
                   l=="description_funding" and PURPOSE.search(body[i]) or
                   l=="description" and i<6 and PURPOSE.search(body[i]))]
        proof=[i for i,(l,*_) in enumerate(loc) if detail.search(body[i]) and
               (l in ("description_funding","reward_title","reward_description") or
                l=="description" and i<25)]
        for a in subjects:
            for b in proof:
                if a!=b and body[a]!=body[b]:
                    return name,a,b
    return None
