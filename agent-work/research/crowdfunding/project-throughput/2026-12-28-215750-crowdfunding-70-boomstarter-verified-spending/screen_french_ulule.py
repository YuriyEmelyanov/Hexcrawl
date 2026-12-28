"""French-specific named products and exact economics of their production."""
FORMATS = {
    "fr": {
        "print_narrative": (
            r"ce (?:nouveau |premier )?(?:roman|livre|ouvrage)|mon (?:nouveau |premier )?(?:roman|livre)|"
            r"notre (?:nouveau |premier )?(?:roman|livre)|livre (?:de photographies|photographique|illustre|de recettes)|"
            r"roman (?:jeunesse|fantastique|d.aventures?|autobiographique|historique|graphique)|"
            r"l.autobiographie|album (?:illustre|photo)|ce (?:manga|recueil|roman graphique|carnet de voyage)|"
            r"bande dessinee (?:en couleur|en noir et blanc|du dessinateur|de .{4,24})|"
            r"livre (?:broche|relie) de \d+ pages|un premier tirage|notre premier manga",
            r"impression (?:de \d+|de la bande dessinee|des exemplaires|des livres|des albums|"
            r"du livre|du roman|de l.ouvrage|du recueil|du manga|du premier tome|de ce livre|du catalogue)|"
            r"imprimer (?:le roman|notre livre|\d+ exemplaires)|tirage (?:du roman|du livre|de la bd|"
            r"de \d+ exemplaires)|reli\w* (?:du livre|des exemplaires)|correction (?:du manuscrit|du roman)|"
            r"declara\w* a la bnf|mise en page (?:du livre|du roman|du manuscrit)|"
            r"imprimerie (?:de|pour) .{2,25} exemplaires|frais d.imprimeur|devis de l.imprimeur|"
            r"cout du livre a l.impression|impression et envoi des livres"),
        "printed_nonfiction": (
            r"revue (?:independante|artistique|culturelle|imprimee|en papier)|un (?:nouveau |premier )?magazine|"
            r"notre journal|periodique imprim\w*|livre entretien|catalogue d.exposition|"
            r"une monographie|collection de photographies|une petite maison d.edition",
            r"impression (?:du prochain numero|de la revue|du magazine|du journal|du catalogue|du premier numero)|"
            r"imprimer (?:la revue|le magazine|le journal|le numero)|distribuer (?:le magazine|la revue)|"
            r"tirage (?:du journal|de la revue|du magazine|de notre revue)|"
            r"maquettage (?:du magazine|de la revue)|impression des numeros|acheminement du journal"),
        "filmed_narrative": (
            r"le (?:court.metrage|long.metrage|film|telefilm) (?:est|sera|raconte|documentaire|de fiction|de [a-z]+)|"
            r"premier (?:long.metrage|court.metrage|film)|"
            r"un (?:court.metrage|long.metrage|film documentaire)|"
            r"la (?:webserie|serie documentaire)|court.metrage de fin d.etudes|projet de film",
            r"cachets? (?:des comediens|des acteurs|du chef operateur)|"
            r"(?:payer|remuner\w*|defray\w*|dedommag\w*) (?:les acteurs|les comediens|l.equipe du film|le montage)|"
            r"location (?:d.une camera|des cameras?|de (?:projecteurs?|decors?)|"
            r"d.un plateau de tournage|de lieux de tournage|du materiel de tournage)|"
            r"pour le tournage (?:du film|de .{3,24} court.metrage)|"
            r"(?:frais|depens\w*) (?:de projection|de tournage|de post.production)|"
            r"montage et etalonnage|inscription aux festivals de cinema|location camera"),
        "studio_music": (
            r"(?:ce|mon|notre|le) (?:nouveau |premier |premiere |second |deuxieme |troisieme )?(?:album|ep|cd|vinyle)|"
            r"album (?:(?:de|du) (?:rock|jazz|piano|guitare|chansons?|groupe)|studio|solo)|"
            r"notre prochain disque|un disque vinyle|un nouvel enregistrement",
            r"studio d.enregistrement|jours? (?:de studio|d.enregistrement)|"
            r"(?:frais|couts?|budget) (?:de studio|du studio|d.enregistrement|de mixage|de mastering)|"
            r"pressage (?:du cd|du vinyle|des cd|des disques|des vinyles|de \d+ vinyles)|"
            r"fabrication (?:des vinyles|du cd|des cd|du disque)|duplication (?:du cd|des cd)|"
            r"(?:payer|remuner\w*) (?:le studio|le mixage|les musiciens|l.ingenieur du son)|"
            r"mastering (?:des titres|de \d+ titres|de l.album)|l.enregistrement des chansons"),
        "local_food_premises": (
            r"ouvrir (?:ma|notre|la|une|un) (?:boutique de |petite )?(?:boulangerie|epicerie|restaurant|cantine|salon de the)|"
            r"(?:un|mon|notre) (?:salon de the|tricycle .{1,15} glace|cafe associatif|bar a jus|snack|food.truck)|"
            r"(?:notre|cette|la) (?:cantine de quartier|cuisine professionnelle|"
            r"boulangerie|conserverie|ferme fromagere|patisserie|brasserie)",
            r"(?:acheter|acquisition|achat) (?:d.un four|d.un fournil|d.un refrigerateur|du camion cuisine|"
            r"d.un batteur|d.un petrin|d.un piano de cuisson|d.une vitrine refrigeree)|"
            r"(?:louer|amenager|reparer|renover) (?:le fournil|la cuisine|le restaurant|le local de fabrication)|"
            r"mise aux normes (?:du fournil|de la cuisine|du camion)|"
            r"des tables et des chaises|amenagement de l.epicerie|achat de farine"),
        "civic_infrastructure": (
            r"ecole (?:primaire|maternelle|elementaire)|notre (?:ecole|maternelle)|"
            r"(?:la|une) (?:cantine scolaire|bibliotheque scolaire|salle de classe)|"
            r"(?:les|des) (?:eleves|ecoliers) (?:du village|de cette ecole)|"
            r"centre (?:d.hebergement|pour les jeunes|social|socioculturel)|"
            r"association (?:du village|d.aide aux enfants)|une salle municipale",
            r"(?:achat|installation|remplacement) (?:de (?:tableaux scolaires|bancs|pupitres|"
            r"radiateurs|sanitaires|toilettes|fournitures scolaires)|du mobilier scolaire)|"
            r"(?:renovation|reparation|construction) (?:de la salle de classe|du toit|des sanitaires|du preau scolaire)|"
            r"equipement des salles de classe|construction de latrines|achat de cartables"),
        "real_race_or_trip": (
            r"participer (?:au |aux |a la |a l.)(?:championnats?|course|marathon|epreuve sportive|"
            r"raid 4l|4l trophy)|notre (?:marathon|raid|expedition polaire)|"
            r"(?:un|ce|notre) (?:sejour scolaire|voyage scolaire|voyage educatif|sejour en classe de mer)|"
            r"rencontre sportive (?:de|a) |notre equipage participe|"
            r"pendant (?:le|la) (?:marathon|rallye|tour cycliste)|"
            r"finir (?:le |la )?(?:marathon|trail) de",
            r"(?:droits|frais) d.inscription|inscription (?:au marathon|a la course|au championnat|au 4l trophy)|"
            r"achat (?:de billets d.avion|de dossards|de billets de train)|"
            r"frais (?:d.hebergement des sportifs|de deplacement de l.equipe|de transport des eleves)|"
            r"location (?:d.un minibus|du car|d.un voilier)|"
            r"preparation mecanique|pris[e]? en charge de l.hebergement"),
        "farm_or_workshop": (
            r"notre (?:exploitation agricole|ferme|jardin partagé|verger|atelier de ceramique|atelier de couture)|"
            r"projet de (?:maraichage|verger|ferme pedagogique|ferme bio)|"
            r"agriculture (?:maraichere|biologique)|un atelier de (?:ceramique|menuiserie|poterie)|"
            r"creer une (?:ferme|pepiniere)",
            r"achat (?:de semences|de plants|d.un tracteur|d.une serre|de ruches|d.un four de potier|"
            r"d.un four a ceramique|d.une machine a coudre|d.un tour de potier)|"
            r"installation (?:d.une serre|d.un poulailler|d.un systeme d.irrigation)|"
            r"systeme d.arrosage goutte a goutte|reparer la serre|achat du materiel d.apiculture"),
        "live_event": (
            r"un (?:festival de danse|festival de theat\w*|festival de cinema|concert|spectacle de cirque)|"
            r"une (?:piece de theatre|exposition photo|exposition de peintures|exposition de sculptures|tournee theatrale)|"
            r"cette (?:exposition|piece de theatre|tournee de concerts)|"
            r"(?:jouer|danser) sur scene|notre spectacle|notre festival",
            r"(?:payer|remuner\w*) (?:les comediens|les musiciens|les artistes|les intervenants du festival)|"
            r"location (?:d.un theatre|d.une salle de spectacle|de la galerie|de la salle d.exposition|de l.espace d.exposition)|"
            r"tirages photographiques|cadres pour l.exposition|deplacements des artistes|"
            r"costumes de scene|cachets? (?:des artistes|des comediens|des musiciens)|"
            r"location (?:du|de) materiel (?:sonore|de sonorisation|de lumiere)|"
            r"fabrication (?:des decors|des costumes du spectacle)"),
    }
}
COST = r"cout\w*|frais|depens\w*|financ\w*|paiem\w*|couvri\w*|budget|contribu\w*|ach[ea]t\w*|locat\w*|servir\w*|payer|remuner\w*|permettr\w*|acquis\w*|collecte|fonds|argent|particip\w*|total\w*"

if __name__ == "__main__":
    from pathlib import Path
    import sys

    import screen_multilingual_ulule as shared

    shared.RULES = {
        language: [(label, shared.word(scope), shared.word(expense))
                   for label,(scope,expense) in rules.items()]
        for language,rules in FORMATS.items()
    }
    shared.COSTS = {"fr": shared.word(COST)}
    shared.EXTRA_RISK = shared.re.compile(
        shared.EXTRA_RISK.pattern +
        r"|\b(?:jeux? de roles?|jeux? d.aventures?|club de jeux?|meneurs? de jeu|"
        r"livres? de regles|regles du jeu|guide du maitre|hexagones?|gros hex|"
        r"grille hexagonale|livre dont .{0,24}heros|aventure dont .{0,25}heros|"
        r"jeu cooperatif|jeu narratif|plateau a explorer|terrain de jeu|"
        r"cartes de lieux|figurines? a jouer|jeu de developpement|jeu de simulation|"
        r"videogame|jouer en ligne|jeu video|dons a plusieurs campagnes pour le meme|"
        r"publie sur kickstarter|publie sur gamefound|publie sur backerkit)\b"
    )
    arguments=sys.argv[1:]
    qa_file=None
    if arguments[0]=="--qa":
        qa_file=Path(arguments[1])
        arguments=arguments[2:]
    root,*sources=map(Path,arguments)
    shared.run(root,sources,qa_file)
