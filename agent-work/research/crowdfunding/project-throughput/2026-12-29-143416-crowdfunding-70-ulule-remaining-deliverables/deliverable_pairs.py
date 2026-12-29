"""Find an authored campaign objective and an independently matching delivery/budget field."""
from financed_objects import word
from stated_purpose_scope import ROLE_RISK, EXTRAS

families={
"book_preorder": (
r"romance (?:historique|contemporaine|sombre|dystopie)|(?:mon|ce|nouveau|premier|notre) roman|"
r"precommande.{0,30}(?:roman|livre|tome)|roman.{0,20}(?:de fantasy|autoedite)|collection de livres|"
r"bande dessinee|album jeunesse|illustrated (?:novel|book)|novela grafica|recueil de poesie",
r"exemplaire.{0,27}(?:du roman|du livre|papier|broche|relie|de la bd|du tome)|"
r"livre.{0,18}(?:dedicace|cartonne|broche|relie)|roman.{0,16}(?:papier|dedicace|relie|broche)|"
r"impression (?:de [0-9]+ exemplaires|du livre|des livres|du roman|de la bd)|maquette du livre"),
"clothing_and_wearable": (
r"chaussettes?|t.shirts?|jeans? (?:en|fabrique)|hoodie|pull[s]? (?:en laine|en coton)|"
r"collection de (?:vetements|bijoux)|bijoux (?:en|fantaisie)|casquette[s]? (?:en|brode)",
r"(?:un|deux|3) paire[s]? de|taille (?:s|m|l|xl|xs|xxl|[0-9]{2})|tailles? disponibles|"
r"coton (?:bio|biologique)|maille tricotee|tissu certifie|choix de la taille|brode[e]? en|"
r"fabrication (?:des vetements|en coton)|maillot[s]? taille"),
"food_and_drink_production": (
r"sauce[s]? (?:piquante[s]?|artisanale[s]?|mexicaine[s]?)|chocolat[s]? (?:de|bio|artisanal)|"
r"biscuit[s]? (?:vegan|artisanal|de)|poudre d.ube|chicoree|boisson sans alcool|brasserie|"
r"cafes? de specialite|confiture[s]? (?:artisanale[s]?|de|bio)|sirop (?:de|bio)|"
r"biere[s]? artisanale[s]?|miel (?:bio|de|local)|production de cidre",
r"(?:pot[s]?|bouteille[s]?|sachet[s]?|canettes?) (?:de|du|d.)|"
r"degustation (?:des|de notre|du)|[0-9]{2,3} (?:ml|g)|ingredients (?:naturels|locaux)|"
r"production (?:du|de notre|de cette) (?:miel|boisson|biere|sauce)|"
r"ingredients.{0,25}recette"),
"animal_care_transport_and_rescue": (
r"sterilis\w*.{0,55}(?:chat[s]?|chaton[s]?|chien[s]?)|(?:chat[s]?|chaton[s]?|chien[s]?).{0,40}sterilis\w*|"
r"secour(?:ir|s).{0,20}(?:chat[s]?|chien[s]?|animaux)|sauver (?:un|une|nos) (?:chat|chien|cheval|jument)|"
r"secours animalier|refuge pour (?:animaux|chiens|chats)|refuge de (?:chats|chiens)|"
r"soigner (?:les|des|nos) (?:animaux|chiens|chats|ours)|rescue (?:dogs|cats|animals)",
r"vaccin[s]?|vacciner|frais (?:de veterinaire|de soins|veterinaires)|chirurgie|operation .{0,20}eur|"
r"croquettes|litiere|euthanasie|veterinaire[s]?|sauvetage.{0,28}(?:euros|eur)"),
"event_film_or_music_delivery": (
r"court.metrage|tournage (?:du film|de notre|d.un)|serie (?:web|etudiante)|"
r"production du pilote|festival (?:du film|cinematographique)|"
r"(?:mon|notre) (?:nouveau|premier) (?:album|ep)|"
r"(?:documentaire|spectacle) (?:musical|theatral)|"
r"precommand\w*.{0,35}(?:vinyle|album en cd)|disque vinyle|premier pressage",
r"generique du film|premiere projection|frais de tournage|"
r"equipes? de tournage|materiel de tournage|droits musicaux|pressage|mixage|"
r"post.production|captation du spectacle|billets? de spectacle|diffusion du film|"
r"festivals? de cinema|un cd (?:dedicace|physique)|un vinyle"),
"catering_and_venue": (
r"food.truck|(?:ouverture|reprise).{0,33}(?:d.un restaurant|d.une boulangerie|d.une epicerie)|"
r"notre (?:restaurant|boulangerie|epicerie|cantine|salon de the)|"
r"un (?:restaurant|food.truck) (?:vegan|ambulant|vegetarien)|"
r"salon de the.{0,20}(?:a [a-z]+|bio)|nouveau restaurant|"
r"bistrot (?:associatif|de quartier)|librairie.cafe",
r"une (?:formule|table) pour|repas pour (?:deux|2)|plat[s]? du jour|"
r"mobilier.{0,25}(?:cafe|restaurant|terrasse)|"
r"chambre froide|equipement[s]? de cuisine|four professionnel|"
r"travaux.{0,25}(?:du local|restaurant)|livraison de votre repas|am[eé]nagement.{0,18}(?:local|terrasse)"),
"physical_sport_and_participation": (
r"championnat[s]? (?:du monde|de france|d.europe)|titre mondial|marathon|"
r"course cycliste|participer au (?:rallye|marathon)|"
r"saison (?:de rugby|de football|sportive)|salle (?:de crossfit|de yoga)|"
r"football amateur|club (?:de judo|de boxe|de voile|de foot|de hockey)",
r"dossard[s]?|frais (?:d.inscription|de voyage|de deplacement)|"
r"entrainement[s]? (?:et|sportifs?|quotidiens?)|"
r"maillot (?:du club|de l.equipe|dedicace)|"
r"competition.{0,22}(?:a |en |euro)|equipements? sportifs?|"
r"location du gymnase|licences? des joueurs"),
"arcade_video_and_mobile": (
r"jeu (?:video|mobile)|videogioco|video game|pc game|application (?:android|ios)|"
r"sortie sur steam|netcode|plateforme (?:pc|steam)",
r"(?:cle|clef|key) steam|steam key|steam (?:page|wishlist|code)|"
r"disponible sur (?:steam|play store|app store)|"
r"manette[s]? compatibles?|compatible (?:android|ios|windows)|"
r"telechargement du jeu|cle d.activation"),
"humanitarian_and_conservation_deliverable": (
r"voyage humanitaire|projet humanitaire|maraude[s]?|orphelinat|"
r"preserver.{0,22}(?:hectares|m2|biodiversite)|"
r"arbre[s]? (?:a planter|a sponsoriser)|restauration.{0,18}(?:ecosysteme|foret)|"
r"lutter contre la (?:precarite|faim)|aide aux (?:refugies|sans-abri)|"
r"acces a l.eau potable|construction.{0,20}(?:du dispensaire|d.un puits|d.une ecole)",
r"(?:repas|kits|paniers|colis|cartables).{0,22}(?:distribue[s]?|offerts?|livres?)|"
r"don de (?:materiel scolaire|vetements|repas)|frais (?:de transport|d.achat)|"
r"acheter (?:des fournitures|du materiel)|distribution.{0,20}(?:aux familles|des repas)|"
r"achats? de (?:plants|semences|parcelles)|hectare[s]? de foret|proteges? pendant"),
"printed_or_object_designed_for_practical_use": (
r"(?:agenda|carnet) (?:a mots de passe|de grossesse|de recettes|de budget|de suivi|de gratitude)|"
r"bequille medicale|support de telephone|potager (?:interieur|automatise)|"
r"livre de cuisine|manuel d.apprentissage|tapis de yoga|bouteille isotherme|"
r"box d.apprentissage|kit de (?:couture|broderie)",
r"(?:mots de passe|comptes|recettes|cahiers).{0,20}(?:a remplir|a renseigner)|"
r"couverture (?:rigide|souple)|impression.{0,25}exemplaires|choix de la couleur|"
r"envoi (?:a domicile|par la poste)|exercices (?:pratiques|a faire)|"
r"livre de cuisine|materiaux.{0,18}recycles|"
r"prix.{0,12}premiere commande|format a[456]")
}
rules={label:(word(subject),word(proof)) for label,(subject,proof) in families.items()}
game=word(r"jeu[x]? (?:de societe|de plateau|de figurines)|livre dont vous etes|dice tray|"
          r"figurine[s]? (?:a jouer|de jeu)|ce second jeu|"
          r"carte de campagne|cartes de lieux|generateur d.aventure|"
          r"campagne jouable|campaign guide|extensions? de jeu")
def detect_pairs(loc, body):
    full=" ".join(body)
    if ROLE_RISK.search(full) or EXTRAS.search(full) or game.search(full):
        return None
    results=[]
    for label,(subject,proof) in rules.items():
        subjects=[i for i,t in enumerate(body) if subject.search(t) and
             (loc[i][0] in ('title','subtitle','description_funding') or
              (loc[i][0]=='description' and loc[i][2]<=7))]
        if not subjects:
            continue
        proofs=[i for i,t in enumerate(body) if proof.search(t) and
                (loc[i][0].startswith('reward_') or loc[i][0]=='description_funding' or
                 (loc[i][0]=='description' and loc[i][2]<=18))]
        match=next(((a,b) for a in subjects for b in proofs if a!=b and body[a]!=body[b] and body[b] not in body[a] and body[a] not in body[b]),None)
        if match:
            results.append((label,*match))
    return results[0] if len(results)==1 else None
