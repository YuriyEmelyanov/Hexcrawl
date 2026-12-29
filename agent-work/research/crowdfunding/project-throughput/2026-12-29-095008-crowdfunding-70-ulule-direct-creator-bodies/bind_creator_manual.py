"""Bind reviewed creator offers to one exact object and an independent original paragraph."""
import json,re
import unicodedata
from pathlib import Path
p=Path(__file__).parent
repo=p.parent
groups={
"personal_journey":(r"voyage|nouvelle.caledonie|athenes|ailleurs|canada|bresil|avenir|decouvrir|europe|chine|velo|pelerinage|depart|asie|vie a zero",r"transport|logement|hebergement|frais|financer|chemin|prepar|kilometr|voyage|budget|visiter|permis|destination","Авторская цель — реальная поездка или посещение семьи. Два фрагмента описывают маршрут или расходы."),

"live_sport_event":(r"rugby|sport|championnat|course|club|natation|tennis|futsal|volley|competition|judo|jujitsu|raid|raid|squash|rallye|toulouse|trail|route du rhum|cpl|helicoptere",r"inscription|transport|entrainement|materiel|competition|championnats?|deplacement|equipement|finance|defi","Деньги собираются на реальное спортивное событие, подготовку или участие. Тема и конкретная операция подтверждены отдельным авторским абзацем."),
"educational_trip":(r"voyage|etude|cycle|sortie|route|vel[oó]|ecolage|eleves|congres|education|conservatoire|suede|floride|londres|japon|ecole|aviat|pilote|helicoptere|podologue|reconversion|violon|robot|robafis|futsal",r"transport|logement|hebergement|frais|nourriture|etude|formation|ecolage|financer|excursion|billets?|congres|voyage","Авторский сбор на поездку, обучение или представление работы. В описании подтверждён конкретный объект финансирования."),
"health_access_or_care":(r"soins?|handicap|sante|maladie|cancer|operation|patient|defi|autonomie|pharmacie|ambulance|maternite|prothese|chien|chat|poulain|aidant|bien.etre|palliatifs?|août|medical|reconversion|familles|relever|vie|chiot|sociale|podo",r"amenag|soutien|soins?|chirurg\w*|traitement|devis|clinique|mob\w*|medicaux|prise en charge|formation|materiel|accompag\w*|acheter|resultats|operation|aider|accessib|mobilit","Сбор посвящён уходу, оборудованию, доступности или реальной поддержке людей и животных. Авторский текст задаёт конкретный объект помощи."),
"recorded_media_or_print":(r"film|cinema|video|documentaire|photogra|roman|livre|impression|clip|radio|podcast|serie|artistique|ambassadeurs|tome|couleurs|salons|litteraire|publication|recon\w*|autore|edition|interviews?|culture|cinematograph\w*",r"camera|film|vues|enregistrement|materiel|pellicules?|diffusion|micro|impression|exemplaires?|ecriture|page|edition|album|post.production|captation|projection|tournage|photos|photovoltaique|vendr|numeris|innovant","Автор финансирует съёмку, запись, выпуск или распространение конкретного медиаматериала или печатного издания."),
"physical_product":(r"vetement|mode|clothing|guitares?|guitars?|gamelle|cafe|atelier|lampe|solar|solaire|panneau|maquillage|appareil|camera|verres|accessoires?|douceurs?|cosmetiques?|hy[g]iene|collection|photo|echantillon|recharge|lunettes?|meuble|chaussur|poudre|instrument|ordinateurs?|capteur|aliment|chocolat|the|plante|textile|bouteill|pack|ipads?|pc portable|tasses?|lumiere|lumirail|voiture|transport|vetements|sur la mer|vignoble|table|march[eé]|leica|enclos",r"acheter|achat|commande|fabricat|product|materiau|oeuvre|coup.de.pouce|prototyp|lancer|finance|prix|impression|echantillon|premier|livrais|amenag|exclusif|acquer|produit|distribut","Автор финансирует выпуск или покупку конкретного физического предмета, продукта или оборудования. Назначение описано непосредственно в кампании."),
"physical_venue":(r"galerie|cafe|theatre|librairie|festival|soiree|fete|boutique|salle|restaurant|atelier|studio|batiment|centre|parc|rempart|lieu|musee|patrimoine|pharmacie|maison|concert|exposition|arbres?|ecole|montreuil|poissy|activite|mariage|anniversaire|salle de sport|salons? litteraire|art a l.hopital|yoga|choeurs|fete|spectacle|ete|amicale",r"amenage|programme|acheter|achat|renov|projet|budget|local|travaux|terrasse|espace|accessible|centres?|public|sur place|accueil|salle|investiss|materiel|ouvrir|ouverture","Сбор на конкретное физическое место, очное мероприятие или работы по его содержанию. Отдельный авторский абзац подтверждает назначение."),
"social_service":(r"association|solidaire|solidarite|enfants|orphelinat|collecte|ecologie|secours|environnement|ecolog|projet|terre|ferme|jardin|culture|ecole|ranger|resto|restauration|sensibilis|denrees|accompag|communaut|benevol|famill|aider|nature|agricol|solidarity|secours|disaster",r"equipement|install|aliment|denrees|soutien|travaux|achats?|transport|logement|eau|frais|benevol|familles?|atelier|distribution|accompagnement|associa|acquer|depenses|village|materiel|servic","Сбор относится к конкретной реальной благотворительной, образовательной или природоохранной деятельности. Авторский текст даёт предмет расходов или действие."),
"digital_service":(r"logiciel|app|application|web|site|plateforme|plate.forme|num[eé]rique|ia|outil|base de donnees|licence|entretien|depannage|informatique|plate.forme|reseau|d[eé]tourage|depannage",r"dependances|developpe|plateforme|service|frais|interfaces?|software|appli|web|outils?|numerique|code|serveur|mise.en.ligne|services|licence|paiement|soutien|depannage|informatiq|service","Кампания финансирует описанный цифровой сервис или лицензию. Реальная функция сервиса подтверждена авторской карточкой."),
}
def norm(s):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD",s.lower().replace("’","'")) if not unicodedata.combining(c)).split())
specs={}
for row in (p/"candidate-groups.tsv").read_text().splitlines():
    key,natives=row.split("\t")
    for native in natives.split():
        specs.setdefault(int(native),key)
with (p/"creator-manual.tsv").open("w") as out:
    for source in (repo/"batch97/reward-captures.ndjson",repo/"batch98/reward-captures.ndjson"):
        for line in source.open():
            r=json.loads(line)
            i=r["native_id"]
            if i not in specs:continue
            key=specs[i]
            concept,proof,reason=groups[key]
            primary=r["title"]+" "+r["pitch"]
            if not re.search(concept,norm(primary)):
                continue
            paragraphs=[text for x in ("description","description_funding") for text in r["fields"][x]["paragraphs"]]
            match=next((k for k,t in enumerate(paragraphs,1) if len(t)>=38 and re.search(proof,norm(t))),None)
            if match:
                print(i,0,match,key,reason,sep="\t",file=out)
