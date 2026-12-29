"""Find verifiable scope exclusions by explicit campaign offer or expenditure."""
import re

def phrase(s):
    return re.compile(r"\b(?:" + s + r")\b")

OBJECTS = {
    "food": r"(?:boulangerie|patisserie|chocolaterie|fromagerie|brasserie artisanale|food.?truck|friterie|poissonnerie|salon de the|restaurant vegan|cafe associatif|cantine solidaire|ferme pedagogique|atelier culinaire|cafetiere|four a pain|chambre froide|pressoir|remorque frigorifique|camion frigorifique|microbrasserie|ruche[s]?|pot de miel|tablettes? de chocolat|sachets? de cafe|bouteilles? de biere|cartons? de vin|caisses? de vin|bouteilles? de vin|vendanges|haricots? secs|spiruline en comprimes)",
    "specific_retail": r"(?:boutique de vetements|magasin de vetements|marque de vetements|magasin bio|epicerie solidaire|epicerie bio|epicerie vrac|salon de coiffure|salon de tatouage|salon de toilettage|barbier|librairie itinerante)",
    "physical_goods": r"(?:boucles d.oreilles|bijoux artisanaux|creme hydratante|creme pour le visage|huile pour le corps|baume pour les levres|ecouteurs sans fil|foulard en soie|tee.shirts? en coton|t.shirts? en coton|culottes? menstruell?es?|robes? de mariee|sweats? en coton|chaussettes? en laine|bottes? en cuir|bougies? parfumees?|parfums? d.interieur|savons? surgras|plaque[s]? d.immatriculation|pots? en ceramique|tasse[s]? en gres|mugs? en ceramique|couverture[s]? en laine|sacs? a langer|sacs? a dos impermeables?|etuis? a lunettes)",
    "equipment": r"(?:fauteuil roulant(?: electrique)?|prothese dentaire|materiel de kine|panneaux? photovolta[iï]ques?|panneaux? solaires?|installation photovoltaique|collecteur solaire|poele a bois|four de potier|tour de potier|machine a coudre|machine a cafe|moulin a cafe|imprimante.scanner|pc portable|ordinateur portable|projecteur video|instruments? de percussion|tambours? japonais|console de mixage|agrandisseur photo|alarme pour velo|materiel de sonorisation)",
    "agriculture": r"(?:elevage de (?:poules|brebis|chevres|vaches)|biodiversite du verger|achat de semences|serre horticole|serre maraichere|verger participatif|pepin[iï]ere fruitiere|poulailler mobile|abri pour les chevres|mangeoires pour les oiseaux|cloture pour les chevaux)",
    "screen_production": r"(?:post.production (?:du film|du documentaire|du court.metrage)|tournage (?:du film|du documentaire|du court.metrage)|court.metrage documentaire|court.metrage d.animation|film documentaire|web.documentaire|fiche de tournage|sous.titrage du film|projection du documentaire)",
    "music_production": r"(?:disque vinyle|pressage (?:du disque|des vinyles|des cd)|mixage et mastering|mixage de l.album|enregistrement de l.album|enregistrement en studio|duplication des cd|sortie de l.album|album (?:de jazz|de rock|de metal|de rap|de musique)|clip musical)",
    "physical_venue": r"(?:renovation du local|travaux du local|isolation du batiment|reparation de la toiture|charpente du batiment|ravalement de la facade|renovation du clocher|restauration de l.eglise|restauration du clocher|amenagement des sanitaires|renovation de la salle|refection de la toiture|nouvelle toiture|amenagement du cabinet|loyer du cabinet)",
    "medical_or_veterinary": r"(?:frais veterinaires|frais d.hospitalisation|operation chirurgicale|chirurgie veterinaire|prise en charge medicale|sterilisation de[s]? chat[s]?|operations? des yeux|vaccins? pour les chiens|soins? veterinaires|traitement veterinaire)",
    "event_or_sport": r"(?:inscription au marathon|inscription au triathlon|trail solidaire|engagement au rallye|engagement au raid|course a obstacles|course cycliste|championnat de france de [a-z]+|tournoi de badminton|tenue de competition|tournee scolaire|spectacle de marionnettes|festival de musique|festival de theatre|festival de jazz|location du theatre|tirage des photographies|exposition photographique|salle de concert|costumes de scene|cachets? des comediens)",
}
RULES={name:phrase(text) for name,text in OBJECTS.items()}
DIRECT=phrase(r"financ\w*|cofinanc\w*|participer a|pre\s?comman\w*|pre\s?vente\w*|acheter|acquisition de|achat de|nous aider a|soutenir la creation de|creation de|creer|lancement|lancer|ouvrir|ouverture|inauguration|installation d[eu]|production de|pour produire|contribu\w*|payer|couvrir|budget|la collecte|contreparties?")
ITEM_GATE=phrase(r"financ\w*|cofinanc\w*|pre\s?ventes?|pre\s?command\w*|ach[eè]ter|acquisition de|achat d[eu]|investissement d[eu]|mise en vente|command\w*|ouverture d[eu]|lancement d[eu]|contribu\w*|renovation d[eu]|restauration d[eu]|prise en charge|creation d[eu]|developpement d[eu]|pour ouvrir|pour acheter|pour produire|pour renover")
HARD_GUARD=phrase(r"hexcrawl|hexagones?|jeux? de roles?|tabletop|rpg|ttrpg|jdr|jeu de societe|joueurs?|gamebook|donjons?|jeu de plateau|figurines?|livre.jeu|roleplaying|carte[s]? de regions?|wargames?|miniatures?|jeu de cartes|scenarios? jouables?|campagne (?:de jeu|de role)|mappemonde|carte interactive|gamifi\w*")
 
def evidence(headline, paragraphs, funding, rewards, normalize):
    core = [normalize(headline), *map(normalize, paragraphs)]
    costs = list(map(normalize, funding))
    offers = list(map(normalize, rewards))
    if HARD_GUARD.search(" ".join([*core, *costs, *offers])):
        return None
    for family, rule in RULES.items():
        title = rule.search(core[0])
        if title:
            for k, s in enumerate(costs):
                corroboration = rule.search(s)
                if corroboration and DIRECT.search(s):
                    return family,0,k,title.group(),corroboration.group(),None
            for j, s in enumerate(core[1:12],1):
                corroboration = rule.search(s)
                if corroboration and ITEM_GATE.search(s):
                    return family,j,-1,corroboration.group(),title.group(),None
            for i, s in enumerate(offers,1):
                corroboration = rule.search(s)
                if corroboration and (DIRECT.search(core[0]) or len(corroboration.group().split())>=3):
                    return family,0,-1,title.group(),corroboration.group(),i
        for j,s in enumerate(core[1:12],1):
            anchor = rule.search(s)
            if not (anchor and ITEM_GATE.search(s)):
                continue
            for k, candidate in enumerate(costs):
                confirm = rule.search(candidate)
                if confirm and (DIRECT.search(candidate) or confirm.group()==anchor.group()):
                    return family,j,k,anchor.group(),confirm.group(),None
            for i, candidate in enumerate(offers,1):
                confirm = rule.search(candidate)
                if confirm and confirm.group()==anchor.group():
                    return family,j,-1,anchor.group(),confirm.group(),i
    return None
