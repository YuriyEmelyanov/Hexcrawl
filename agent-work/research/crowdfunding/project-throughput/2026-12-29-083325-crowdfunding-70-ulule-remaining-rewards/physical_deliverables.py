"""Find explicit non-target deliverables anchored in independent creator fields."""
import re
from bound_deliverable import REGIONAL_OR_PLAYABLE, ALIAS

def words(value):
    return re.compile(r"\b(?:"+value+r")\b")

# Subject and tangible evidence should describe the same deliverable.
PAIRS = {
 "restaurant_opening":(r"bistrot|bistro|bar a jeux|bar a tapas|food.?truck|coffee.?shop|cantine|salon de the|epicerie|restaurant|boulangerie|patisserie|chocolaterie|cafe associatif",r"materiel de cuisine|four professionnel|mobilier|salle de restaurant|stocks? de depart|bail commercial|travaux|frais d.installation|depot de garantie|camion d.occasion|frais d.ouverture|machine a cafe|amenager",r"brunch|repas pour|repas au|menu degustation|invitation a l.ouverture|gouter|patisserie|boisson offerte|pizza|cafe pour|petit.dejeuner|degustation en boutique|bon d.achat (?:au |en )"),
 "physical_local_business":(r"librairie|salon de coiffure|micro.creche|merc[eé]rie|atelier de poterie|atelier de ceramique|atelier de couture|coworking|boutique de [a-z]+|spa urbain|studio de yoga|salle de sport|salle d.escalade|chambre d.hotes|garage solidaire",r"depots? de garantie|achat du local|investissements? initia\w+|amenag\w+|equipement de la salle|renov\w+|travaux|loyer|mobilier|equipements? professionnels?|achat de stock",r"invitation a l.ouverture|reservation|entree au|places? pour|visite de l.atelier|bons? d.achat|cours d.essai|seance decouverte|pass annuel|initiation"),
 "school_or_early_learning_aid":(r"classe de neige|projet pedagogique|voyage (?:d.etudes|scolaire|pedagogique)|lyce[eé]ns?|ecole primaire|ecole maternelle|fournitures scolaires|cours (?:de yoga|de danse|de musique)|materiel pedagogique|formation en ligne",r"billets? d.avion|frais d.hebergement|frais de scolarite|co[uû]t du sejour|loyer d.une salle|payer les formateurs|frais d.inscription|achat d.un minibus|construction de salles|location de materiel|location d.une salle",r"inscription au cours|cours d.essai|cours en ligne|une classe|materiel de classe"),
 "fieldwork_and_heritage":(r"expedition scientifique|echantillonnage|arch[eé]olog\w+|expedition polaire|reportage photographique|photoreportage|portrait[s]? photographique[s]?|restaur\w+ (?:du |de la |d.un |une |la )?(?:toit|clocher|chateau|eglise|chapelle|charpente|fresque)",r"transport du materiel|billets? d.avion|billets? de train|frais d.hebergement|location de vehicule|cout du sejour|restauration du|deplacement|echafaudage|couts? de transport|achat de bois|impression de photographies|tirages? photo\w*",r"visite guidee|tirage numerote|tirage photo\w*|carte de visite|acces a l.exposition|dossier photographique"),
 "physical_consumer_crafts":(r"collection (?:de|d.) (?:v[eê]tements?|bijoux|parfums?|sacs?|maillots?|objets? en ceramique)|brodeuse|impression textile|production textile|bijouterie|joaillerie|four de ceramique|four de potier|bijoux artisanaux|produits cosmetiques|linge de maison|maroquinerie|parfumerie|gamme de maquillage|fabrication de bougies|bougies artisanales",r"tissu[s]?|machine a coudre|matieres premieres|materiel d.emballage|stock de depart|couturier\w*|travaux de laboratoire|fabric\w+|matiere premiere|savon[s]?|flacon[s]?|fournitures|frais de prototypage|acheter des machines",r"mug|tasse|t.shirt|pull|tee.shirt|foulard|chaussettes?|etui|bougie|savon|parfum|broche|collier|bracelet|pochette en|sac [a-z]+|creme|vetement"),
 "agriculture_and_animals":(r"rucher|apicul\w+|soins? veterinaires|frais veterinaires|refuge animalier|refuge pour (?:animaux|chiens|chats)|ferme|jardin partage|potager|verger|pepin[iï]ere|chevrerie|proteger les abeilles|equipement equestre",r"achat d.une serre|semences|paille|terreau|remplacer le tracteur|tunnels? de culture|croquettes|nourriture pour|poulailler|vaccinations?|diagnostic|animalerie|achat de materiel agricole|frais de soins|clotures?|prelevement|frais veterinaires|panneaux de cloture",r"pot[s]? de miel|produits? de la ferme|douzaine d.oeufs|paniers? de legumes|visite a la ferme|fromages?|un arbre"),
 "theatre_and_music_venue":(r"production d.un spectacle|comedi\w* musicale|representation theatrale|theatre d.impro|festival de |festival d.avignon|festival du film|scene musicale|salle de concert|theatre|concert[s]? de |production d.une piece|festival musical",r"location (?:d.une |de |de la )salle|cachets? des artistes|repetition|costume[s]? de scene|billetterie|location de materiel|location de sonorisation|hebergement des artistes|regie (?:de|son|lumiere)|decor[s]? de scene|frais de deplacement",r"billet de concert|place de concert|places? pour|tickets? pour|places? au spectacle|entree au spectacle|billets? pour|invitation au spectacle|spectacle et rencontre|repetition publique"),
 "real_travel_transport":(r"voilier|voile olympique|course a la voile|regate|transat|randonnee a velo|periple a velo|tour du monde a velo|raid solidaire|camion.{0,30}tournee|expedition (?:humaine|polaire|humanitaire)|4l trophy|participation au marathon|triathlon",r"prix du bateau|equipement du bateau|accastillag\w*|equipement de securite|prix du vehicule|achat d.un velo|ile a la voile|frais d.inscription|frais de transport|carburant|logement|frais d.hebergement|billets? d.avion|sacoches|entretien du vehicule|achat du camion",r"repas a bord|photos du voyage|cartes postales du voyage|nom sur le bateau|navire|votre logo sur|sortie en mer|nom sur la voile"),
 "fixed_film_or_podcast":(r"court.metrage|long.metrage|film documentaire|court documentaire|web.?serie|realisation d.un film|clip musical|clip video|podcast|serie video|chaine youtube|serie d.animation",r"hebergement du podcast|montage|sonorisation|pr[eé].production|post.production|location de camera|tournage|acteurs?|casting|monteur|sonorisation|materiel video|musique originale|images de tournage",r"avant.premiere|projection privee|liens? de visionnage|nom au generique|lien prive|billet.*projection|credits du film|seance de projection|episodes?"),
 "physical_recording_release":(r"ep musical|album de [a-z]+|prochain album|nouvel album|premier album|premier disque|nouveau disque|nouvel ep|premier ep|mini.album|pressage vinyle|premier cd|studio d.enregistrement",r"mixage|mastering|studio|producteur|enregistrement de|pressage|fabrication des cd|duplication|post.production|cachets des musiciens",r"album en (?:cd|vinyle)|album physique|cd dedicasse|cd dedicace|vinyle|album en numerique|concert prive|livret du disque|ep numerique"),
 "physical_printed_nonfiction":(r"livre[s]? (?:de recettes|de cuisine|de photographies|de portraits|de tricot|de poesie|de jardinage)|guide touristique|atlas routier|guide des [a-z]+|ouvrage de vulgarisation|recueil de (?:temoignages|nouvelles|poemes)|calendrier annuel|calendrier mural|monographie|rapport sur les|revue de [a-z]+",r"impression|frais d.edition|taxes d.envoi|illustrations|droits d.auteur|expedition|mise en page|photogravure|photographies|remunerer les auteurs|exemplaires?|tirage",r"livre|calendrier|recueil|exemplaires?|posters?|tirage|reproduction|guide [a-z]+|pdf")
}
PAIRS={family:tuple(words(x) for x in group) for family,group in PAIRS.items()}
AIM=words(r"cette (?:campagne|collecte) (?:vise|finance|permettra|servira|a pour (?:but|objectif))|le financement (?:vise|permettra|servira)|lancer|financer|ouvrir|lancement|ouverture|produire|production|soutenir la (?:creation|fabrication|production)|aider a (?:ouvrir|financer|imprimer|creer)|a pour projet de|votre soutien|notre projet|mon projet|nous souhaitons|je souhaite|nous voulons")
STRICT_TREATMENT=words(r"[^a-z](?:les|des) jeux? de role|rpg|r[oô]liste|projet de jeu|plateau de jeu|gamifi\w*")
 
def evidence(headline, paragraphs, budget, rewards, normalize):
    story=[normalize(headline),*map(normalize,paragraphs)]
    costs=list(map(normalize,budget))
    offers=list(map(normalize,rewards))
    full=" ".join([*story,*costs,*offers])
    if REGIONAL_OR_PLAYABLE.search(full) or ALIAS.search(full) or STRICT_TREATMENT.search(full):
        return None
    hits=[]
    for category,(object_rule,cost_rule,reward_rule) in PAIRS.items():
        anchor=object_rule.search(story[0])
        if anchor:
            j=0
        else:
            about=next(((j,m) for j,s in enumerate(story[1:12],1) if AIM.search(s) and (m:=object_rule.search(s))),None)
            if not about:
                continue
            j,anchor=about
        cost=next(((i,m) for i,s in enumerate(costs[:24]) if (m:=cost_rule.search(s))),None)
        reward=next(((i,m) for i,s in enumerate(offers[:24],1) if (m:=reward_rule.search(s))),None)
        if cost and (reward or j==0 and AIM.search(story[0])):
            k,m=cost
            hits.append((category,j,k,anchor.group(),m.group(),reward[0] if reward else None))
        elif reward and j==0 and AIM.search(story[0]):
            i,m=reward
            hits.append((category,j,-1,anchor.group(),m.group(),i))
    return hits[0] if len(hits)==1 else None
