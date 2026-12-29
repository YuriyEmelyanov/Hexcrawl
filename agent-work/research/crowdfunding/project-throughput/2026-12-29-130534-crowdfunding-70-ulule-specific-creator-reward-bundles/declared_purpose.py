"""Find a precisely named use after a primary funding or fulfillment phrase."""
import re
from financed_objects import word

DIRECT = re.compile(
    r"(?:(?:cette|la|notre) collecte (?:sert|servira|permettra) a |"
    r"(?:l.argent|les fonds|les sommes) (?:collectes? |recoltes? )?(?:ser(?:a|ont)|servir(?:a|ont)) (?:a |pour |consacr\w* a |utilis\w* pour )|"
    r"(?:nous|je) (?:souhaitons|souhaite|voulons|veux|voudrais|souhaiterais) (?:financer |realiser |produire |ouvrir |creer )|"
    r"vos (?:dons|contributions|precommandes) (?:serviront a|permettront de|financent) |"
    r"(?:le financement|cette campagne) (?:servira a|permettra de|a pour but de|finance|vise a) |"
    r"(?:j.ai|nous avons) besoin de (?:fonds |votre aide |vous )?pour |"
    r"(?:our|this|the) (?:fundraising|campaign|funding) (?:will |aims to )(?:fund |enable |pay for |support |cover ))"
)

# A narrow subject must be the immediate grammatical target of the author’s ask.
PREFIX = r"(?:[a-z0-9'’]+[\s-]+){0,7}"
SUBJECT = {
    "purpose_print_primary": (
        r"impression (?:de |du |des |d.)?(?:notre |mon |un |une |[0-9]+ )?(?:livre\w*|roman\w*|"
        r"livret\w*|recueils?|ouvrages?|magazine\w*|bd|tome\w*|carnets?)|"
        r"publier (?:notre|mon|un|le) (?:premier |prochain )?(?:livre|roman|recueil|magazine|ouvrage)|"
        r"[0-9]+ exemplaires? (?:de|du|des) (?:livre|roman|bande dessinee)|tirage papier",
        r"exemplaires?|livre[s]?|tomes?|roman[s]?|magazines?|isbn|pages|imprimeur|tirage|"
        r"broch\w*|reliure|dedicac\w*|edition|ouvrage|print run|printing"),
    "purpose_recorded_music": (
        r"enregistrer (?:en studio |notre |mon |un |le )?(?:premier |prochain |dernier )?(?:album|ep|cd|single)|"
        r"enregistrement des morceaux|enregistrement de nos compositions|"
        r"pressage (?:de nos |des |du )?(?:vinyles?|disques?|cd)|mise en ligne des chansons",
        r"cd|disque[s]?|vinyles?|studio|chanson[s]?|concert|mixage|mastering|musiciens?|"
        r"son|morceaux|musique|telechargement|recording"),
    "purpose_specific_film": (
        r"(?:tournage|montage|realisation) (?:de |du |d.)?(?:mon |notre |le |ce |un |une )?"
        r"(?:premier |nouveau )?(?:film|documentaire|court.metrage|long.metrage|web.serie)|"
        r"equipement pour le tournage|production de cette serie documentaire|"
        r"(?:making|shooting|post.production of) (?:our |a |the )?(?:film|documentary|series)",
        r"film[s]?|tournage|scene|cinema|montage|projection|video|documentaire|"
        r"generique|acteurs?|comediens?|diffusion"),
    "purpose_venue_or_food": (
        r"(?:ouvrir|ouvrir notre|ouverture de|lancement de|lancer) (?:notre |mon |un |une |la |le |d.)?"
        r"(?:restaurant|food.truck|patisserie|boulangerie|epicerie|restaurant solidaire|salon de the|"
        r"cafe associatif|atelier de cuisine|coffee shop)|"
        r"achat (?:d.un |du |d.une )?(?:four professionnel|camion.cuisine|vitrine refrigeree)|"
        r"mettre aux normes la cuisine",
        r"cuisine|patisserie|menu|local|restaurant|cafes?|loueur|reglementation|travaux|"
        r"four[s]?|vente|commerce|ingredients?|repas|bar"),
    "purpose_public_event_or_trip": (
        r"(?:organisation|organiser) (?:de |du |des |d.)?(?:un |une |notre |nos )?"
        r"(?:festival|competition sportive|tournoi de football|concert|spectacle vivant|"
        r"exposition (?:de |d.)?(?:photograph\w*|art)|journee culturelle|tournee|classe de mer|sortie scolaire)|"
        r"inscription (?:au |aux |a la )?(?:championnats?|competition sportive|marathon|tournoi sportif)|"
        r"voyage scolaire|billets? de train pour les eleves|deplacement (?:vers les |aux )?championnats?",
        r"billet[s]?|transport|voyage|hebergement|hotel|famil\w*|tournoi|"
        r"el[eè]ves?|etudiant\w*|concert|scene|spectacle|exposition|galerie|"
        r"intervenant[s]?|public|horaire"),
    "purpose_physical_construction": (
        r"(?:installer|construire|creer|renover) (?:des |un |une |nos |le |la )?"
        r"(?:jardin partage|systeme d.irrigation|revetement de sol|toiture|potager pedagogique|"
        r"ecole primaire|batiment agricole|lieu d.accueil|centrale solaire|usine textile|"
        r"hangar agricole|puits|abri pour les animaux|fosse septique)|"
        r"renovation (?:du toit|de la toiture)|restaurer le moulin",
        r"toit|batiment|chantier|terrain|travaux|jardin|sol|equipement|pompe|"
        r"renovation|amenagement|electricite|plomberie"),
    "purpose_craft_and_consumer_goods": (
        r"(?:produire|creation de|fabriquer|financer la fabrication|lancer la production) (?:de |des |une |un |nos |notre )?"
        r"(?:savons?|bougies?|vetements?|chaussettes?|coussins?|chaussures?|vestes?|"
        r"sacs a dos|biscuits?|chocolats?|confitures?|liqueurs?|bouteilles?|boissons fermentees?|bijoux|"
        r"lampe de bureau|echappes? en laine|produits de beaute)|"
        r"fabrication de (?:nos |mes )?(?:bougies|savons|chocolats|bijoux)|"
        r"premiere production industrielle de",
        r"coton|roles? de couture|moules?|atelier de fabrication|mati[eè]res?|"
        r"cir(e|es)|artisanat|boutique|mat[eé]riaux|recipient|packaging|"
        r"produit[s]?|transport|livr\w*|expedit\w*|paquets?|coffrets?|collection"),
    "purpose_aid_and_education": (
        r"(?:organiser|financer) (?:de |les |le |la )?(?:cours de remise a niveau|cours de francais|ateliers scolaires|"
        r"consultations medicales|repas pour les sans.abri|distributions? alimentaires?|"
        r"soins veterinaires|sterilisation de chats|fournitures scolaires)|"
        r"acheter (?:des |les )?(?:croquettes|cartables|cahiers scolaires|literies pour enfants|"
        r"fauteuil roulant|materiel medical|denrees alimentaires)|proteger des animaux abandonnes",
        r"veterin\w*|benevol\w*|enfants|familles|beneficiaires?|"
        r"livraison|ecole|salles? de classe|st[eé]rilis\w*|refuges?|animal\w*|enclos")
}

COMPILED = {rule:(re.compile(PREFIX+r"(?:"+a+r")\b"),word(b)) for rule,(a,b) in SUBJECT.items()}

def declared_purpose(loc,body):
    hits=[]
    for first,text in enumerate(body):
        if loc[first][0] not in {"description","description_funding","subtitle"}:
            continue
        direct=DIRECT.search(text)
        if not direct:
            continue
        for rule,(predicate,confirmation) in COMPILED.items():
            if not predicate.match(text,direct.end()):
                continue
            second=next((i for i,t in enumerate(body) if i!=first and t!=text and confirmation.search(t) and
                (i<2 or loc[i][0]=="description_funding" or loc[i][0].startswith("reward") or
                    DIRECT.search(t))),None)
            if second is not None:
                hits.append((rule,first,second))
    families={h[0] for h in hits}
    return hits[0] if len(families)==1 else None
