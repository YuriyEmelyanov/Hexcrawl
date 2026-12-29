"""Propose explicit products corroborated by the primary reward set, across categories."""
from financed_objects import word
from stated_purpose_scope import ROLE_RISK, EXTRAS

FAMILIES = {
    "digital_computer_game": (
        r"jeu (?:video|mobile|sur ordinateur)|jeu pour (?:pc|android|ios)|"
        r"video game|computer game|mobile game|videogioco",
        r"clef[s]? steam|cle[s]? steam|jeu sur steam|jeu sur android|"
        r"jeu sur ios|code (?:steam|play store)|appli(?:cation)? (?:android|ios)|"
        r"pc and mac|steam key|jeu (?:sur pc|sur mac)|in.app|version numerique du jeu"),
    "physical_escape_game_or_recreation_venue": (
        r"ouvrir.{0,35}escape game|escape room|salle[s]? d.evasion|"
        r"parc (?:de jeux|de loisirs)|parc canin|centre multi.loisirs|"
        r"realite virtuelle (?:dans|en) (?:une|notre) salle|salle de jeux",
        r"venir jouer|une entree|une session|reduction sur votre session|"
        r"seance de decouverte|session[s]? d.escape game|jouer en equipe|"
        r"entrees? pour|invitation (?:a l.inauguration|dans la salle)|"
        r"reservation de (?:salle|session)|une partie (?:pour|de [0-9]+ personnes)"),
    "in_person_guided_travel_services": (
        r"excursion guidee|excursions? en bateau|visites? guidees?|tourisme (?:alternatif|solidaire)|"
        r"agence de voyage|chambre[s]? d.hote|nuit[s]? en gite|journee de decouverte|"
        r"sorties? de groupe|sejour a la ferme|balades? (?:en bateau|a velo|dans les arbres)|trekking guide",
        r"une nuit|un sejour|reservation|une place pour|"
        r"visite guidee|par personne|promenade|visite de la ferme|"
        r"venir passer|hebergement|chambre double|frais de transport|gite|"
        r"deux personnes|une balade"),
    "produced_collectible_art_prints": (
        r"affiches? (?:murale|illustr[eé]es?|collector)|gravures? originales?|decoration murale|"
        r"(?:series?|collection[s]?) (?:d.estampes|d.affiches|de cartes postales|d.illustrations|de dessin[s]?)|"
        r"dessins? (?:originaux|sur papier)|tirage[s]? d.art|prints? exclusif[s]?",
        r"illustration[s]? num[eé]rotee[s]?|papier [0-9]+ g|papier d.art|"
        r"sign[eé]es? (?:et|par)|format a[23456]|imprime sur|"
        r"affiche[s]? imprimee[s]?|exemplaires signe[s]?|format [0-9]+.?x.?[0-9]+|"
        r"emballage (?:soign[eé]|a plat)|certificat d.authenticite"),
    "recorded_or_performed_live_music": (
        r"concerts? en (?:live|salle)|notre groupe de musique|"
        r"compagnie musicale|orchestre symphonique|production (?:du|de notre) disque|"
        r"un nouvel opus de|musical live|tourn[eé]e musicale|"
        r"piano recital|un spectacle musical",
        r"vinyle|album[s]? cd|concert|entree au spectacle|entree au concert|"
        r"billet de concert|un enregistrement|cd de musique|"
        r"musiciens|cachet d.artiste|date du concert|travail en studio|billetterie"),
    "workshop_education_or_technical_guide": (
        r"guide (?:pedagogique|technique|professionnel)|cahier d.activites|"
        r"cahier d.exercices|manuel (?:pedagogique|d.apprentissage)|"
        r"cours (?:a domicile|en ligne|de cuisine|de dessin|de peinture|de couture|de langue)|"
        r"atelier[s]? (?:d.ecriture|de formation|de peinture|scolaires?|de yoga|de dessin)|"
        r"formation (?:professionnelle|qualifiante)|programme video pour apprendre",
        r"un atelier|l.inscription|une seance|acces a la formation|"
        r"pack formation|livret d.activites|version papier du guide|"
        r"cahier imprime|modele[s]? (?:de couture|a remplir)|"
        r"fiches? d.exercices|cours en visio|e.learning|une lecon|des exercices pratiques"),
    "brand_physical_accessory": (
        r"sac (?:isotherme|a dos|en cuir)|cadeaux personnalis[eé]s|"
        r"bougie[s]? artisanale[s]?|bougie[s]? parfum[eé]e[s]?|"
        r"bracelets? en (?:acier|argent|cuir)|"
        r"colliers? en (?:argent|acier|metal)|enamel pin[s]?|"
        r"jeux? de construction en bois|mobilier [eé]co\w*|"
        r"lampes? (?:de bureau|en bois|en ceramique)|poup[eé]es? en tissu|"
        r"peluche[s]? (?:fabriqu[eé]e|fait[eé]e|artisanale)|figurine en (?:tissu|bois|ceramique)",
        r"hauteur de [0-9]+ cm|a partir de [0-9]+ euros|"
        r"personnalis\w*|une peluche|boutique|livraison|"
        r"tissu|coton|cire|made in france|teinte|frais de port|"
        r"emballage (?:cadeau|en carton)|gravure|bois (?:massif|certifi[eé])"),
    "app_or_online_marketplace": (
        r"l.application (?:mobile|gratuite|web)|une application (?:mobile|de rencontre|web)|"
        r"site de (?:rencontre|reservation|vente en ligne|annonces|livraison)|"
        r"place de march[eé]|gestionnaire de taches|software platform",
        r"beta.test|tester l.appli|t[eé]l[eé]chargement|disponible sur (?:ios|android)|"
        r"app store|google play|une version premium|acc[eé]s (?:anticip[eé]|a l.appli)|"
        r"abonnement (?:a l.appli|premium)|fonctionnalites (?:de l.appli|supplementaires)|"
        r"version beta|version gratuite|prochaine version"),
    "standard_playing_or_prompt_card_deck": (
        r"jeu de (?:52|54) cartes|cartes de (?:poker|belote|tarot)|"
        r"oracle[s]? de developpement|oracle[s]? de guidance|tarot de marseille|"
        r"cartes (?:a colorier|de recettes|de yoga|d.exercices|d.affirmations|de bien.etre)|"
        r"jeu de cartes de discussion|cartes de (?:meditation|pleine conscience)",
        r"jeu de (?:52|54) cartes|etui|format poker|format belote|"
        r"impression des cartes|notices? de tirage|cartes en (?:papier|carton)|"
        r"tirage des cartes|livret explicatif|boite cartonnee|"
        r"un tarot|un oracle|tirer une carte|illustrations? originales?"),
    "competitive_dexterity_or_word_game": (
        r"jeu (?:de dexterit[eé]|d.adresse|de memoire|de questions|de vocabulaire)|"
        r"jeu (?:de palets|de billes|de quilles|de vitesse)|"
        r"jeu de cartes a lancer|quiz (?:de culture|d.histoire)|chifoumi|"
        r"jeu d.ambiance.{0,30}(?:quiz|rep[ao]rtie|ap[eé]ro)",
        r"le premier (?:qui|a) |marquer [0-9]+ points|"
        r"le plus de points|r[eé]pondre aux questions|reponse correcte|"
        r"lancer ses (?:cartes|billes)|compter les points|"
        r"remporte la partie|regles du jeu|paquet de cartes|competition en equipes"),
}
RULES={label:(word(subject),word(proof)) for label,(subject,proof) in FAMILIES.items()}
NON_PRIMARY=word(r"l.occasion de parler|business partner|notre precedent|notre ancienne|"
                 r"un exemple|il s.inspire|nous sommes fans|"
                 r"nos inspirations|une hypothese|test d.interet|differents produits au choix")
PURPOSE=word(r"financ\w*|soutenir|projet|souhait\w*|realis\w*|cette campagne|la collecte|"
             r"le but|le principe|ouvr\w*|livrer|cr[eé]\w*|publier|distribution")
MIX=word(r"jeu[x]? de r[oô]le|gamebook|livre jeu|jeu de figurines|"
         r"deux produits differents|un jeu et un livre|"
         r"un (?:autre|second) jeu|concurrent|plusieurs jeux differents")

def detect_offers(loc,body):
    full=" ".join(body)
    if ROLE_RISK.search(full) or EXTRAS.search(full) or MIX.search(full):
        return None
    results=[]
    for label,(subject,proof) in RULES.items():
        firsts=[i for i,t in enumerate(body) if subject.search(t) and not NON_PRIMARY.search(t)
                and (loc[i][0] in ('title','subtitle','description_funding') or
                     (loc[i][0]=='description' and (loc[i][2]<=5 or PURPOSE.search(t))))]
        seconds=[i for i,t in enumerate(body) if proof.search(t)
                 and (loc[i][0] in ('reward_title','reward_description','description_funding') or
                      (loc[i][0]=='description' and PURPOSE.search(t)))]
        for first in firsts:
            second=next((i for i in seconds if first!=i and body[first]!=body[i]),None)
            if second is not None:
                results.append((label,first,second))
                break
    return results[0] if len(results)==1 else None
