"""Suggest creator-offer and funding pairs for manual verification."""
import re
import json
from pathlib import Path
from screen import norm

# Signals describe an explicit deliverable, not just a platform category or general theme.
FORMATS={
 'film_production': r'\b(?:court[ -]?metrages?|long[ -]?metrages?|documentaires?|tournage (?:du|de ce|d.un|de notre|de mon) film|film de fiction|film d.animation|clip video|web[ -]?serie|video clip|short film|feature film)\b',
 'studio_recording': r'\b(?:album musical|album de musique|album de chansons|enregistrement (?:de l.album|d.un album|du (?:cd|disque)|en studio|des morceaux)|(?:pressage|fabrication|tirage|mastering) (?:des|du|de) (?:cds?|vinyles?|disques?)|(?:mixage et mastering|disque vinyle|premier album|deuxieme album|dernier album|enregistrement de (?:notre|mon|nos) (?:ep|morceaux|chansons))|recording studio|vinyl records?)\b',
 'live_stage':r'\b(?:piece de theatre|representation[s]? theatrale[s]?|compagnie de (?:theatre|danse)|(?:salle|compagnie|festival) (?:de spectacles?|theatrale|de theatre|de danse)|(?:festival|spectacle) (?:musical|de cirque|de rues?|de musique)|festival d.avignon|festival off|festivals? de marionnettes?|mise en scene|costumes de scene|theatre|choregraphie|comedie musicale)\b',
 'book_publication':r'\b(?:roman|bande dessinee|recueil (?:de poesie|de poemes|de nouvelles)|livre (?:de recettes|de cuisine|pour enfants|de photographies|photo|photographique|d.art|jeunesse)|ouvrage photographique|photobook|book of poems|book of recipes)\b',
 'food_production_or_service':r'\b(?:restaurant|boulangerie|patisserie|chocolaterie|epicerie|food[ -]?truck|micro[ -]?brasserie|brasserie artisanale|ferme|poulailler|maraichage|ruches|atelier de cuisine|coffee shop|bakery|cow milking)\b',
 'known_premises_and_services':r'\b(?:chantier|ecole maternelle|salle de (?:classes?|repetition)|centre equestre|local commercial|micro[ -]?creche|panneaux solaires|boitier (?:canon|nikon)|cabinet medical|clinique veterinaire|refuge pour (?:animaux|chiens)|tribune (?:du|de) (?:stade|terrain)|reparations? du toit|recuperateurs? d.eau)\b',
 'physical_gear_or_clothing':r'\b(?:machine a coudre|sacs? a main|tee[ -]?shirts?|t[ -]?shirts?|bijouterie|atelier de couture|presse a imprimer|chaussures?|vestes?|electronique embarquee|materiel de prise de vue|machine de decoupe|pet food|dog collars?)\b',
 'physical_expedition_or_sports':r'\b(?:marathon|triathlon|4l trophy|transat|traversee (?:de l.atlantique|en kayak)|tournoi (?:de football|de rugby|de judo)|championnat[s]? (?:de natation|du monde de|de france de)|club (?:de rugby|de football|de boxe)|ascension du mont blanc|jeux olympiques|jeux paralympiques|regate|course cycliste|paris dakar|humanitarian trip)\b',
 'exhibition_photography':r'\b(?:exposition (?:photo\w*|de photo\w*|photographique|de peintures?|de sculptures?|d.art|de dessins)|tirage[s]? (?:photo\w*|argentiques?)|reportage photographique|photoreportage|portraits photographiques)\b',
 'actual_travel_or_aid':r'\b(?:projet humanitaire|mission humanitaire|voyage (?:humanitaire|solidaire)|enfants de la rue|construction (?:d.une ecole|d.un orphelinat|de salles de classe)|etudiants infirmiers|stage infirmier|distribution de fournitures scolaires|defraiement des deplacements|achat de medicaments|cooperations? humanitaires?|deplacement (?:en avion|en train)|sejour linguistique|randonnee a velo|periple a velo|voilier|sacoches de velo|tour du monde a velo|vtt itinérant|trekking)\b',
 'periodical_or_named_art_book':r'\b(?:revue litteraire|revue de poesie|numero (?:du|de notre) magazine|fanzine (?:de photo\w*|de poesie|de cinema|independant d.art)|bande dessinee|album jeunesse|livre illustre pour enfants|livre d.illustrations|album de bande dessinee|premier roman|roman (?:historique|jeunesse|policier|graphique)|edition papier du roman)\b',
 'public_premises_equipment':r'\b(?:renovation (?:du|de la) (?:batiment|local|bibliotheque|salle)|travaux d.amenagement (?:du|de la) (?:local|magasin|cuisine)|un lieu (?:culturel|associatif)|atelier (?:de sculpture|de poterie|de ceramique)|camping|rucher|restaurant solidaire|commerce de proximite|defibrillateur|materiel (?:de cuisine|de tournage|de prise de vue|photographique|agricole|scolaire|informatique))\b',
 'recorded_or_screen_media':r'\b(?:serie d.animation|dessin anime|stop[ -]?motion|documentaire (?:sonore|video|audiovisuel)|court[ -]?metrage|court[ -]?metrage d.animation|montage video|producteur audiovisuel|podcast|web[ -]?tv|emission de radio|independent film|film de fin d.etudes|film d.ecole|edition de dvd|premier dvd|deuxieme dvd|clip musical)\b',
 'custom_printed_or_consumable':r'\b(?:sacs? en toile|fabrication (?:de|des) (?:savons?|bougies?|bijoux|parfums?|vetements?)|sacs? a dos|chaussures?|souvenirs personnalises|bijoux faits main|nouvelle collection de (?:bijoux|vetements?)|cafe de specialite|gourmandises|production d.huile|plats a emporter|agriculture biologique|potager collectif|fabrication artisanale|ferme laitiere|materiel d.elevage)\b',
 'local_leisure_or_sports_venue':r'\b(?:escape game (?:grandeur nature|immersif|a [a-z]+)|parc de loisirs|atelier pour (?:les )?enfants|tournoi de jeux de societe|club de jeux de societe|salle d.escape game|site de loisirs|boite a livres|cafe ludique|parc de jeux|restaurant de jeux)\b',
}
# Allow a documented project format in the introduction to supply the noun in a short, concrete funding sentence.
BRIDGE_ACTIVITY=re.compile(r"\b(?:achat|acheter|acquisition|louer|location|defraiement|payer|paiement|tirage|impression|imprimer|fabrication|fabriquer|hebergement|billets? d.avion|montage|couts?|dons?|materiel|salaires|equipements?|renovation|travaux|renover|reservation|couture|production|logement|transport|enregistrement|mixage|embauche|deplacements?|costumes?|approvisionnement|instruments?|construction|outils?|formation|printing|paying|renting|rent|equipment|supplies)\b")
FUND_LINK=re.compile(r"\b(?:financ\w*|budget\w*|nous (?:permet\w*|aider\w*|serv\w*)|fonds|argent|contribution|collecte|preventes|souscription|aide|grace a vous|objectif|couts?|frais|utilis\w*|support|backer|raised|pledges?|contributions?)\b")
FORMATS={k:re.compile(v) for k,v in FORMATS.items()}
TRANSACTION=re.compile(r"\b(?:financ\w*|budget\w*|ach[ae]t\w*|payer|pay(?:ment)?|location|louer|achat|amenag\w*|renov\w*|travaux|acquisit\w*|fabriqu\w*|fabricat\w*|impression|imprimer|pressage|product\w*|distribut\w*|publier|publication|realis\w*|enregistr\w*|edition|frais|depens\w*|cout\w*|precommand\w*|material|expenses|rental|rent|build|print|equipment|workshop|venue|\d+ eur\w*)\b|\d\s*€")
MIXED=re.compile(r'\b(?:jeu[x]? (?:de roles?|de societe|de plateau|de figurines)|(?:tabletop|table top) (?:games?|roleplaying)|ttrpg|rpg|game master|dungeon\w*|donjon\w*|hex(?:crawl|agone|agonal)\w*|carte[s]? hex\w*|aventure[s]? jouable[s]?|livre[ -]jeux?|jouez? au role|dnd|d&d|jdr|jdrs|shadowdark|pathfinder|role[ -]?play\w*|rolist\w*|worldbuilding|cartographie (?:de monde|de regions?)|gamebook|bonus (?:scenario|aventure|cartes de jeu)|kit (?:de jeu|de scenario))\b')

def witness(row):
    fields = row["fields"]
    story = [row["title"]+" "+row["pitch"], *fields["description"]["paragraphs"]]
    budgets = fields["description_funding"]["paragraphs"]
    if MIXED.search(norm(" ".join([*story,*budgets,*map(str,row["reward_titles"])]))):
        return
    matches=[]
    for group,pattern in FORMATS.items():
        anchors=[(j,pattern.search(norm(s))) for j,s in enumerate(story[:12])]
        anchors=[(j,a.group()) for j,a in anchors if a]
        if not anchors:
            continue
        direct=[(k,pattern.search(norm(s))) for k,s in enumerate(budgets[:18]) if TRANSACTION.search(norm(s))]
        direct=[(k,m.group()) for k,m in direct if m]
        if direct:
            j,a=anchors[0]
            k,b=direct[0]
            matches.append((3,j,k,group,a,b))
        else:
            for j,a in anchors:
                if FUND_LINK.search(norm(story[j])) and TRANSACTION.search(norm(story[j])):
                    matches.append((2,j,-1,group,a,a))
                    break
            else:
                for k,s in enumerate(budgets[:14]):
                    if FUND_LINK.search(norm(s)) and BRIDGE_ACTIVITY.search(norm(s)):
                        j,a=anchors[0]
                        matches.append((1,j,k,group,a,a))
                        break
    if not matches:
        return
    top=max(p[0] for p in matches)
    unique=[p for p in matches if p[0]==top]
    return unique[0] if len(unique)==1 else None

if __name__ == "__main__":
    root=Path(__file__).parent
    open_ids=dict(json.loads((root/"fresh-hold-reasons.json").read_text()))
    for line in (root/"captures-snapshot.ndjson").open():
        row=json.loads(line)
        if open_ids.get(row["native_id"])!="explicit_funded_output_needs_review":
            continue
        result=witness(row)
        if result:
            score,j,k,group,a,b=result
            fields=row["fields"]
            paragraph=fields["description"]["paragraphs"][j-1] if j else row["pitch"]
            cost=fields["description_funding"]["paragraphs"][k] if k>=0 else ""
            print(row["native_id"],j,k,group,score,a,row["title"][:51],paragraph[:130],cost[:130],sep="\t")
