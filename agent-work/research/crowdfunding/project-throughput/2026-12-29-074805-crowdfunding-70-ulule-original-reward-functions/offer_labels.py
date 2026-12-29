"""Recognize original named presale products corroborated by offer labels."""
import re
from bound_deliverable import REGIONAL_OR_PLAYABLE, ALIAS

def words(value):
    return re.compile(r"\b(?:" + value + r")\b")

FORMATS = {
    "printed_food_recipe_book": (
        r"livre[s]? de recettes|livre[s]? de cuisine|carnets? de recettes|cookbook|livro de receitas|libro de recetas|kookboek|ricettario",
        r"recette[s]?|livre[s]?|exemplaires?|ebook|broche|livraison|dedicace|numerique|carnet[s]?|edition"
    ),
    "fixed_fiction_literature": (
        r"one[ -]shot de cosy.fantasy|roman(?:s)? (?:fantastique|historique|policier|thriller|jeunesse|fantasy|d.antici\w*|initiatique|d.aventures|d.amour|de fiction|de fantasy)|roman (?:urban|dark) fantasy|anthologie de nouvelles|duologie de fantasy|trilogie de romance|saga de romance|romance(?:s)? (?:historique|fantasy|paranormale|contemporain\w*|psychologique|de noel)|dark romance|dark romantasy|livre(?:s)? (?:pour enfants|de poesie|de science.fiction|de nouvelles)|conte de noel|light novel|novela historica|novela romantica|comic book|graphic novel|romantasy",
        r"broch[eé]\w*|reli[eé]\w*|dedicac\w*|jaspage|livres?|exemplaires?|tome[s]?|couverture[s]?|chapitres?|volumes?|epub|papier|e.book|pdf|coffret|edition|integrale"
    ),
    "illustrated_work": (
        r"bande[s]? dessinee[s]?|roman graphique|album jeunesse|livre[s]? illustre[s]? pour enfants|livre[s]? d.illustrations|recueil d.illustrations|livre[s]? de photographies|photobook|artbook|calendrier mural|calendrier d.art|impression de [a-z]+.{0,30}bd\b",
        r"livres?|album[s]?|lithographies?|imprimer|ex.libris|tirages?|illustrations?|cartes postales|calendrier[s]?|encadr[eé]\w*|hardcover|edition|coffret"
    ),
    "physical_consumer_clothing": (
        r"t[ -]shirts? en coton|culottes? menstruell?es?|vetements? de sport|vetements? de grossesse|vetements? pour bebe[s]?|soutien.gorge de sport|sous.vetements? de sport|foulard en soie|carres? de soie|chaussures? de randonnee|chaussures? de course|chaussettes? (?:en laine|de sport)|robes? de mariee|sacs? a langer",
        r"t[ -]shirts?|tee[ -]shirts?|pull[s]?|baby\w*|pantalons?|vestes?|sweats?|culottes?|robes?|chaussettes?|baskets?|tissus?|cotons?|foulard[s]?|chi?ffon|lingerie|pour bebe"
    ),
    "soap_cosmetics_and_personal_care": (
        r"soins? de (?:la peau|cheveux)|produits? de soins? capillaire[s]?|parfums? d.interieur|parfums? solides?|protections? menstruelles?|savons? surgras|cremes? (?:hydratantes?|pour le visage)|produits? de maquillage|skincare|eau de parfum|baumes? hydratants?|baumes? pour les levres|gel douche",
        r"coffret[s]?|cremes?|shampoing[s]?|savon[s]?|parfum[s]?|eau de toilette|gel|baume|huile[s]?|maquillage|soins? pour|lot de|kit"
    ),
    "named_beverage_or_food": (
        r"pot[s]? de miel|cafe[s]? de specialite|tablettes? de chocolat|mousse au chocolat|biere artisanale|biere biologique|boisson sans alcool|bouteilles? de biere|bouteilles? de vin|sachets? de cafe|caisse[s]? de vin|cartons? de vin|terroir viticole|jus de fruits|huile d.olive|kouign.amann",
        r"pots?|bouteilles?|huile|chocolat|cafe|bieres?|jus|degustation|caisse[s]?|carton[s]?|vin|sachet[s]?|colis|nom sur l.etiquette"
    ),
    "physical_dining_venue": (
        r"salon de the|coffee shop|bar a pizza[s]?|bistrot|bistro|bar a vins?|restaurant[s]? [a-z]+|cantine solidaire|boulangerie artisanale|patisserie artisanale|restaurant vegan|food[ -]?truck",
        r"repas|pizza[s]?|viennoiserie[s]?|menus?|degustation|plats?|table[s]? de|table[s]? pour|invitation a l.ouverture|sandwichs?|formule[s]? midi|reservation|brunch"
    ),
    "in_person_activity": (
        r"cours de (?:yoga|danse|theatre|poterie|ceramique)|atelier d.embroidery|atelier[s]? de (?:couture|ceramique|poterie|aquarelle)|salle d.escalade|festival de jazz|festival de musique|festival de danse|championnat de judo|concert (?:de jazz|de rock|de metal)|soiree[s]? de concert",
        r"abonnement[s]?|places? (?:assise[s]?|de spectacle|de concert)|billet[s]?|invitation[s]?|ateliers?|seance[s]?|cours de|spectacle[s]?|places pour|visite|nombre de places"
    ),
    "real_wildlife_or_farming": (
        r"elevage de (?:poules|brebis|vaches|chevres)|micro.ferme|verger (?:bio|agroecologique|participatif)|ferme perma\w*|ferme[s]? maraicheres?|maraichage biologique|poulailler[s]? mobile[s]?|rucher (?:bio|pedagogique|collectif)|abeilles sauvages|brebis laitiere[s]?",
        r"fromages?|miel|pots?|legumes?|graines?|fruits?|arbre[s]?|semences?|poulailler|paniers?|plantes?|cagettes?|visite|nourrir|parrainage"
    ),
}
FORMATS = {name:(words(a),words(b)) for name,(a,b) in FORMATS.items()}

def evidence(headline, paragraphs, funding, rewards, normalize):
    offers=[normalize(label) for label in rewards]
    if not offers:
        return None
    head=normalize(headline)
    text=" ".join([head,*map(normalize,paragraphs),*map(normalize,funding),*offers])
    if REGIONAL_OR_PLAYABLE.search(text) or ALIAS.search(text):
        return None
    hits=[]
    for category,(named,reward) in FORMATS.items():
        anchor=named.search(head)
        if not anchor:
            continue
        second=next(((i,m.group()) for i,label in enumerate(offers,1) if (m:=reward.search(label))),None)
        if second:
            i,proof=second
            hits.append((category,0,-1,anchor.group(),proof,i))
    return hits[0] if len(hits)==1 else None
