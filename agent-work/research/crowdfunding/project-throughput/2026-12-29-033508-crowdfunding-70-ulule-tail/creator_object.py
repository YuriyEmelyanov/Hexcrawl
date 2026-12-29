"""Recognize independently stated named deliverables in original title/pitch and story."""
import re

PATTERNS = {
    "fixed_book_or_periodical": (
        r"precommand\w+.{0,30}(?:livre|album|manga|roman|numero)|\b(?:roman|bande dessinee|recueil de poesie|recueil de textes|livre de cuisine|livre de recettes|livre photo|livre pour enfants|livre jeunesse|photobook|fanzine litteraire)\b",
        r"\b(?:tome|volume|pages|imprimer|impression|exemplaires?|ecrit ce|ce roman|le roman|notre roman|chapitres?|premier livre|livre illustre|planches|tirage|reliure|dedicac\w+)\b",
    ),
    "feature_or_short_film": (
        r"\b(?:court[ -]?metrages?|long[ -]?metrages?|films? (?:documentaires?|de fiction)|documentaire (?:animalier|musical|de voyage)|film d.animation|projet de film|web[ -]?series?|short film|feature film|cortometraje|kortfilm)\b",
        r"\b(?:tournage|post[ -]?production|camera|projections?|etalo[nm]n\w+|documentaire|realisateur|realisatrice|realis\w+.{0,20}(?:ce |un |notre )?(?:film|court.metrage)|scene de tournage|producteur|montage|filmer|filming|shooting|cinematograph\w+)\b",
    ),
    "physical_music": (
        r"\b(?:(?:enregistrer|financer|presser|enregistr\w+|production d[eu]) (?:le |du |un |d.un |notre |mon )?(?:mon |notre )?(?:premier |second |nouveau |nouvel )?(?:album|ep|cd|vinyle)|(?:album|disque) (?:de jazz|musical|en vinyle|de rock)|premier album|death metal ep|new single|nuevo disco|debuutalbum|album di canzoni)\b",
        r"\b(?:mixage|mastering|musique|enregistr\w+|chansons?|orchestre|musicien\w*|groupe|album|disque|studio|cd|vinyle|singles?)\b",
    ),
    "local_premises": (
        r"\b(?:ouvrir|ouverture|reouverture|renovation|renover|restauration|reamenager|amenagement|creer|creation) .{0,62}\b(?:restaurant|restaurant solidaire|salon de the|librairie|patisserie|boulangerie|epicerie|garderie|brasserie|friperie|cafe associatif|refuge|salle de concert|salle de danse|atelier de ceramique|atelier de poterie|cabinet dentaire|cabinet medical)\b",
        r"\b(?:local|magasin|travaux|renovation|chantier|ouvrir nos portes|ouvre ses portes|surface au sol|mobilier|terrasse|restaurateur|four a pain|comptoir|vitrine|cuisine|patisseries|fournisseurs|en ville|au coeur du quartier|au coeur du village|notre adresse)\b",
    ),
    "real_trip": (
        r"\b(?:4l trophy|rallye aicha des gazelles|trophee roses des sables|europraid|expedition (?:scientifique|polaire|en kayak|en voilier)|stage infirmier|stage infirmiere|stage humanitaire|stage a l.etranger|voyage (?:humanitaire|solidaire)|chantier solidaire|etudiants? infirmiers?)\b",
        r"\b(?:association|carburant|transport|pieces mecaniques|equipage|fournitures scolaires|materiel scolaire|billets? d.avion|billets? de train|frais d.inscription|permis|frais de douane|hebergement|orphelinat|matelas|meubles|construire)\b",
    ),
    "physical_show": (
        r"\b(?:spectacle (?:de danse|de cirque|de marionnettes?|musical)|festival (?:de theatre|de musique|de danse|de films?|de cinema)|festival d.avignon|comedie musicale|piece de theatre|fete de la musique|classical concert|dance festival|obra de teatro|festival di teatro)\b",
        r"\b(?:scene|sur les planches|representation[s]?|spectacle[s]?|compagnie de theatre|troupe|programmation|concert[s]?|comediens?)\b",
    ),
    "household_product": (
        r"\b(?:gamme|fabrication|acheter|marque|creation|production|confection|collection) .{0,55}\b(?:biscuits|chaussettes|chaussures|savons|bougies|mugs|sacs en toile|vaisselle|bijoux|parfums|tee.shirts|t.shirts|epices|fromages|laits vegetaux|huiles d.olive)\b",
        r"\b(?:matieres premieres|emballage|etiquett\w+|ingredients|coffret|atelier|savonnerie|matiere|lin biologique|artisans|fait main|made in france|commandes|prod\w+|fabriqu\w+)\b",
    ),
    "direct_animal_care": (
        r"\b(?:sauver (?:un |des |les )?(?:chiens?|chats?|animaux|chevaux)|refuge (?:pour (?:des |les )?(?:animaux|chiens?|chats?)|canin|animalier)|soutien (?:au |aux )?(?:soins veterinaires|refuge animalier))\b",
        r"\b(?:sterilisation|frais veterinaire[s]?|veterinaire[s]?|soins|croquettes|nourriture|adoption|animaux abandonnes|chiots|chatons)\b",
    )
}
PATTERNS = {label: [re.compile(x) for x in pair] for label,pair in PATTERNS.items()}

def evidence(about, norm):
    lead = norm(about[0])
    creator = [norm(p) for p in about[1:21]]
    result = []
    for label, (heading, detail) in PATTERNS.items():
        spec = heading.search(lead)
        if not spec:
            continue
        found = next(((i, m.group()) for i, p in enumerate(creator, 1)
                      if len(p.split()) >= 8 and (m := detail.search(p))), None)
        if found:
            result.append((label, spec.group(), found))
    return result
