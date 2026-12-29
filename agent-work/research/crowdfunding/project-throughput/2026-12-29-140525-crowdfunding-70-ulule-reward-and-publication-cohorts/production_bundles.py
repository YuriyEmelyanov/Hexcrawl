"""Conservative first-pass proposals for independently described primary deliverables."""
from financed_objects import word
from stated_purpose_scope import ROLE_RISK, EXTRAS

families={
 "book_narrative":(
 r"roman (?:fantasy|de fantasy|historique|graphique|autobiographique|illustr[eé]|de science.fiction)|"
 r"roman (?:de|d.) (?:fiction|fantasy|aventure[s]?)|un roman.{0,22}(?:adultes|enfants)|"
 r"un recueil (?:de contes|de poemes|de nouvelles)|(?:premier|deuxieme|nouveau) roman|"
 r"une bande dessinee|un album jeunesse|une bd de|album (?:jeunesse|illustre)|"
 r"histoire (?:illustree|pour les enfants)|historieta|comic book|graphic novel",
 r"edition (?:reliee|brochee|cartonnee)|couverture (?:rigide|souple|cartonnee)|"
 r"exemplaire dedi[cç]ace|pages de lecture|tome [0-9]|extrait du roman|"
 r"table des matieres|chapitre [0-9]|planches? de (?:la bd|dessins)|"
 r"bookplate|hardcover edition|copie numerique du livre|isbn"),
 "public_event_spend":(
 r"organiser (?:une fete|un festival|une manifestation|un tournoi|un salon|un concert)|"
 r"(?:entr[eé]e|billetterie|programmation).{0,26}(?:festival|spectacle|concert)|"
 r"exposition (?:collective|photographique|de nos|des oeuvres)|"
 r"tournee (?:de notre|en france|en europe)|premiere (?:au cinema|representation)",
 r"billet[s]? |lieu du concert|invitation (?:au|a la)|vernissage|"
 r"dates de tournee|catering|cachets? (?:des artistes|de musiciens)|"
 r"location de (?:la salle|materiel de sonorisation)|budget (?:de la tournee|evenementiel)|"
 r"frais (?:de deplacement|de repas|de transport)|journee (?:de festival|de salon)"),
 "local_hospitality":(
 r"notre (?:gite|cafe|boulangerie|epicerie|restaurant|cantine|chambre d.hote)|"
 r"(?:futur|nouvel) (?:restaurant|cafe|food.truck|salon de the)|"
 r"restaurant (?:associatif|vegetarien|ambulant)|restaurant de quartier|"
 r"epicerie (?:de quartier|solidaire)|reprise (?:du restaurant|de la boulangerie)|"
 r"nous ouvrons|je lance mon (?:restaurant|food.truck|salon de the)|carte (?:du restaurant|des menus)",
 r"repas pour (?:deux|2)|menu (?:a la carte|du jour)|"
 r"cuisine du restaurant|cuisine professionnelle|inauguration du local|"
 r"une table pour|venir manger|un diner pour|invitation a (?:l.ouverture|inauguration)|"
 r"bons? de (?:reduction|consommation)|boisson (?:offerte|chaude)|"
 r"une (?:chambre|nuit) |un petit.dejeuner|quelques nuit[s]?|une degustation|ventilation"),
 "craft_or_personal_goods":(
 r"fabrication (?:artisanale|locale) de|je fabrique des|creation de (?:bijoux|vetements|parfums)|"
 r"bougie[s]? (?:parfumee[s]?|decorative[s]?)|bijoux (?:artisanaux|en argent|en laiton)|"
 r"ma premiere collection de (?:bijoux|vetements|lunettes)|"
 r"collection de (?:bracelets|peluches|porte.cles|sacs|affiches|t.shirts|patchs)|"
 r"fabrique (?:une peluche|des peluches|des bijoux|des bougies)",
 r"cire (?:de soja|vegetale)|plaque or|acier inoxydable|"
 r"tissu certifie|tissu (?:de coton|en coton)|fabrique (?:a la main|en france)|"
 r"taille (?:xxl|xl|xs|s/m)|pochon|livraison (?:en lettre|colissimo)|"
 r"precommande ton|l.unite|offrir en cadeau|une etiquette|dans son etui"),
 "real_world_public_benefit":(
 r"notre (?:refuge|association de protection animale)|aide aux (?:sans.abri|refugies|victimes)|"
 r"restaurer (?:l.eglise|la chapelle|le patrimoine|le chemin)|"
 r"achat de (?:materiel scolaire|chaises roulantes|vehicule adapte|nourriture animale)|"
 r"ouvrir (?:un refuge|une bibliotheque publique)|achat d.un fauteuil|"
 r"soutenir (?:la recherche|les pompiers|les refugies)|une maraude|un projet humanitaire",
 r"frais veterinaires|achat (?:de croquettes|de medicaments|de materiel)|"
 r"reparations? du batiment|payer les soins|recevoir des soins|\d+ beneficiaires|"
 r"reconstruire|isolation|accessibilite|budget (?:de transport|pour l.achat)|"
 r"depenses de fonctionnement|remise aux normes|participer a la renovation"),
 "recording_and_distribution":(
 r"notre premier ep|premier album|nouvel album|je produis (?:un film|mon film)|"
 r"une serie (?:de podcasts|documentaire)|ce (?:film|documentaire)|"
 r"mon film|un court.met[r]age|une serie audio|un podcast (?:documentaire|sur)",
 r"pressage (?:des cd|de vinyles|des vinyles)|studio d.enregistrement|"
 r"mastering|une copie du cd|album en cd|album en vinyle|un vinyle|"
 r"mixage et|producteur du film|le tournage|frais de post.production|"
 r"projection privee|au generique|lien de visionnage|cout[s]? d.enregistrement"),
 "class_and_training":(
 r"atelier[s]? (?:de cuisine|de dessin|de peinture|de couture|de meditation)|"
 r"les cours de (?:cuisine|couture|peinture|musique)|"
 r"proposer (?:un cours|des formations|des cours)|"
 r"echange de savoir.faire|kit pedagogique|atelier pedagogique",
 r"exercices (?:pratiques|a faire)|kit de (?:couture|broderie|dessin)|"
 r"en presentiel|en visio|inscription a|tarif de la formation|licence de cours|"
 r"pour suivre les cours|une seance d|a utiliser en classe|support pedagogique"),
 "fitness_or_sport_club":(
 r"notre (?:club de|equipe de|ecole de sport|salle de musculation)|"
 r"l.equipe de (?:football|rugby|basketball)|"
 r"un club de (?:rugby|sport|football|basket)|"
 r"participer (?:a la course|au championnat|au tournoi)|"
 r"jouer au (?:foot|basket|rugby)|championnat[s]? (?:de foot|de rugby|de france)|"
 r"une salle de (?:sport|fitness)|tournoi (?:de football|sportif)",
 r"une licence|entrainement|maillot[s]? du club|achat[s]? de nouveaux maillots|"
 r"frais de transport|le deplacement|equipement sportif|frais d.inscription|une rencontre sportive|"
 r"affiliation au club|ballon[s]? de|licencie[s]? "),
}

rules={k:(word(a),word(b)) for k,(a,b) in families.items()}
risk=word(r"jeu[x]? de (?:r[oô]le|plateau|figurines)|kit de jeu|scenario[s]? de jeu|"
          r"contient un jeu|le jeu et le livre|le jeu et son livre|roman dont|"
          r"jeu de cartes narratif|bande dessinee et un jeu|wargame|ttrpg|hexcrawl|"
          r"hexagone|livre.jeu|jouable|guide du meneur")
def detect_offers(loc,body):
    full=" ".join(body)
    if risk.search(full) or EXTRAS.search(full):
        return None
    results=[]
    for label,(left,right) in rules.items():
        starts=[i for i,t in enumerate(body) if left.search(t) and
                (loc[i][0] in ('title','subtitle','description_funding')
                or loc[i][0]=='description' and loc[i][2]<=7)]
        ends=[i for i,t in enumerate(body) if right.search(t)]
        for a in starts:
            b=next((i for i in ends if i!=a and body[i]!=body[a]),None)
            if b is not None:
                results.append((label,a,b))
                break
    return results[0] if len(results)==1 else None
