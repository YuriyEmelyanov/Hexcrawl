"""Find the same substantive product in a creator's statement and a funded use or reward."""
import re
from financed_objects import VETO, word

ACTION = word(r"financ\w*|collecte|budget|somme|participez|achetez|contribu\w*|cagnotte|fonds|frais|depens\w*|"
              r"precommand\w*|produi\w*|produire|production|tournage|realiser|realisation|sortie|sortir|"
              r"enregistr\w*|pressage|impression|publier|editer|edition|parution|ouvrir|ouverture|"
              r"renover|renovation|equip\w*|construi\w*|amenag\w*|organis\w*|acheter|achat|besoin|"
              r"aide[rz]|soutenir|soutien|notre projet|mon projet|ce projet")
ADJACENT = word(r"jeu[x]?|game|ludique|pions?|rpg|jeu de role|plateau de jeu|jeu de plateau|"
                r"a jouer|meneurs? de jeu|donjons?|cartes de jeu|livre dont|game master|joueur[s]?")
FORMATS = {
 "fixed_motion_picture": (
    r"court[s -]*metrage[s]?|long[s -]*metrage[s]?|film (?:documentaire|d.animation|de fin d.etudes|de fiction|independant)|(?:notre|mon|ce|du|un) (?:premier |prochain |nouveau )?film|notre documentaire|ce documentaire|documentary film|short film",
    r"gen[eé]rique (?:du film|de fin)|projection (?:du film|en avant.premiere)|tournage (?:du film|en studio)|"
    r"le film en avant.premiere|dvd (?:du film|dedicace)|film en dvd|voir le film|"
    r"post.production|materiel de tournage|frais de tournage|montage du film|le film en hd"),
 "recorded_music_release": (
    r"(?:notre|mon|nouvel|nouveau|premier|prochain) (?:\w+ )?(?:album|ep|cd|vinyle)|album (?:de musique|studio)|"
    r"enregistr\w* (?:\w+ ){0,3}(?:album|single|disque|cd|ep)|pressage.{0,30}(?:vinyle|disque|cd)|ep [0-9]+ titres|album [0-9]+ titres",
    r"album (?:dedicace|digital|numerique|physique|en telechargement|au format|sur cd)|"
    r"cd (?:dedicace|physique|de l.album)|pressage (?:de |des |du )?(?:cd|vinyle|disque)|"
    r"mixage et master\w*|enregistrement (?:de l.album|en studio)|mastering de l.album|les titres de l.album"),
 "printed_narrative_or_comic": (
    r"(?:notre|mon|ce|premier|prochain|nouveau) (?:\w+ )?(?:roman|manga|photobook|fanzine)|"
    r"bande[s]? dessinee[s]?|roman (?:[a-z]+ ){0,2}(?:policier|historique|fantastique|graphique|jeunesse)|"
    r"recueil (?:de poemes|de nouvelles|de poesie)|livre (?:de cuisine|photographique|jeunesse|illustre)|"
    r"album (?:pour enfants|jeunesse)|roman (?:au format|en version)|"
    r"ouvrage (?:broche|relie)|[a-z]+ en bande dessinee",
    r"exemplaire (?:dedicace|du roman|du manga|du livre|de la bd|du recueil|de l.ouvrage)|"
    r"tirage (?:du livre|du roman|de la bd)|livre (?:en papier|papier|broche|relie)|"
    r"roman (?:papier|broche|relie|dedicace)|impression (?:du livre|d.exemplaires|du roman|de la bd)|"
    r"frais d.impression|livre au format|format epub|frais de reliure"),
 "stage_performance": (
    r"piece de theatre|creation theatrale|spectacle (?:de danse|theatral|vivant|de cirque|musical|de marionnettes)|"
    r"(?:notre|mon|ce) (?:nouveau |premier )?spectacle|compagnie de danse (?:contemporaine|classique)",
    r"(?:place|invitation|billet)s? (?:pour|au|aux|a une|a la) (?:une |la |premiere |notre )?(?:representation|spectacle|premiere)|"
    r"location (?:de la salle|du theatre)|cachets? des (?:artistes|comedien\w*|danseur\w*)|"
    r"repetitions? (?:de la piece|du spectacle)|costumes du spectacle|billetterie du spectacle"),
 "real_world_trip_and_competition": (
    r"voyage scolaire|classe de mer|sortie scolaire|stage sportif|tournoi (?:de rugby|de football|international)|"
    r"championnats? (?:du monde|de france|d.europe)|course (?:au large|de voile|cycliste)|raid (?:humanitaire|4l trophy)|"
    r"(?:participation|participer) (?:au|aux|a la) (?:4l trophy|europ.raid)|marathon (?:de paris|des sables|de new york)",
    r"frais (?:de deplacement|de transport|d.inscription|d.hebergement|de sejour)|"
    r"billets? (?:d.avion|de train)|location (?:du bus|d.un bus|du car)|"
    r"inscription (?:au tournoi|au marathon|a la course)|trajets? en bus|organisation du voyage"),
 "real_world_premises": (
    r"micro.creche|(?:notre|mon|premier) (?:restaurant|food.truck|salon de the|cafe associatif|atelier de ceramique|"
    r"restaurant itinerant|patisserie|boulangerie|epicerie|restaurant vegan)|"
    r"(?:creation|ouverture) (?:de|d.|du) (?:notre |ma |mon |un |une |la |le )?(?:restaurant|salon de the|micro.creche|epicerie|patisserie|boulangerie|bar a jus)|"
    r"creche montessori|cabinet paramedical|microbrasserie artisanale|ferme maraichere",
    r"achat (?:du four|d.un four|du materiel|de materiel|du camion|d.un camion)|"
    r"travaux (?:du local|de renovation|d.amenagement)|loyer (?:du local|mensuel)|"
    r"equipement (?:de cuisine|du local|du restaurant)|mobilier (?:du local|de la creche)|"
    r"un (?:repas|menu|brunch) (?:au restaurant|chez nous|pour deux)|une degustation chez nous"),
 "physical_specialty_product": (
    r"(?:notre|nos|mon|ma) (?:chocolat[s]?|biscuits?|confitures?|tisanes?|cafes?|biere[s]? artisanale[s]?|savon[s]?|"
    r"chaussures?|vestes?|sacs?|vetements?)|(?:collection|gamme) de (?:vetements|vestes|chaussures|savons|"
    r"biscuits|chocolats|confitures|tisanes)|huile d.olive|jus de pommes",
    r"(?:boite|sachet|paquet|bouteille|caisse|carton|coffret|lot) (?:de|du|d.) ?(?:nos |notre |[0-9]+ )?"
    r"(?:chocolat[s]?|biscuits?|confitures?|tisanes?|cafes?|bieres?|savons?|huile|jus)|"
    r"(?:paire|taille) (?:de chaussures|de baskets|de gants|de chaussettes)|"
    r"fabrication (?:des chaussures|de vetements)|confection (?:des vestes|des sacs|des vetements)"),
}
RULES={label:(word(product),word(witness)) for label,(product,witness) in FORMATS.items()}
PURPOSE_ONLY = {
 "fixed_profile_or_cultural_film": (
   r"vous (?:pourrez |allez )?(?:voir|visionner|regarder) (?:le|notre) film|notre (?:premier |prochain )?court.metrage|ce (?:film|court.metrage) raconte|defray\w* (?:\w+ ){0,3}equipe du film|le film (?:est|sera) (?:tourne|projete|diffuse)",
   r"(?:tournage|realisateur|generique|projection|dvd|comedien\w*|act[er]\w*|montage|diffusion)"),
 "fixed_recording_project": (
   r"(?:l.album|le disque|le cd|l.ep) (?:est|sera) (?:enregistre|presse|mixe|finalise)|"
   r"(?:notre|mon) prochain album|enregistrement de (?:notre|mon) (?:premier |prochain |deuxieme |nouvel )?album|"
   r"arrangements (?:de l.album|musicaux|des morceaux)|creation de la pochette",
   r"(?:cd|vinyle|album|mixage|mastering|morceaux|musiciens|studio|chanson[s]?)"),
 "fixed_paper_publication": (
   r"(?:ce|mon|notre) (?:livre|roman|tome|manga) (?:raconte|comprend|contient|sera|paraitra|sortira|aborde|consacre)|"
   r"un (?:livre|roman) de [0-9]+ pages|le (?:livre|roman|recueil) (?:sortira|paraitra|sera imprime)|"
   r"l.impression des livres|pour financer l.impression|les couts d.impression|"
   r"recevrez (?:un|le) (?:livre|roman) (?:papier|broche|relie|dedicace)|le livre (?:raconte|reunit)",
   r"(?:impression|exemplaires?|isbn|editeur|editions?|broche|reliure|dedicac\w*|couverture|pages|imprimeur|tirage|relecture)"),
 "in_person_cultural_event": (
   r"le festival (?:se tiendra|aura lieu|se deroulera|propose|accueillera)|"
   r"le spectacle (?:se tiendra|aura lieu|se deroulera|sera joue|est presente)|"
   r"l.exposition (?:se tiendra|se deroulera|sera visible|aura lieu)|"
   r"l.entree (?:du festival|au festival|de l.exposition|au spectacle)|"
   r"(?:frais|couts) de (?:location de la salle|location du theatre|transport des artistes)",
   r"(?:billetterie|spectateurs|places?|billets?|scene|programmation|vernissage|representation|artistes|invitation[s]?)"),
 "real_world_tour_or_training": (
   r"financer (?:une partie de |tout ou partie de )?(?:notre|leur|ce) voyage|"
   r"frais d.inscription (?:au |aux |a la )?(?:tournoi|marathon|competition|championnats|4l trophy)|"
   r"pour nous rendre (?:a la |au |aux )?(?:coupe|championnats|tournoi)|"
   r"louer (?:un|le) (?:bus|car|minibus) pour|scolaires? (?:en |a |aux )?(?:voyage|sejour)",
   r"(?:eleves|etudiants|hebergement|transport|billets|deplacement|inscription|ecole|avion|sejour|competition)"),
 "real_world_named_equipment_cost": (
   r"(?:acheter|acquerir|l.achat d.|le budget pour|depenses d.) (?:une? |le |la |du |des )?(?:four professionnel|"
   r"chambre froide|materiel de cuisine|table de massage|minibus scolaire|serre agricole|materiel agricole|"
   r"caisse enregistreuse|machine a coudre|machine a cafe|moulin a farine|tracteur|materiel de sonorisation)",
   r"(?:budget|euros|fonds|devis|financement|collecte|equipement|montant|materiel|prix|installation)"),
}
EXTRA_RULES={label:(word(a),word(b)) for label,(a,b) in PURPOSE_ONLY.items()}

REWARD_PAIRS = {
 "film_projection_and_credit": (
    r"(?:nom|logo|mention|prenom) (?:au|dans le|dans les) generique(?: de fin| du film)?|"
    r"dvd du (?:court.metrage|film)|telechargement (?:du film|du court.metrage)|copie (?:du film|du court.metrage)",
    r"(?:projection|visionnage|avant.premiere) (?:du |de |d.|en )?(?:film|court.metrage|priv[eé]e)|"
    r"journee (?:sur le|de|au) tournage|participer (?:au|a un jour de) tournage|"
    r"le film (?:sur dvd|en dvd|en hd)|photos (?:du|de) tournage|dvd (?:du film|du court.metrage)"),
 "music_press_and_recording": (
    r"(?:album|ep|cd|vinyle) (?:dedicace|numerique|digital|physique|en telechargement|au format|sur cd)|"
    r"telechargement (?:de l.album|du disque|de l.ep)|exemplaire (?:de l.album|du disque)|"
    r"l.album en (?:mp3|wav|cd|vinyle)|pressage (?:du disque|du cd|du vinyle)",
    r"livret (?:du cd|de l.album)|pochette (?:de l.album|du disque)|"
    r"(?:album|cd|disque|vinyle|ep) (?:signe|dedicace|au format|en mp3|en wav|numerique|physique)|"
    r"(?:nom|remerciements) (?:sur|dans) (?:le livret|la pochette)|"
    r"(?:mixage|mastering|pressage)|enregistrement (?:de l.album|en studio)|"
    r"exemplaire (?:de l.album|du disque)"),
 "issued_book_or_comic": (
    r"(?:roman|manga|bande dessinee|tome|mook|recueil|roman graphique|comic) (?:dedicace|broche|relie|cartonne|en papier|imprime|en pdf)|"
    r"exemplaire (?:du manga|du roman|de la bande dessinee|du recueil|du tome|du mook)|"
    r"le (?:roman|manga|recueil|mook|tome) (?:au format|en format|en version)",
    r"format epub|frais d.impression|impression des exemplaires|livre (?:papier|broche|relie)|"
    r"couverture (?:rigide|souple)|(?:exemplaire|livre|roman|tome|manga|recueil|mook) (?:dedicace|broche|relie|cartonne)|"
    r"le (?:roman|manga|tome|recueil|mook) en (?:pdf|papier)|dedicace de l.auteur"),
 "physical_show_and_ticket": (
    r"(?:place|invitation|billet)s? (?:pour|au|aux|a une|a la) (?:une |la |premiere |notre )?(?:representation|spectacle|concert)|"
    r"(?:nom|logo) (?:sur|dans) (?:le programme|le programme du spectacle|l.affiche du spectacle)",
    r"representation (?:du spectacle|de la piece|au theatre)|premiere (?:du spectacle|de la piece)|"
    r"billet pour le spectacle|assister (?:au spectacle|a la piece|a la representation)|"
    r"costumes (?:du spectacle|de la piece)|cachets? des comediens|repetitions? (?:du spectacle|de la piece)"),
}
REWARD_RULES={label:(word(a),word(b)) for label,(a,b) in REWARD_PAIRS.items()}
PRIMARY_RPG = word(r"jeu[x]? de (?:role|societe|plateau|cartes|figurines)|role.playing|jeu video|video game|gamer|"
                   r"maitre[s]? du jeu|meneurs? de jeu|jdr|tt?rpg|tabletop|gamebook|livre.jeu|"
                   r"hexagones?|hexcrawl|pointcrawl|dungeons?|donjons? et dragons?|joueur[s]?|cartes a jouer")
DIVERGENT = word(r"pack mixte|ensemble de nos publications|saison de nos projets|nos differents projets|jeux? inclus|"
                 r"un jeu offert|jeux? et livres?|un dvd ou un livre|formats? (?:au choix|surprise)|nos autres projets")
def reward_corroboration(loc,body):
    text=" ".join(body)
    if PRIMARY_RPG.search(text) or DIVERGENT.search(text):
        return None
    marks=[]
    for label,(first_pattern,second_pattern) in REWARD_RULES.items():
        first=next((i for i,t in enumerate(body) if first_pattern.search(t) and
                    (loc[i][0].startswith("reward") or loc[i][0]=="description_funding")),None)
        if first is None:
            continue
        second=next((i for i,t in enumerate(body) if i!=first and t!=body[first] and second_pattern.search(t) and (
            loc[i][0].startswith("reward") or loc[i][0]=="description_funding" or
            loc[i][0]=="description" and ACTION.search(t))),None)
        if second is not None:
            marks.append((label,first,second))
    return marks[0] if len(marks)==1 else None


def match_formats(loc,body):
    text=" ".join(body)
    if VETO.search(text) or ADJACENT.search(text):
        return reward_corroboration(loc,body)
    matches=[]
    for label,(product,witness) in RULES.items():
        first=next((i for i,t in enumerate(body) if product.search(t) and (
            i<2 or loc[i][0]=="description_funding" or
            (loc[i][0]=="description" and (loc[i][2]<=4 or ACTION.search(t))))),None)
        if first is None:
            continue
        second=next((i for i,t in enumerate(body) if i!=first and t!=body[first] and witness.search(t) and
                     (loc[i][0]=="description_funding" or loc[i][0].startswith("reward_") or
                      (loc[i][0]=="description" and ACTION.search(t)))),None)
        if second is not None:
            matches.append((label,first,second))
    if len(matches)==1:
        return matches[0]
    paired=reward_corroboration(loc,body)
    if paired is not None or matches:
        return paired
    for label,(a,b) in EXTRA_RULES.items():
        first=next((i for i,t in enumerate(body) if a.search(t) and
                    (loc[i][0] in ("title","subtitle","description_funding") or
                     loc[i][0]=="description" and (loc[i][2]<=7 or ACTION.search(t)))),None)
        if first is None:
            continue
        second=next((i for i,t in enumerate(body) if i!=first and t!=body[first] and b.search(t) and
                     (loc[i][0]=="description_funding" or loc[i][0].startswith("reward") or ACTION.search(t))),None)
        if second is not None:
            matches.append((label,first,second))
    return matches[0] if len(matches)==1 else None
