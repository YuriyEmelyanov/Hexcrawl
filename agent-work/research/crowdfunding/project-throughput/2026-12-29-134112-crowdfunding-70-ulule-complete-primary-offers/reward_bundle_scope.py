"""Link an explicitly described publication, recording or item to a primary offer."""
from financed_objects import word
from exact_formats import PRIMARY_RPG, DIVERGENT
from author_scope import MIXED_OUTPUT
from budget_scope import PRIOR_EDITION, MIXED_BROAD

DEFINITIONS = {
    "named_fiction_preorder": (
        r"une romance|romance fantasy|romance contemporaine|romance psychologique|"
        r"romance (?:boy.s love|historique|mxm|feel good)|dark romance|saga romantique|roman de fantasy|"
        r"roman (?:illustr[eé]|auto[eé]dit[eé]|in[eé]dit)|deux histoires de noel|"
        r"une comedie romantique|recueil (?:poetique|de poemes)",
        r"le roman|le livre (?:reli[eé]|sign[eé]|papier|broch[eé]|d[eé]dicac[eé])|"
        r"reli[eé] (?:et jaspage|d[eé]dicac[eé]|collector)|version papier de l.histoire|"
        r"tome de la saga|format broch[eé]|volume [0-9]+ sign[eé]|broch[eé] d[eé]dicac[eé]"),
    "named_childrens_print_edition": (
        r"album pour les [0-9]|album jeunesse|imagier bilingue|album pour enfant|"
        r"livre pour (?:les enfants|toute la famille|les familles)|conte pour enfants|"
        r"livre jeunesse|livre educatif illustre",
        r"le livre et son marque.page|(?:l.album|le livre) (?:illustre|papier|broch[eé]|relie|sign[eé])|"
        r"un exemplaire de l.album|un album dedicace|[0-9]+ imagier bilingue|"
        r"un exemplaire du livre|les frais d.expedition.{0,30}du livre"),
    "film_production_credit_or_screening": (
        r"nikon film festival|court.metrage|je fais un film|nous tournons (?:un|le) film|"
        r"series? cinematographiques?|notre film de fiction",
        r"(?:nom|prenom) (?:au|dans le) generique|acces (?:aux|a nos) [0-9]+ episodes|"
        r"acces anticip[eé] au film|une invitation a l.avant.premiere"),
    "illustrated_artist_book_published": (
        r"carnets d.exploration|un bestiaire fictionnel poetique|livre d.art|"
        r"carnet de voyage illustr[eé]|artbook|dessins et aquarelles",
        r"[0-9]+ artbook dedicace|livre (?:papier|physique) dedicace|version pdf du livre|"
        r"reproduction d.une de mes aquarelles|edition d.art|artbook imprime"),
    "commercial_venue_opening": (
        r"naissance du .{3,30}bar rural|ouverture d.un (?:bar|restaurant|caf[eé]|salon de the)|"
        r"financement de l.enseigne|ouvrir mon (?:restaurant|caf[eé]|food.truck)",
        r"un verre .{0,26}logo du bar|venir.{0,35}directement au bar|"
        r"un menu (?:pour|complet)|tables? pour deux|un petit dejeuner|bon de consommation"),
    "published_comic_bound_or_digital": (
        r"bandes? dessin[eé]es?|album bd|manga(?:s)?|romans? graphiques?|graphic novel|fumetti|historieta|webtoon",
        r"album[s]? bd|bd d[eé]dicac[eé]e|manga|bande dessin[eé]e|roman graphique|graphic novel|fumetti|"
        r"tome [0-9]+.{0,28}(?:broch|reli[eé]|a[45]|pages|imprime)|"
        r"digital (?:edition|copy) of (?:the|our) comic"),
    "published_novel_or_book": (
        r"roman policier|roman(?:s)? fantasy|roman fantastique|roman d.aventure|roman de science.fiction|"
        r"roman jeunesse|livre illustre|album illustre|livre de recettes|roman contemporain|roman historique|"
        r"roman autobiographique|recueil de poesie|recueil de nouvelles|childrens book|poetry collection",
        r"le roman (?:broche|relie|papier|en pdf|historique|imprime|dedicace)|ce roman dedicace|"
        r"l.album illustre|le livre illustre|recueil.{0,30}(?:reli[eé]|broch[eé]|dedicac|imprime)|"
        r"(?:paperback|hardcover) (?:book|novel)|a signed copy of (?:the|our) (?:book|novel)|livre de recettes"),
    "distributed_feature_or_short_film": (
        r"court[s -]+metrage[s]?|long[s -]+metrage[s]?|short film|feature film|cortometraje|"
        r"film documentaire|documentaire sur|pelicula documental|web.s[eé]rie|pel[l]?icula independiente",
        r"le film (?:sur dvd|en streaming|en dvd|en blu-ray|en telechargement|en avant-premiere)|"
        r"une projection (?:du film|priv[eé]e)|l.avant.premiere (?:a paris|du film|du documentaire)|"
        r"dvd (?:du|de notre) (?:film|documentaire)|le court.met[r]age en|"
        r"(?:screening|digital download) of (?:the|our) film|le film en version numerique"),
    "distributed_original_music_recording": (
        r"premier album|nouvel album|second album|deuxieme album|dernier album|notre premier ep|"
        r"mon premier ep|premier single|enregistrement de (?:notre|mon) album|"
        r"e.p. [a-z]+|pressage du vinyle|debut album|new album|nuevo disco|primo album",
        r"(?:notre|mon|un|l.) album (?:au format|physique|en mp3|en wav|sur cd|dedicace|numerique|digital|vinyle)|"
        r"le cd dedicace|le cd de l.album|le cd physique|un exemplaire du cd|"
        r"vinyle.{0,25}(?:33 tours|45 tours|dedicace|du nouvel album)|"
        r"(?:physical|digital|signed) copy of (?:the|our|my) album"),
    "venue_event_admission": (
        r"piece de theatre|representation theatrale|spectacle vivant|festival de theatre|"
        r"festival de musique|festival de danse|festival du film|com[eé]die musicale|one man show|"
        r"theatre de rue|de (?:notre|mon) concert",
        r"(?:une|deux|[0-9]+) places? (?:pour|au) (?:le |la |notre )?(?:spectacle|representation|"
        r"concert|festival)|billet d.entree au festival|billet pour la representation|"
        r"une invitation (?:au concert|a la representation|au spectacle)|festival pass"),
    "named_fashion_or_fabric_preorder": (
        r"collection de (?:bijoux|vetements|chaussettes|lingerie)|couture artisanale|"
        r"une marque de (?:bijoux|vetements|lingerie)|creer ma marque de vetements|"
        r"(?:fabrication|confection) (?:de|des|du|d.une) (?:chaussettes|vetements|lingerie|sacs|manteaux|veste)",
        r"une paire de (?:chaussettes|boucles? d.oreille)|une culotte (?:menstruelle|en coton)|"
        r"une veste en (?:coton|denim|toile)|un sac (?:en cuir|en toile)|collier en argent|"
        r"un (?:t.shirt|sweat) (?:en coton|brode|unisexe)|boucles d.oreilles en"),
    "shipped_edible_or_care_product": (
        r"huile d.olive|sauces? piquantes?|savons? (?:artisanaux|surgras|saponifie)|"
        r"production (?:de miel|de confitures|de chocolat|de cafe)|fabrication (?:du chocolat|de chocolats|des savons)|"
        r"ouvrir (?:ma|notre|une) savonnerie|brasserie artisanale|produire notre biere",
        r"(?:une|deux|[0-9]+) bouteille[s]? (?:d.huile|de biere|de sauce piquante)|"
        r"(?:un|deux|[0-9]+) pot[s]? (?:de confiture|de miel)|"
        r"(?:un|deux|[0-9]+) savon[s]? (?:de [0-9]+ ?g|saponifi[eé]s? a froid|surgras|artisanal)|"
        r"(?:une|deux|[0-9]+) tablette[s]? de chocolat|coffret de (?:confitures|savons|chocolats)"),
}
RULES = {label:(word(subject),word(reward)) for label,(subject,reward) in DEFINITIONS.items()}
ORIGINAL = {"title", "subtitle", "description", "description_funding"}
OFFER = {"reward_title", "reward_description"}
CONTEXT = word(r"notre projet|ce projet|la collecte|cette campagne|notre campagne|"
               r"nous finan[çc]\w*|permet\w*|je souhait\w*|je veu[xs]|objectif principal|"
               r"nous souhait\w*|nous creons|nous lan[çc]\w*|nous publions|"
               r"nous vous proposons|pour le projet|produire|realiser|financer|publier|imprimer|"
               r"we.re (?:making|raising|launching)|we are (?:producing|raising)|"
               r"we want to (?:publish|release)|lancement|il s.agit|est un|est une")
OPTIONAL = word(r"optionnel|supplement de|stretch goal|goodies|add.on|nos anciens|"
                r"album precedent|livre precedent|projet precedent|campagne precedente")

def match_reward_bundle(loc, body):
    full = " ".join(body)
    if any(v.search(full) for v in (PRIMARY_RPG, DIVERGENT, MIXED_OUTPUT, PRIOR_EDITION, MIXED_BROAD)):
        return None
    pairs = []
    for label, (subject, reward) in RULES.items():
        firsts = [i for i,(field,*_) in enumerate(loc)
                  if field in ORIGINAL and not OPTIONAL.search(body[i])
                  and (field in {"title","subtitle","description_funding"} or CONTEXT.search(body[i]))
                  and subject.search(body[i])]
        seconds = [i for i,(field,*_) in enumerate(loc)
                   if field in OFFER and not OPTIONAL.search(body[i]) and reward.search(body[i])]
        for first in firsts:
            candid = next((i for i in seconds if body[i] != body[first]), None)
            if candid is not None:
                pairs.append((label, first, candid))
                break
    return pairs[0] if len(pairs) == 1 else None
