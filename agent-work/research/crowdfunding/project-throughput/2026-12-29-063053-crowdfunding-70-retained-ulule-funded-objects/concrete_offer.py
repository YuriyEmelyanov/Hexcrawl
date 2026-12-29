"""Recognize original Ulule offers using declared objects and corroborating budget or reward text."""

import re


def expression(text):
    return re.compile(r"\b(?:" + text + r")\b")


# (Object stated in the title/story, corroborating expenditure or reward.)
FAMILIES = {
    "fixed_illustrated_or_fiction_book": (
        r"roman(?:s)?(?:\s+(?:graphique|fantasy|historique|policier|jeunesse|illustre|autobiographique|independant))?|romantasy|dark romance|urban fantasy|novella|recueil de (?:mes |nos )?(?:nouvelles|poemes|textes)|bande[ -]dessinee|ouvrage (?:illustre|numerique|dedicace)|livre(?:s)? (?:d.art|jeunesse|photographique|illustre|de cuisine|de (?:recettes|poesie|contes))|(?:tome|volume)\s*[-:–]?\s*(?:[1-9]|un|deux|trois|quatre)|novela (?:historica|ilustrada|infantil)|stripboek|stripalbum|graphic novel",
        r"exemplaires? (?:papier|broches?|dedicaces?|numeriques?|signe[se]s?|relies?|personnalises?|de (?:mon|ma|notre|ce|cette|du|des|la|le) (?:roman|livre|bd|tome|ouvrage))|(?:le |un |ton |mon |notre )?(?:roman|livre|tome|ouvrage) (?:en (?:version |format )?(?:papier|ebook|broche)|broche|relie|dedicace|avec (?:dedicace|couverture))|impression (?:d[ue] |des |de (?:la |ce |ces |mon |notre |ma )?)(?:romans?|livres?|tomes?|ouvrages?|bd|exemplaires?\b)|payer (?:l.imprimeur|la correctrice)|(?:frais|couts?|devis) d.impression|imprimer (?:mon |notre |le |ce |les )?(?:livres?|romans?|tomes?|exemplaires?)|couverture (?:rigide|souple|cartonnee)|version (?:papier|brochee) (?:du |de (?:la |mon |notre ))(?:roman|livre|bd)|drukkosten van (?:mijn|ons|het) (?:strip|boek)|(?:gedrukt|gesigneerd) (?:boek|stripalbum)",
    ),
    "fixed_film_or_documentary": (
        r"court[ -]?metrages?|long[ -]?metrages?|documentaire|film (?:documentaire|historique|d.animation|de fiction|independant)|docu[ -]?fiction|making[ -]of|ficcion cinematografica|cortometraggio|documentairefilm|short film",
        r"(?:location|achat|louer) (?:d.une |de |du |des |de l.){1,2}(?:camera|materiel de tournage|studio de tournage|materiel de prise de son)|(?:equipe|jours?|journees?) de tournage|sous.titrage (?:du |des |de )?(?:film|video)|participer au tournage|avant.premiere (?:a |du |de |en )|lien (?:prive|numerique) (?:du|de |pour visionner)|generique (?:du |de fin|de la )|projections? (?:privees?|du film|en salle)|affitto di attrezzatur\w*|filmlocatie|camera rental",
    ),
    "fixed_recording": (
        r"(?:album|ep|cd|vinyle|disque) (?:musical|de chansons|de musique|de jazz|de rock|de metal|de rap|enregistre|live)|(?:premier|deuxieme|nouveau|nouvel|dernier|notre|mon) (?:album|vinyle|ep)\b|(?:enregistrer|sortir|graver|produire) (?:le|notre|mon|un) (?:album|vinyle|disque)|nieuw album|nuovo album|nuevo disco",
        r"(?:album|cd|vinyle|opuscule) (?:dedicace|signe|en avant.premiere|en version (?:physique|digitale|numerique))|(?:mixage|mastering|pressage|duplicat\w*|enregistrement) (?:de |des |du |en |et |sur |d.un |d.une )?(?:album|vinyle|cd|pistes|disques?|morceaux?|studio|ep)|location (?:d.un |du |de )studio d.enregistrement|enregistrement de (?:nos|mes|ces) (?:chansons|compositions)|recording studio",
    ),
    "physical_arts_or_performance": (
        r"exposition (?:de|des|a|au|photos?|photo[ -]?graphique|itinerante|artistique)|exposition (?:des |d.un |de la )?[a-z-]+ d.art|festival (?:d.avignon|de danse|de theatre|de musique|de cinema|culturel|artistique)|concert (?:de|benefique|caritatif|participatif)|spectacle (?:de danse|de theatre|musical|vivant)|compagnie de (?:danse|theatre|cirque)|theatre d.avignon",
        r"location (?:de |du |d.un |de la |d.une )?(?:salle|theatre|scen\w*|chapiteau|projecteur|materiel scenique|materiel de projection)|billets? (?:d.entree|pour le concert|de spectacle|pour le spectacle)|places? (?:pour l.exposition|de concert|pour la representation|pour le spectacle)|tirages? (?:des photos|photographiques)|accrochage (?:des oeuvres|de l.exposition)|remunerer (?:les|des) (?:musiciens|artistes|comedien\w*)",
    ),
    "physical_catering_or_shop": (
        r"restaurant(?:s)?|food[ -]truck|epicerie (?:fine|vrac|solidaire)|boulangerie|patisserie|salon de the|cafe (?:associatif|culturel)|coffee shop|bar a (?:cafe|jus|chocolat)|atelier (?:de |d.)?(?:ceramique|couture|poterie)|donnons vie a (?:une|notre) boutique",
        r"achat (?:d.un |d.une |du |des |de )?(?:four professionnel|four a pain|chambre froide|materiel (?:de cuisine|de boulangerie|de patisserie)|machine a cafe|moulin a cafe|tour de potier)|(?:refaire|repeindre|amenager|agrandir) (?:notre |mon |le |ce )?(?:local|atelier|commerce|salle de restaurant)|(?:loyer|bail) (?:du |de ce |de mon |de notre )?(?:restaurant|atelier|local)|(?:menu|patisseries?|plats|pains) a (?:deguster|emporter)|cours (?:de|d.) (?:poterie|ceramique|patisserie)",
    ),
    "physical_community_or_help": (
        r"refuge (?:pour |d.)?(?:animalier|animaux|chiens|chats)|orphelinat|aide (?:aux victimes|humanitaire|alimentaire)|hopital (?:pour |des |de )?(?:enfants|veterinaire)|handicap|association (?:protectrice|de protection)|association humanitaire|lutte contre le cancer|urgence veterinaire|clinique veterinaire",
        r"(?:frais|honoraires) veterinaires|achat (?:de |d. |des |d.un |d.une ){1,2}(?:medicaments|fauteuil roulant|protheses?|croquettes|nourriture|materiel medical|produits de premiere necessite)|(?:acheter|financer) (?:un |une |le |la |des )?(?:fauteuil roulant|medicaments|protheses?|vaccins)|sacs de croquettes|soins (?:veterinaires|medicaux)|achat d.animaux (?:pour |au )?refuge",
    ),
    "physical_agriculture_or_conservation": (
        r"ferme (?:agroecologique|familiale|biologique|maraichere)|maraichage|verger (?:bio|agroecologique|circulaire)|apiculture|rucher (?:ecologique|pedagogique|biologique)|potager (?:bio|solidaire|educatif|partage)|plantation d.arbres|agroforesterie|installation paysanne",
        r"achat (?:de |d. |des |d.un |d.une ){1,2}(?:serres?|tracteur|materiel maraicher|semences|ruches|arbres fruitiers|plants? de |pompe d.irrigation)|(?:planter|plantation de|irrigation de|entretenir) (?:notre |le |un |les )?(?:verger|potager|arbres|cultures)|paniers? (?:bio|de legumes|de fruits)",
    ),
    "physical_clothing_or_cosmetics": (
        r"(?:collection|marque|ligne) (?:de |d.)?(?:vetements|t.shirts?|sous.vetements|chaussures|chaussettes|parfums?|cosmetiques|sacs en cuir|robes|joaillerie)|savon(?:s)? (?:artisanal|naturel|saponifie)|parfum (?:unisexe|naturel|artisanal|francais)|parfumerie|sac a dos (?:en |etanche|de voyage)|t.shirts? (?:en coton|bio|ethiques?)",
        r"(?:premiere |premiers? )?(?:production|fabrication) (?:de |des |du |d.un |d.une |de mon |de nos |de notre ){1,2}(?:t.shirts?|parfums?|flacons?|savons?|vetements|sacs|baskets|chaussures)|flacon (?:de |du |\d+\s?ml)|(?:lot|pack|coffret) de (?:\d+ |[a-z]+ )?(?:parfums?|savons?|chaussettes)|fabrication (?:en laboratoire|en atelier textile)|tailles? (?:xs|s m|m xl)|acheter (?:les |des |du )?(?:tissus|coton|cuir|flacons?)",
    ),
    "real_trip_or_sport_event": (
        r"raid (?:humanitaire|automobile|sportif)|4l[ -]?trophy|triathlon (?:de |d.)|trek (?:solidaire|humanitaire)|expedition (?:scientifique|polaire|alpine|cinematographique)|championnat (?:de danse|de judo|de karate|de france|de taekwondo)|saison de (?:voile|ski|rugby)|participer (?:au |aux )?(?:24 heures|marathon|course nautique)",
        r"(?:billets?|frais) (?:d.avion|de deplacement|de transport)|(?:deplacement|transport) (?:de l.equipe|des sportifs|du materiel)|(?:payer|financer) (?:les |l.)?(?:inscription|hebergement|frais d.inscription)|reviser (?:la |notre )4l|achat (?:d.un |de |du |d.une )?(?:bateau|kayak|sac de couchage|equipement de plongee)",
    ),
}
RULES = {label:(expression(head),expression(witness)) for label,(head,witness) in FAMILIES.items()}

INTENT = expression(
    r"cette (?:campagne|collecte) (?:servira|permettra|vise|a pour but)|"
    r"financement (?:servira|permettra|est destine)|financer|afin de (?:construire|creer|acheter|imprimer|reparer|renover)|"
    r"lancer (?:une |la )?(?:production|premiere serie)|votre (?:aide|soutien) (?:permettra|financera)|"
    r"participer a (?:l.achat|la renovation|la construction|l.impression|l.enregistrement|la fabrication)|"
    r"precommand(?:e|ez|er)|prevente(?:s)?"
)


def propose(title_and_story, budget, rewards, normalize):
    story = [normalize(t) for t in title_and_story[:20]]
    expenses = [normalize(t) for t in budget[:24]]
    offers = [normalize(str(t or "")) for t in rewards[:28]]
    found = {}
    for family, (object_rule, evidence_rule) in RULES.items():
        anchor = next(((i,m.group()) for i,text in enumerate(story) if (m:=object_rule.search(text))),None)
        if anchor is None:
            continue
        j, obj = anchor
        witness = next(((i,m.group()) for i,text in enumerate(expenses) if (m:=evidence_rule.search(text))),None)
        if witness:
            k, expense = witness
            found[family]=(j,k,obj,expense,None)
            continue
        reward = next(((i,m.group()) for i,text in enumerate(offers,1) if (m:=evidence_rule.search(text))),None)
        if reward and (j==0 or INTENT.search(story[j])):
            ri, phrase = reward
            found[family]=(j,-1,obj,phrase,ri)
            continue
        same = next(((i,m.group()) for i,text in enumerate(story) if INTENT.search(text)
                      and object_rule.search(text) and (m:=evidence_rule.search(text))),None)
        if same:
            i, phrase = same
            found[family]=(i,-1,obj,phrase,None)
    if len(found)==1:
        family, (j,k,obj,phrase,reward)=next(iter(found.items()))
        return family,j,k,obj,phrase,reward
    return None
