"""Verify an authored offer against a separate, specific product or expense witness."""
import re
from financed_objects import VETO, word

PURPOSE=word(r"financ\w*|collecte|fonds|argent|budget|contribution|cagnotte|cout|precommand\w*|"
             r"commande\w*|dons?|realisation|sortie|demarr\w*|fabric\w*|impression|frais|depens\w*|"
             r"achat[s]?|installation|amenagement|edition|parution|livraison|ouverture|reparation|"
             r"enregistr\w*|tournage|produire|production|confection|travaux|acquer\w*|equip\w*|prise en charge")

CONFIRMED_MEDIUM = {
    "printed_or_digital_romance_fiction": (
        r"romance (?:fantasy|historique|contemporaine|estivale|paranormale|dystopie|sombre|queer|lesbienne|boy.s love)|romantasy|roman noir|roman (?:illustr[eé]|historique|policier)",
        r"epub|isbn|livre broche|livre relie|edition reliee|edition brochee|roman broche|format broche|tirage imprime|version papier|chapitres? bonus|premier roman"),
    "physical_hospitality_or_transport": (
        r"bar itinerant|service (?:de vtc|de conductrices|de navette)|navette (?:pour|de nuit)|voiture (?:de location|avec chauffeur)|restaurant ambulant|salle de reception",
        r"reservation|remise de votre transport|trajets?|chauffeurs?|camion|caravane|permis|bar mobile|amenag\w*|remorque|vehicule"),
    "digital_writing_or_media_service": (
        r"plateforme pour (?:planifier|ecrire|rediger|relire)|plateforme de documentaires|site (?:de redaction|d.autoedition)|site de diffusion de podcasts",
        r"abonnements?|diffusion|fonctionnalites|episodes?|offre en ligne|plateforme|paiement|acces au catalogue"),
    "travel_sport_or_learning_expense": (
        r"tournoi international|sortie scolaire|classe de mer|participer a la coupe|stag[eé]s? de ski|competition internationale|championnats|voyage (?:humanitaire|scolaire)",
        r"frais d.inscription|billets de train|billets d.avion|deplacements?|transport|hebergement|frais de sejour|location du bus"),
    "food_product_with_precise_ingredient": (
        r"soda au kefir|kefir de fruits|liqu[eé]urs? de cafe|farine (?:de |d.)|lait vegetal|huile (?:de cuisine|d.olive|d.argan)|the en feuilles|boissons? fermentees?|biere sans alcool",
        r"bouteilles?|canettes?|grammes?|centilitres?|[0-9]+ ml|soda|kefir|duo|pack|ingredients|degustation|caisse|lot"),
    "divination_card_deck": (r"oracle (?:de |d.|intuitif|divinatoire|les |du)|cartes divinatoires|tarot (?:intuitif|divinatoire|therapeutique|spirituel)",
                             r"tirage divinatoire|guidance|intuition|coffret|\d+ cartes|illustrations des cartes|livret explicatif|livret d.accompagnement"),
    "physical_construction_kit": (r"(?:jeu|kit) de construction en bois|kit des apprentis architectes|jouet (?:en bois|d.eveil)|figurines decoratives en |puzzle (?:en bois|3d en bois)|jeu de cubes en bois",
                                 r"kit|montage|assemblage|construction par|\d+ pieces|certifie|pochon de rangement"),
    "physical_printed_planner": (r"carnets? (?:de notes|de gratitude|de productivite|illustres?)|planners? (?:papier|mensuel|bien.etre|perpetuel)|agendas? (?:papier|a4|a5|perpetuels?|illustres?|hebdomadaires?)",
                                r"pages|papier|spirale|couverture|impression|exemplaires?|planification|semaines|papeterie|bloc.notes"),
    "printed_literary_collectors_edition": (r"collector (?:de|d.)|edition collector|romantasy|roman de fantasy|romance historique",
                                 r"livre broche|livre relie|roman|epub|isbn|livre papier|tirage imprime|jacquette|chapitre bonus|jaquette"),
    "school_or_childcare_facility": (r"micro.creche|creche parentale|ecole (?:maternelle|primaire|alternative|montessori)|classe (?:maternelle|primaire)|classe de mer|sortie scolaire|accueil de loisirs",
                                    r"eleves|classe|enfants|garderie|sortie|transport|deplacement|parents|materiel scolaire|participation|frais|accueil|repas|location"),
    "tangible_art_production": (r"sculpture (?:en |monumentale)|exposition (?:photographique|photo|de peintures|d.aquarelles)|atelier (?:de ceramique|de poterie|d.ebenisterie)|tableaux? (?:en |a l.aquarelle)|edition de lithographies",
                                r"tirages?|tirage en|exemplaires?|vernissage|impression|ceramique|poterie|location|peinture|toile|cadres?|maquette|aquarelle|sculpture"),
    "dedicated_farm_or_food_facility": (r"ferme (?:maraichere|urbaine|pedagogique|bio|familiale)|verger (?:bio|participatif|collectif)|ch[eè]vrerie|miellerie|petit vignoble|microbrasserie|brasserie artisanale|serres? maraicheres",
                                     r"maraicher|plantations?|legumes|miel|futs|bouteilles|tracteur|materiel agricole|fournisseur|mises? en bouteille|equipement|plants|recolte|houblon|culture"),
    "material_textile_or_accessory": (r"(?:gamme|paire|paires|collection) (?:de|des|du|d.) ?(?:[a-z]+ ){0,2}(?:chaussures?|vestes?|pulls?|lunettes?|bijoux|sacs?|lingerie|serviettes?|bijoux|pochettes?)|baskets (?:en|responsables)|marque (?:de vetement|de mode|de maroquinerie)",
                                     r"tissu|tailles|petite taille|coton|textile|fibres|doublure|confection|cuir|atelier|bijou|verres|lunettes|chaussettes|paire|poche|broderie"),
    "periodical_issue": (r"(?:magazine|mook|revue|journal) (?:independant\w*|culturel\w*|imprime\w*|trimestriel\w*|mensuel\w*|annuel\w*|papier)|(?:le |un |du |nouveau |prochain )?numero (?:du |de |d.)\w+|commande\w* le (?:nouveau|premier|prochain) numero|(?:magazine|mook|revue|journal) n. ?\d+",
                        r"abonnement|nouveau numero|le numero|revue papier|magazine|edition papier|impression|numero de|recu chaque"),
    "physical_book_or_comic": (r"roman|novella|bande dessinee|recueil (?:de |d.)|livre (?:de |d.|illustr[eé]|papier)|tome [0-9ivx]+|manga|comic book|collector de la legende|BD (?:[0-9]|[a-z]{3,})",
                              r"livre (?:papier|dedicace|cartonne|broche|relie)|roman|bande dessinee|manga|photobook|ebook|epub|isbn|\d+ pages|un exemplaire|tirage|serie de romans"),
    "veterinary_care": (r"frais veterinaires|operation (?:de mon|de notre|du) (?:chien|chat|cheval)|chirurgie veterinaire|refuge (?:animalier|canin|felin)|soins veterinaires",
                       r"veterinaire|croquettes|facture|clinique|sterilisation|hospitalisation|vaccins|operation|soins|traitement"),
    "pet_food_or_boarding": (r"alimentation (?:des chiens|des chats|canine|feline)|croquettes (?:pour|naturelles)|hotel pour chiens|pension (?:canine|feline)|friandises pour (?:chiens|chats)",
                            r"croquettes|viande fraiche|nutrition canine|menu\w*|une nuit|pension|reservez|sejour|repas|petit dejeuner|journee|alimentation"),
    "specified_fashion_item": (r"culottes? menstruell\w*|soutien.gorges?|lingerie|jeans? (?:en|pour|responsable|a la)|paires? de chaussures|chaussettes|bracelets?|sac (?:a dos|en cuir)|vestes? (?:en|de)|t.shirts? (?:en|pour|de)|bijoux (?:en|artisana)",
                               r"tissu|taille (?:xx|[slm]|unique|\d+)|tailles|bonnet|bretelles|culotte|soutien.gorge|chaussettes|bracelet|paires?|cuir|sac a dos|veste|t.shirt|bijou|pendentif|confection|textile"),
    "specified_food_or_drink": (r"(?:soupes?|cereales|biscuits|miel|fromage|chocolat|cafe|patisserie|boisson) (?:a |pour |artisana|de |des |en |sans|gourmand|bio)|delicieuses cereales|soupes des super mamas|pate a tartiner|marmelad\w*|tablette[s]? de chocolat|miel en memoire|microbrasserie|charcuterie|kombucha|cidre",
                                r"soupe[s]?|pots? (?:de|d.)|tablette[s]?|boites? de|bouteilles?|boisson[s]?|tisane[s]?|chocolat|miel|gourmand|fruits?|cereales?|saveurs?|kit degustation|livraison|compose[e]? de"),
    "beauty_or_skin_product": (r"soins ancestraux|cosmetiques?|soins de la peau|serums?|shampoing[s]?|savon[s]? (?:naturel|surgras|bio|artisanal)|gamme (?:de soins|cosmetique)|creme hydratante",
                               r"peau|routine beaute|serums?|gommage|shampoing|savons?|flacons?|[0-9]+\s*ml|formules?|cremes?|huiles|produits de soin"),
    "food_venue_or_catering": (r"cantine (?:locale|solidaire)|restaurant (?:vegan|familial|de quartier|bio)|boulangerie|epicerie|food.truck|patisserie|fromagerie|traiteur",
                                   r"menu\w*|repas|plat[s]?|dej[eé]uner|brunch|diner|reservation|sur place|degustation|generique comptoir|travaux|equipement de cuisine|four|camion amenage|local commercial"),
    "numbered_recorded_release": (r"(?:nouvel|nouveau|premier|deuxieme|dernier) (?:ep|album|disque)|(?:notre|mon) (?:album|ep|cd|vinyle)|premiere (?:chanson|sortie musicale)|album (?:de|du|jazz|rock|acoustique|studio|en vinyle)|enregistrement d.un (?:album|ep)",
                                r"vinyle[s]?|formats? (?:cd|digital|mp3)|album[s]? (?:physique|dedicace|en |digital)|[0-9]+ titres|studio|mixage|mastering|pressage|disque compact|precommande de l.album"),
    "fixed_film_or_audio_documentary": (r"court.metrage|long.metrage|film (?:documentaire|de fiction|d.animation|de fin d.etudes)|notre (?:film|documentaire)|documentaire (?:sur|de)|podcast (?:documentaire|historique|sur)|realiser un film|preproduire",
                                        r"projection|dvd|episodes?|diffusion|post.production|location de camera|sonorisation|acteurs?|montage|video a la demande|tournage|generique|lien de visionnage"),
    "performance_or_seated_event": (r"recital|festival (?:de danse|de cinema|de musique|de theatre|du film)|spectacle (?:de danse|musical|de cirque|de theatre)|concert (?:de|du|classique)|representation theatrale",
                                  r"billet[s]?|places? (?:de concert|pour le spectacle)|representation[s]?|public|reservation|scene|salle de theatre|salle de concert|musiciens|billetterie|artistes"),
    "physical_device": (r"gourde[s]? (?:filtrantes?|isolantes?|reutilisable)|luminaires?|panneaux? solaires?|imprimante[s]? 3d|carnet[s]? (?:de notes|rechargeable)|vehicule electrique|siege enfant|casque (?:de velo|cycliste)",
                        r"bouteille|filtre\w*|piles|batterie|lumier\w*|fixture|installation|photovolta\w*|prototyp\w*|dimensions|longueur|materiau\w*|livraison|pieces?|fabrication"),
    "in_person_sports_or_travel": (r"courses? (?:cycliste|pedestre|a pied)|marathon|championnat[s]? (?:de france|de monde|d.europe)|tournoi (?:de rugby|de football|de volley)|rallye (?:raid|automobile)|participer au [a-z]+ trophy",
                                 r"dossard[s]?|equipement[s]?|achat[a-z]*|deplacement|inscription[s]?|entrainement|hebergement|vehicule|transports?"),
    "outdoor_conservation": (r"proteg\w* les baleines|replant\w*|plantation d.arbres|ecogarde[s]?|reintrodu\w*|sauver (?:la foret|la reserve)|nettoyage des plages",
                             r"terrain|forets?|plantation|plant[s]?|nettoyage|esp[eé]ces?|protection|collecte|pollution|animaux sauvages|livraison|outils"),
}
EXPLICIT_OBJECT = {
    "fabrication_of_concrete_non_game_goods": (
        r"(?:creer|produire|fabrication|acheter|acquisition|lancement|mise en vente|produire|precommander|commercialis\w*) (?:[a-z]+ ){0,5}(?:meubles?|sacs?|robes?|chaussures?|vestes?|lunettes?|gants?|serviettes?|bijoux|parfums?|mugs?|verres?|outils?|gourdes?|deodorants?|poufs?|tabourets?|fauteuils?|bougies|panneaux solaires|boites aux lettres)",
        r"achat|materiaux?|dimensions?|fournisseurs?|matiere|grammages?|livraison|confection|tailles?|emballage|packaging|fabriqu\w*|usine|outillage|equipement"
    ),
    "food_production_or_sales": (
        r"(?:premiere production|production|confection|fabrication|acheter|achat|acheter les ingredients|premiere gamme|precommande) (?:[a-z]+ ){0,5}(?:jus|soupe|cereales|biere|cafe|cidre|miel|chocolat|the|infusions?|biscuits?|gateaux?|boissons?|patisseries?|fromages?|confitures?|tisanes?)",
        r"pots?|bouteilles?|emballages?|fabrication|achat|producteur|conditionnement|eti?quette|pieces|ingredients|moules|recette|matiere premiere|saveurs?"
    ),
    "specific_recording_manufacture": (
        r"(?:financer|fabrication|creation|enregistrement|acheter|mixage|mastering|pressage|sortie|enregistrer|sortir|premiere production) (?:[a-z]+ ){0,5}(?:vinyles?|album|albums|cd|disque|ep|clip musical|musique)",
        r"studio|mastering|pressage|disque|vinyle|album|enregistr\w*|livret|mixage|production musicale|pochette"
    ),
    "specific_print_manufacture": (
        r"(?:financer|fabrication|creation|impression|editer|publier|financement|tirage|edition|realisation|maquettage|sortie) (?:[a-z]+ ){0,5}(?:livre|livres|roman|recueil|ouvrage|manga|magazine|bande dessinee|revue|fanzine|photobook|photographies?|album photo|calendrier|agenda)",
        r"editeur|imprimeur|editions?|impression|financement|isbn|epub|exemplaires?|broche|reliure|dedicac\w*|\d+ pages|couverture|tirages?|mise en page"
    ),
    "physical_facility_buildout": (
        r"(?:equiper|amenag\w*|renov\w*|ouvrir|ouverture|reouverture|acheter|restaur\w*|install\w*|construi\w*|construction) (?:[a-z]+ ){0,5}(?:local commercial|restaurant|cantine|librairie|cafe|cuisine|patisserie|boulangerie|epicerie|menuiserie|atelier de ceramique|hotel|ecole|maternite|garderie|refuge|salle de danse|salle de theatre|salle de concert|terrain de sport|terrain de basket|gymnase)",
        r"travaux|renov\w*|ameubl\w*|achat|bail|local|mobilier|equip\w*|four|cuisine|loyer|normes|d[eé]pot de garantie|repar\w*|artisan"
    ),
    "specific_narrative_recording": (
        r"(?:financer|realiser|produire|monter|post.production|tournage|montage|production|realisation|diffusion|investir) (?:[a-z]+ ){0,5}(?:court.metrage|long.metrage|film documentaire|film de fin d.etudes|film d.animation|documentaire|podcast documentaire|serie documentaire)",
        r"tournage|montage|materiel de tournage|camera|generique|post.production|acteurs?|musique originale|projection|captation|visionnage|coffret dvd"
    ),
    "physical_event_expenses": (
        r"(?:organiser|financer|location|realisation|creation|faire vivre|investir dans|preparer|mettre en scene|commissionner) (?:[a-z]+ ){0,5}(?:festival de musique|festival de danse|festival du film|concert|recital|spectacle vivant|spectacle de danse|spectacle de theatre|representation theatrale|soiree de concert)",
        r"billet[s]?|scene|location|billetterie|places?|spectateurs?|musicien[s]?|artistes?|cachets?|programmation"
    ),
    "health_or_charitable_payments": (
        r"(?:payer|financer|acheter|achat|acquisition|nous aider a|couverture|collecte|lancer) (?:[a-z]+ ){0,5}(?:frais veterinaires|frais medicaux|fauteuil roulant|consultations medicales|medical bills|chirurgie veterinaire|operation du chat|operation du chien|pompe a insuline|soins veterinaires|paniers alimentaires|repas chauds|denrees alimentaires|fournitures scolaires|forages?|cantines? scolaires)",
        r"veterin\w*|traitement|clinique|hospital\w*|malad\w*|assurance|factures?|prix|budget|ecole|beneficiaires?|association|livraison|transport|nourriture|alimen\w*|kit scolaire"
    ),
}
EXPLICIT = {label:(word(subject),word(corroboration)) for label,(subject,corroboration) in EXPLICIT_OBJECT.items()}

PATTERNS = {label: (word(head), word(detail)) for label,(head,detail) in CONFIRMED_MEDIUM.items()}
STOP_TERMS = word(r"jeu[x]?|game|ludique|figurines?|livre.?jeu|jeu de role|rpg|jdr|ttrpg|dnd|"
                  r"miniature[s]?|pions?|land tiles?|jouer|carta[s]? de juego|fantasy maps?|"
                  r"scenario[s]? de jeu|plateau de jeu|cartes de jeu|role.playing|jeu video|jeu de plateau")

def explicit_deliverable(loc, normalized):
    all_text=" ".join(normalized)
    all_text=re.sub(r"\bjeu de (cartes divinatoires|cartes d.oracle|construction en bois|cubes en bois)\b",r"\1",all_text)
    if VETO.search(all_text) or STOP_TERMS.search(all_text):
        return None
    results=[]
    heading=" ".join(normalized[:2])
    for label,(medium,detail) in PATTERNS.items():
        first=next((i for i in range(2) if medium.search(normalized[i])),None)
        if first is None:
            first=next((i for i in range(2,min(len(loc),12)) if loc[i][0]=="description" and
                        medium.search(normalized[i]) and PURPOSE.search(normalized[i])),None)
        if first is None:
            continue
        other=next((j for j,t in enumerate(normalized) if j>=2 and j!=first and detail.search(t)
                    and (loc[j][0].startswith("reward_") or loc[j][0]=="description_funding"
                         or PURPOSE.search(t)) and t!=normalized[first]),None)
        if other is None:
            continue
        # A campaign body term must be linked to the public introduction or the specific cost.
        if first>=2 and not detail.search(heading) and not (PURPOSE.search(normalized[other]) and loc[other][0]!="reward_title"):
            continue
        results.append((label,first,other))
    if len(results)==1:
        return results[0]
    funded=[]
    for label,(subject,detail) in EXPLICIT.items():
        first=next((i for i,t in enumerate(normalized) if loc[i][0] in ("title","subtitle","description_funding")
                    and subject.search(t)),None)
        if first is None:
            continue
        next_witness=next((i for i,t in enumerate(normalized) if i!=first and t!=normalized[first]
                     and detail.search(t) and (loc[i][0] in ("description_funding","reward_title","reward_description")
                         or (loc[i][0]=="description" and PURPOSE.search(t)))),None)
        if next_witness is not None:
            funded.append((label,first,next_witness))
    return funded[0] if len(funded)==1 and not results else None

def term_locators(loc,normalized):
    rich=[]
    for i,t in enumerate(normalized[2:],2):
        f,_,p,raw=loc[i]
        if len(t)<18:
            continue
        score=3*bool(PURPOSE.search(t))+2*(f=="description_funding")+int(f.startswith("reward"))
        if score:
            rich.append((-score,i,f,p,raw[:145]))
    return [(f,p,t) for _,_,f,p,t in sorted(rich)[:2]]
