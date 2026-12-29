"""Find the same authored product in the funding statement and in original reward text."""
import re
from closed_offer import words

TABLE = words(
    r"jeu[x]? (?:de roles?|de societe|de plateau|de figurines)|jeu[x]? (?:de table|sur table)|"
    r"campagne (?:de jeu|jouable)|maitre du jeu|scenario[s]? (?:jouable|pour le jeu)|"
    r"carte[s]? (?:du monde|de regions?|hex\w*)|livres? dont vous etes|livre.jeu|gamebook|"
    r"tabletop|role.playing|2d6|dnd|d20|jdr|ttrpg|table de rencontres|rpg|hexcrawl|hexagon\w*|pointcrawl|"
    r"rollenspiel|juego[s]? de rol|jeu de cartes|board ?games?|deck.building|"
    r"extension (?:pour le jeu|du jeu)|miniatures? pour|figurines? pour|donjons? et dragons?|"
    r"kickstarter|backerkit|gamefound|boomstarter|planeta\.ru|"
    r"notre premiere campagne|campagne precedente|deuxieme campagne|second lancement|seconde campagne|encore une campagne"
)
FORMATS = {
    "commissioned_recorded_music": (
        r"album|disque|\bep\b|vinyle|studio d.enregistrement|mastering|enregistrement (?:de|du)",
        r"(?:cd|vinyle|k7|cassette) (?:dedicac\w*|physique|presse\w*|du|de notre|de mon|de l.album)|"
        r"(?:format|version) (?:cd|vinyle|mp3|wav)|album (?:digital|physique|dedicac\w*|au format|numerique|telechargeable)|"
        r"(?:telechargement|lien|copie) (?:de l.album|du disque|du cd|du vinyle)|"
        r"(?:chansons|titres|morceaux) (?:de l.album|a telecharger)|(?:un|le|du) (?:cd|vinyle) (?:avec|et|en|de)|"
        r"\b1 (?:album|cd|vinyle)\b",
        r"concert|musiqu\w*|chanson\w*|studio|musicien\w*|mastering|mixage|tracklist|des titres|mes titres",
    ),
    "commissioned_fiction_publication": (
        r"roman|recueil|poesie|livre jeunesse|ouvrage|litteraire|\bbd\b|bande dessinee|webtoon|livre (?:de contes|pour enfants)|tome|manga",
        r"(?:roman|livre|tome|recueil|manga|bd) (?:dedicac\w*|signe\w*|broche\w*|imprime\w*|physique|en epub|au format epub)|"
        r"(?:un exemplaire|une copie) (?:papier|du roman|du recueil|du tome|de mon livre|de la bande dessinee|de la bd)|"
        r"(?:un|le|mon|du|notre) roman (?:en (?:format|version)|personnalise|avec)|(?:edition|version|format) (?:papier|relie\w*|broche\w*)|"
        r"(?:1|un) (?:manga|roman|tome)\s+(?:[1-9]|de|et|avec)|reproduction (?:du livre|de la bd)|exemplaire dedicace\w*",
        r"lecteurs?|imprime\w*|isbn|epub|editeur|autrice|auteure|edition|illustratrice|illustrateur|\d+ pages|livraison|litterair\w*",
    ),
    "commissioned_recorded_film": (
        r"film|cinema|court.metrage|long.metrage|documentaire|production audiovisuelle|serie (?:web|animee|de films)|webserie|tournage",
        r"(?:dvd|blu.ray|copie) (?:du|de notre|de mon|de ce) (?:film|court.metrage|documentaire)|"
        r"(?:lien|acces) (?:prive|exclusif|au film|au documentaire|de visionnage)|"
        r"generique (?:du|de notre|de mon|de fin|en tant que)|nom au generique|"
        r"(?:projection|visionnage|avant.premiere) (?:du|de notre|de mon) (?:film|court.metrage|documentaire)|"
        r"(?:invitation|billet|place) (?:a|pour) (?:l.avant.premiere|la projection|le tournage)",
        r"tournage|acteurs?|comediens?|metteur en scene|distribution|festival|montage|realisation|product(?:eur|ion)|sequences?",
    ),
    "commissioned_live_event": (
        r"concert|festival|recital|spectacle vivant|theatre|circassien|representation|defile|biennale",
        r"(?:une|deux|[1-9]|des|votre|ta) (?:places?|invitations?|billets?|pass) (?:a|au|aux|pour) (?:le|la|les|l.|un |notre )?\s*(?:concert|festival|spectacle|representation|theatre|soiree)|"
        r"(?:places?|pass|billets?) (?:vip|coupe.file|valable[s]?)|rencontre avec (?:la troupe|les artistes)|"
        r"(?:entree|billet) pour (?:le festival|la projection|les representations)",
        r"salle|spectateurs?|programmation|scene|representations?|tournee|public|conservatoire|artistes?",
    ),
    "commissioned_beauty_items": (
        r"cosmetique|savon|parfum|soins? (?:de la peau|du visage|du corps)|shampoing|beaute|savonnerie|huile cosmetique",
        r"(?:savons?|bougies? parfumees?|shampoings?|creme|baume|parfum|serum|flacon) (?:de|surgras|solide|visage|huile|hydrate|[0-9])|"
        r"(?:baume|creme|serum|shampoing) .{0,30}[0-9]+\s*(?:ml|g)|(?:un|deux|trois|[1-9]) (?:savons?|shampoings?|cremes?)",
        r"glyc[eé]rine|saponification|composition|ingredient|hydrat\w*|flacon|beurre de|huiles|peau|recharge|eczema",
    ),
    "commissioned_wearable_product": (
        r"collec(?:tion|tions)|vetement|chaussettes|mode ethique|sac a main|lingerie|chaussures|creations? textiles?|textile|t.shirt",
        r"(?:t.shirt|chemise|pantalon|sweat|chaussettes?|robe|culottes?|veste|jupe|chaussures?|sandales?) (?:en (?:lin|coton|laine|cuir)|de taille|a votre taille|de votre choix|taille|couleur au choix|personnalise\w*)|"
        r"(?:une paire|[1-9] paires?|deux paires?|trois paires?) (?:de chaussettes|de chaussures|de sandales)|"
        r"(?:une|trois|deux) (?:culottes?) (?:menstruelles?|en coton)|t.shirt (?:unisexe|femme|homme)",
        r"made in|coton|laine|textile|tissage|couture|lingerie|tailles|confection|tissu|fibre|doublure|cuir|sous.vetement",
    ),
    "commissioned_food_production": (
        r"epicerie|miel|brasserie|biere|cidre|cafe|chocolat|chocolaterie|terrines?|alimentair\w*|fromag\w*|biscuit\w*|boulangerie",
        r"(?:un|deux|trois|quatre|cinq|[1-9]) (?:paniers?|pots?|paquets?|tablettes?|sachets?|bouteilles?) (?:de miel|de confiture|de cafe|de the|de biere|de cidre|de biscuits|de chocolat)|"
        r"(?:[0-9]+\s*(?:g|kg|cl|ml)) (?:de miel|de chocolat|de cafe|de confiture|de the)|"
        r"(?:biere|cidre|sirop) (?:brasse\w*|artisanal\w*|de [0-9]+\s*cl)|kit de degustation",
        r"pour degust\w*|agricultur\w*|ingredient\w*|recett\w*|alimentair\w*|production| saveurs?|gourmand\w*|locaux|terroir|recolt\w*",
    ),
    "commissioned_in_person_venue": (
        r"librairie|cafe|boulangerie|epicerie|restaurant|cantine|salon de the|coffee.shop|atelier de ceramique|cave a vins?",
        r"(?:repas|petit.dejeuner|brunch|pizza|boisson|degustation|cafe) (?:pour deux|offert|a retirer|sur place|che[z] (?:nous|vous))|"
        r"(?:en|dans notre|a la) (?:boutique|librairie|boulangerie|patisserie|epicerie)|"
        r"(?:sur place|dans notre restaurant|au restaurant|chez nous) (?:pour|dans|avec|et|a)|bons d.achat (?:en|au|pour)",
        r"local (?:situe|commercial)|travaux|terrasse|ouverture|inauguration|ouvert (?:a|en)|boutique|quartier|clients?|rayons?|grandes tables",
    ),
}
SPECS = {k: tuple(words(x) for x in v) for k,v in FORMATS.items()}

FUND = words(
    r"financer|financement|collecte|crowdfunding|objectif|budget|sortie|realisation|"
    r"creation|enregistrement|production|fabrication|conception|editer|publier|imprimer|acheter|"
    r"ouvrir|lancer|travaux|^projet|participer|nous aider|aidez.nous|soutenir|"
    r"precommand\w*|organiser|cout|achats?|recolt\w*|mise en place"
)
COMMON = set("avec dans pour et les des une notre votre chez ce cette cela faire projet ulule quand au aux qui vous nous ma mon son ses moi elle tout sur par leur pour nos vos mes".split())

def distinctive(value):
    return {t for t in re.findall(r"\b\w{4,}\b",value) if t not in COMMON and not t.isdecimal()}

def evidence(entry, norm):
    offers=entry["reward_details"]
    campaign=[entry["title"]+" "+entry["pitch"], *entry["fields"]["description"]["paragraphs"],
              *entry["fields"]["description_funding"]["paragraphs"]]
    author=[norm(t) for t in campaign]
    rewards=[(r["position"],r["id"],k,p,norm(p),r["titles"])
             for r in offers if r["id"] is not None
             for k,p in enumerate(r["paragraphs"],1) if p]
    everything=" ".join([*author,*(r[4] for r in rewards)])
    if TABLE.search(everything):
        return None
    keywords=distinctive(norm(entry["title"]))
    scored=[]
    for label,(noun,delivery,specific) in SPECS.items():
        anchor=next(((index,m) for index,text in enumerate(author) if (m:=noun.search(text)) and FUND.search(text)),None)
        if anchor is None:
            continue
        if not any(specific.search(s) for s in author):
            continue
        witnesses=[]
        same_title=False
        for position, identifier, paragraph, p, text, titles in rewards:
            match=delivery.search(text)
            if not match:
                continue
            witnesses.append((position,identifier,paragraph,p,match.group(),None,titles))
            same_title |= bool(len(keywords & distinctive(text))>=2)
        if not witnesses:
            continue
        exact_heading=noun.search(author[0]) and specific.search(author[0])
        multiple=len({w[1] for w in witnesses})>=2
        if not (same_title or multiple or (exact_heading and anchor[0] == 0)):
            continue
        scored.append((label,anchor,witnesses))
    return scored[0] if len(scored)==1 else None
