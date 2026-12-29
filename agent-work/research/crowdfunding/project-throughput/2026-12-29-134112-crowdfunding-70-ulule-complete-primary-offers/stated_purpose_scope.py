"""Match a literal campaign purpose or game procedure to independent author evidence."""
import re

from author_scope import ACTION
from exact_formats import DIVERGENT
from financed_objects import word

ROLE_RISK = word(
    r"jeux? de roles?|jeux? de roles? grandeur nature|maitre[s]? du jeu|meneurs? de jeu|jdr|tt?rpg|"
    r"gamebook|livres? jeu[x]?|rollenspiel|juego de rol|role.playing|dungeons?|donjons? et dragons?|"
    r"hexcrawl|hexago\w*|pointcrawl|sandbox|bac a sable|aventure[s]? jouable[s]?|"
    r"module de jeu|scenario[s]? pour jouer|fiches? de personnages?|creation de personnages|"
    r"campaign setting|regional hex|carte de campagne|voyage (?:a travers les|entre) (?:hexagones|regions)"
)
OTHER_GAME = word(r"jeu[x]? (?:de societe|de plateau|de cartes|de role|de figurines)|tabletop|board games?|deck.building")
CONTEXT = word(
    r"le projet|notre projet|mon projet|ce projet|la collecte|cette campagne|notre campagne|"
    r"nous finan[çc]\w*|permet\w*|je souhait\w*|je veu[xs]|objectif principal|"
    r"nous souhait\w*|nous creons|nous lan[çc]\w*|nous publions|"
    r"pour le projet|produire|realiser|financer|publier|imprimer|"
    r"lancement|il s.agit|est un|est une|couvre[s]?|fabrication du|fabrication de"
)
EXTRAS = word(
    r"un jeu offert|jeux? inclus|en plus d.un jeu|aussi un (?:jeu|scenario|supplement)|"
    r"nous proposons (?:aussi|egalement) un jeu|packs? au choix parmi nos titres"
)

CASES = {
    "educational_card_quiz": (
        r"jeu (?:de quiz|de questions.reponses|du quiz)|jeu de cartes (?:educatif|pedagogique|pour apprendre)|"
        r"cartes educatives|jeu (?:de|des) sept familles|jeu des 7 familles|quizz pedagogique|"
        r"quiz sur|cartes de questions|cartes? de quizz?|jeu d.apprentissage",
        r"mauvaises reponses|bonnes reponses|expl[i]?cation[s]? des reponses|"
        r"lire la question|repondre a (?:la|une) question|familles? d.animaux|"
        r"lea?r[n]?ing cards|reunis\w* (?:les|une) familles?|le but est d.apprendre|"
        r"memoriser les|apprendre a l(?:ire|a|\x27)ecrire"),
    "competitive_scored_board_game": (
        r"jeu de (?:plateau|societe)|board games?|jeu de strategie|jeu de placement|jeu de cartes",
        r"(?:premier|joueur) (?:a [^.!?]{4,36}|qui [^.!?]{4,32}) (?:remporte|gagne) (?:la partie|le jeu)|"
        r"(?:le joueur|le premier) (?:avec|ayant) le plus (?:de|grand nombre de) (?:points|jetons|cartes)|"
        r"le joueur avec le score le plus eleve|gagne la partie si|fin de partie.{0,30}points? de victoire|"
        r"marquer le plus de points|accumuler le plus de points|"
        r"the player with the (?:most points|highest score) wins"),
    "dedicated_film_exhibition": (
        r"court[s -]+metrage[s]?|long[s -]+metrage[s]?|film documentaire|tourner (?:le|notre) film|"
        r"festival de cinema|selection au festival|feature film|cortometraje|"
        r"nikon film festival|temps de tournage",
        r"(?:acces|visionnage|projection|sortie|realisation) (?:du|au) (?:court.met[r]age|film|documentaire)|"
        r"nom.{0,22}(?:au|dans le) generique|equipe de tournage|frais de tournage|les comediens|"
        r"visionnement prive|dvd du film|scenes du film|cadrage|location.{0,24}camera|projection privee"),
    "making_recorded_music_or_podcast": (
        r"enregistrer (?:le|mon|un|notre|son) (?:premier |deuxieme |nouvel )?(?:album|ep|disque)|"
        r"notre (?:premier|deuxieme|nouvel) (?:album|ep)|creation d.un podcast|produire (?:mon|notre) podcast|"
        r"enregistrement des episodes|un podcast independant|saison [0-9]+ (?:du|de notre) podcast",
        r"mixage|mastering|sonorisation|studio d.enregistrement|abonnement (?:au |a notre )?podcast|"
        r"episodes? en avant.premiere|acc[eé]s anticip[eé] aux episodes|album num[eé]rique|"
        r"version vinyle|mentions? au generique"),
    "physical_construction_or_farm_equipment": (
        r"achat de (?:terrain|cheptel|ruches|materiel agricole|semences)|"
        r"construire (?:une serre|une grange|un local|un poulailler|un batiment|de nouveaux locaux)|"
        r"installation d.equipements? (?:solaires?|agricoles?)|restaurer (?:le toit|la chapelle|le batiment)|"
        r"repar(?:ation|er) (?:du toit|la toiture)|rempla[çc]\w* (?:du|de la) (?:pompe|toiture|chauffage)|"
        r"travaux de (?:renovation|mise aux normes|maconnerie|terrassement)",
        r"raccordement (?:a l.eau|electrique)|cout du terrain|peinture des murs|"
        r"materi[ae]u[x]? de construction|electricien|renovation du local|reprise de la toiture|"
        r"amenagement du local|grange|meubles de l.atelier|"
        r"achats? de plantes|semences pour|equipement (?:de la ferme|agricole)|"
        r"puits|potager|choix des plants|ferme|accessibilite|remplacement de la pompe"),
    "live_sport_or_cultural_event": (
        r"participer (?:au|aux|a un|a des) (?:championnats?|competition[s]? sportives?|marathons?|"
        r"tournoi[s]? de|festival de danse)|exposition (?:photographique|de dessins|de peinture)|"
        r"creation (?:du|d.un|de notre) spectacle|spectacle (?:de danse|musical|de cirque)|"
        r"organiser (?:un concert|une exposition|notre exposition)|tournoi (?:de foot|sportif)",
        r"frais (?:d.inscription|de hebergement|de transport|de logement)|"
        r"billet[s]? pour|places? pour (?:la|le|une)|une invitation (?:au|a la)|"
        r"la salle de spectacle|vernissage|eclairage|decors|location de la salle|"
        r"deplacements?|inscriptions?|logement|hebergement|entree gratuite"),
    "in_person_service_or_store": (
        r"l.ouverture (?:du|d.un|de notre|de mon|d.une) (?:restaurant|food.truck|patisserie|"
        r"boulangerie|epicerie|restaurant solidaire|salon de the|caf[eé]|cafe associatif|librairie)|"
        r"ouvrir (?:ma|notre|une) (?:librairie|patisserie|boulangerie|epicerie|micro.creche)|"
        r"ouvrir (?:mon|notre|un) (?:restaurant|cafe|bar)|travaux.{0,40}(?:restaurant|bar|boutique)|"
        r"amenager (?:mon|notre|la|une) (?:boutique|cuisine|patisserie)",
        r"travaux du local|menu[s]? (?:pour|a)|bons? (?:d.achat|de consommation)|"
        r"recuperer (?:a la boutique|au magasin|au bar)|inauguration du|une boisson offerte|"
        r"le service (?:au restaurant|en salle)|mettre aux normes|cuisine professionnelle|"
        r"four professionnel|degustation (?:sur place|chez nous)|location (?:du|d.un) local"),
    "solidarity_or_public_care_actual_service": (
        r"soins veterinaires|sterilisation de (?:chats|chiens)|prend(?:re)? en charge les animaux|"
        r"refuge pour (?:animaux|chiens|chats)|achat de (?:denrees alimentaires|croquettes|lits d.hopital)|"
        r"distribuer (?:des repas|des colis alimentaires|des fournitures scolaires)|"
        r"financer (?:une ecole|des repas|des cours de francais|un (?:refuge|handbike)|une operation medicale)",
        r"alimentation des animaux|croquettes|veterinaire|dons? deductibles|"
        r"beneficiaires?|cout (?:du (?:materiel|transport)|de la nourriture)|"
        r"faire operer|frais (?:de soins|medicaux)|distribution|animaux sauv[eé]s|"
        r"repas chauds|maraudes|chirurg|accueil des chiens"),
}
RULES = {label:(word(subject),word(corroborates)) for label,(subject,corroborates) in CASES.items()}

def detect_stated_purpose(loc, body):
    full = " ".join(body)
    if ROLE_RISK.search(full) or EXTRAS.search(full) or DIVERGENT.search(full):
        return None
    results = []
    non_role_game = OTHER_GAME.search(full)
    for label, (subject, corroborates) in RULES.items():
        is_board = label in {"competitive_scored_board_game","educational_card_quiz"}
        if non_role_game and not is_board:
            continue
        firsts = [i for i,t in enumerate(body) if subject.search(t)
                  and (loc[i][0] in {"title","subtitle","description_funding"} or
                       loc[i][0] == "description" and (loc[i][2] <= 5 or ACTION.search(t) or CONTEXT.search(t)))]
        seconds = [i for i,t in enumerate(body) if corroborates.search(t) and
                   (loc[i][0] in {"description","description_funding","reward_title","reward_description"})]
        for first in firsts:
            index = next((i for i in seconds if i != first and body[i] != body[first]), None)
            if index is not None:
                results.append((label, first, index))
                break
    return results[0] if len(results) == 1 else None
