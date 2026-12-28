"""Resolve specific funding uses from a creator statement and operational corroboration."""
from collections import Counter, defaultdict
from functools import lru_cache
import gzip
import hashlib
import html
import json
from pathlib import Path
import random
import re
import sys

import reconcile
import unicodedata
from urllib.parse import urlsplit

from lxml import html as lxml_html

def plain(value):
    try:
        tree=lxml_html.fragment_fromstring(value or "",create_parent="div")
        for item in tree.xpath(".//script|.//style|.//iframe"):
            item.drop_tree()
        for img in tree.xpath(".//img[@alt]"):
            label=img.get("alt","")
            if 10<=len(label)<=180:
                img.tail=f" {label} "+(img.tail or "")
        value=tree.text_content()
    except (ValueError,TypeError):
        value=html.unescape(value or "")
    text=unicodedata.normalize("NFKC", value).casefold().replace("’","'")
    return " ".join(re.sub(r"https?://[^\s]+"," ",text).split())

def rx(expression):
    return re.compile(r"(?<!\w)(?:"+expression+r")(?!\w)", re.I)

RISK=rx(
    r"(?:jeu[x]?|game|games?) de r[oô]le|role[ -]?playing|role[ -]?play\w*|table[ -]?top|ttrpg|rpg\b|"
    r"jeu[x]? (?:de soci[ée]t[ée]|de cartes|de plateau|vid[ée]o|narratif|immersif|interactif)|"
    r"(?:board|card|miniatures?|computer|video) games?|gm tools?|game masters?|murder party|escape game|"
    r"dungeons? (?:&|and) dragons|pathfinder|osr\b|gamebook|livre dont vous [êe]tes le h[ée]ros|"
    r"hexcrawl\w*|hex[ -]?(?:map|grid|tiles?)\b|carte (?:du monde|r[ée]gionale|hexagonale)|"
    r"regional maps?|world maps?|cartograph\w*|g[ée]n[ée]rat\w* de (?:terrain|cartes|mondes)|"
    r"(?:plateau|r[èe]gles?) (?:du |de )jeu|aventure [àa] jouer|jeu[x]? [àa] imprimer|"
    r"настольн\w* игр\w*|игр\w* настольн\w*|настолк\w*|ролев\w* (?:настольн\w* )?игр\w*|"
    r"гекс\w*|игровые карт\w*|правил\w* игр\w*|карта (?:ми[рp]а|региона)|"
    r"сценар\w* (?:для |настольн\w* )?игр\w*|лудотек\w*|игротек\w*|"
    r"игров\w* (?:поле|механик\w*|процесс\w*)|рол[её]в\w* систем\w*|дополнени\w* игры|по вселенной игр\w*|"
    r"видеоигр\w*|компьютерн\w* игр\w*|карточн\w* игр\w*|игроизда\w*|"
    r"интерактивн\w* (?:роман\w*|книг\w*|рассказ\w*|приложени\w*|игр\w*)"
)
FRENCH_ANCHORED=rx(
    r"la collecte|(?:cette|la|notre) campagne|ce financement|[àa] quoi servira|"
    r"le budget|l'objectif|vos (?:dons|contributions)|vos pr[ée]commandes|"
    r"vous (?:achetez|recevrez|soutenez)|gr[âa]ce [àa] vous|pour financer|financ\w*|"
    r"mat[ée]riel|mise en production|impress\w*|production"
)
RUSSIAN_ANCHORED=rx(
    r"собир\w*|сбор\w*|средств\w*|сумм\w*|бюджет\w*|"
    r"деньг\w*|финанс\w*|запуск\w*|производств\w*|нам необходим\w*|"
    r"помо(г|ч|щ)\w*|поддерж\w*|спонсор\w*|вы получит\w*|макет\w*"
)

# Explicit type, main activity, and independent specification.
FR={
    "food_production_or_shop": (
        r"boulangerie|p[âa]tisserie|[ée]picerie|restaurant|food[ -]truck|fromagerie|brasserie artisanale|traiteur|salon de th[ée]",
        r"ouvrir|ouverture|installer|production|fabriqu\w*|cuisin\w*|pr[ée]par\w*|local|laboratoire|page menu",
        r"four (?:[àa]|professionnel)|chambre froide|hotte|plaque de cuisson|vitri(?:ne|nes)|ingr[ée]dients?|"
        r"bouteilles?|r[ée]frig[ée]rat\w*|kilogrammes?|farine|d[ée]gustation|livraisons?|plans de travail|"
        r"gammes? de (?:pains?|bi[èe]res?|produits|p[âa]tiss\w*)"
    ),
    "farms_and_horticulture": (
        r"mara[îi]ch\w*|ferme|micro[ -]ferme|verger|p[ée]pini[èe]re|potager|apiculture|ruches|[ée]levage|poulailler",
        r"cultiv\w*|plant\w*|sem\w*|r[ée]nov\w*|r[ée]colt\w*|install\w*|am[ée]nag\w*|nourrir",
        r"serres?|plantules?|semences?|semis|tunnels? de culture|irrigation|palissage|arrosoir|"
        r"terrain agricole|agriculture biologique|potager collectif|abreuvoir|poulailler|cl[ôo]ture|miel|f[ûu]ts? de ch[êe]ne"
    ),
    "premises_for_animal_welfare": (
        r"refuge|sanctuaire|association de protection animale|pension (?:canine|f[ée]line)|"
        r"centre de soins (?:pour|aux)",
        r"animaux|chiens?|chats?|[ée]quid\w*|chevaux|lapins?|oiseaux|v[ée]t[ée]rinair\w*",
        r"st[ée]rilis\w*|adop\w*|nourrir|soins v[ée]t[ée]rinaires|op[ée]ration|vaccin\w*|box|niche|enclos|fourrage|"
        r"sable liti[èe]re|cl[ôo]ture|pansements?"
    ),
    "fixed_film_production": (
        r"court[ -]?m[ée]trage|long[ -]?m[ée]trage|film documentaire|documentaire|film d.animation|film de fiction|s[ée]rie documentaire|web[ -]?s[ée]rie",
        r"tournage|metteur en sc[èe]ne|cam[ée]ra|actrices?|prise de son|chef op[ée]rateur|"
        r"directeur (?:artistique|de la photographie)|acteurs?|r[ée]alisat\w*",
        r"[ée]talonnage|technicien\w*|monteur|montage|projection|post[ -]production|"
        r"locations? de (?:salle|cam[ée]ra)|diffusion du film|inscription aux festivals|avant[ -]premi[èe]re|rushes"
    ),
    "fixed_album_production": (
        r"(?:premier|deuxi[èe]me|nouveau|nouvel|prochain) (?:album|ep\b|disque)|album|ep de (?:musique|chansons)|disque vinyle|"
        r"disque de (?:chansons|jazz)|album solo|album de musique",
        r"enregistr\w*|studio|musiciens?|sortie de l.album|enregistrement du disque",
        r"mixage|mastering|pressage|ing[ée]nieur du son|masteris\w*|chansons?|"
        r"tirage des disques|vinyles?|pochette (?:de l.album|du disque)|d[ée]dicace du cd"
    ),
    "specific_stage_event": (
        r"spectacle|th[ée][âa]tre|cirque|festival|concerts?|vernissage|exposition|ch[œo]ur|"
        r"com[ée]die musicale|op[ée]ra",
        r"programmation|r[ée]p[ée]tition|exposer|besoins techniques|organiz\w*|organis\w*|repr[ée]sentations?|spectateurs?",
        r"billet\w*|billetterie|spectateurs?|cimaises?|sonorisation|[ée]clairag\w*|"
        r"accrochage|location (?:de |du |d.)(?:la )?salle|r[ée]gie|cachets? des artistes|costumes|"
        r"r[ée]servation de places|une place pour le spectacle"
    ),
    "reading_edition": (
        r"bande dessin[ée]e|manga|roman graphique|roman historique|roman jeunesse|roman de science[ -]fiction|"
        r"roman policier|recueil|livre de cuisine|livre de recettes|livre scolaire|livre pour enfants|livre illustr[ée]|"
        r"revue culturelle|livre photo|calendrier illustr[ée]",
        r"impression|illustr\w*|lecteur\w*|[ée]dit\w*|manuscrit|publi\w*",
        r"nombre de pages|\d+ pages|format (?:papier|livre)|exemplaires?|broch[ée]|couverture|"
        r"papier (?:mat|[ée]pais|recycl[ée])|frais d.impression|mise en page|d[ée]dic\w*|typograph\w*|livre num[ée]rique|isbn"
    ),
    "real_world_sports_event": (
        r"marathon|triathlon|trail|raid (?:sportif|humanitaire)|troph[ée]e|volley[ -]ball|basket[ -]ball|"
        r"rallye|comp[ée]tition sportive|championnat|voile olympique",
        r"entra[îi]nement|kilom[èe]tr\w*|d[ée]part|[ée]preuves?|participants?|participer|course|cou[rr]\w*",
        r"dossards?|inscription (?:au|[àa] la)|ravitaillement|chronom[èe]tr\w*|"
        r"licence sportive|club (?:sportif|de sport)|[ée]quipe (?:nationale|sportive)|frais (?:d.inscription|de transport)"
    ),
}

RU={
    "food_or_farm_equipment": (
        r"пекарн\w*|кондитерск\w*|сыроварн\w*|сельхоз\w*|(?:семейн\w*|козья|овощн\w*|молочн\w*) ферм\w*|кафе|пельменн\w*|пиццери\w*|"
        r"ресторан\w*|продуктов\w* магазин\w*|виноградник\w*|пасек\w*|перепел\w*",
        r"оборудован\w*|организ\w*|закуп\w*|производ\w*|выращ\w*|откры\w*|готов\w*|"
        r"ремонт\w* помещени\w*|прода\w*|урожа\w*|изготовлен\w*",
        r"переработ\w* сыр\w*|рецептур\w*|производствен\w* цех\w*|пек\w*|"
        r"коров\w*|коз\w*|хлеб\w*|тест\w*|упаков\w*|поставщик\w*|виноград\w*|"
        r"овощ\w*|масл\w*|молок\w*|теплиц\w*|холодильник\w*|ингредиент\w*|"
        r"пищев\w*|оборудовани\w* для|меню|развед\w*"
    ),
    "charity_animal_or_child_services": (
        r"благотворительн\w* (?:фонд\w*|организаци\w*)|приют\w* для (?:собак\w*|кош\w*|животн\w*)|"
        r"детск\w* дом\w*|реабилитационн\w* центр\w*|общественн\w* благотворительн\w*",
        r"волонт[её]р\w*|подопечн\w*|воспитанник\w*|призре\w*|нужд\w*|"
        r"опек\w*|социализаци\w*|детск\w* реабилитац\w*",
        r"лечени\w*|медицин\w*|реабилитац\w*|заняти\w*|учебн\w*|"
        r"ветеринар\w*|стерилиз\w*|корм\w*|игруш\w*|круж\w*|"
        r"инвентар\w*|оснаст\w*|оплат\w*|приобрет\w*|выезд\w*"
    ),
    "linear_screen_recording": (
        r"короткометраж\w*|полнометраж\w*|документальн\w* фильм\w*|фильм\w*|мультфильм\w*|"
        r"х[\\/]ф|web[ -]сериал\w*|веб[ -]сериал\w*",
        r"съем\w*|сним\w*|режисс\w*|анимац\w*|продюсер\w*|оператор\w*|акт[её]р\w*",
        r"кинопоказ\w*|монтаж\w*|кинофестивал\w*|постпродак\w*|грим\w*|декораци\w*|"
        r"съемочн\w* групп\w*|звукооператор\w*|прокат\w*|камер\w*|грим\w*|"
        r"просмотр\w* фильм\w*|купить билет\w*|законч\w* съем\w*"
    ),
    "fixed_book_or_periodical": (
        r"книг\w*|сборник\w* (?:стих\w*|рассказ\w*|поэзи\w*|интервью)|литературн\w* журнал\w*|"
        r"альманах\w*|роман\w*|фотокниг\w*|комикс\w*|печатн\w* альбом\w*",
        r"издани\w*|печат\w*|писател\w*|читател\w*|лекци\w*|рукопис\w*|"
        r"напечат\w*|художник\w*|иллюстрац\w*|издательств\w*",
        r"типограф\w*|тираж\w*|книжн\w* магазин\w*|перепл[её]т\w*|обложк\w*|"
        r"\d+ страниц\w*|isbn|бумажн\w* (?:копи|книг|вариант|издани)\w*|экземпляр\w*|книжн\w* сер\w*"
    ),
    "fixed_recording": (
        r"(?:перв\w*|нов\w*|дебютн\w*|втор\w*) альбом\w*|музыкальн\w* альбом\w*|диск\w*|"
        r"клип\w*|песен\w*|сингл\w*",
        r"звукозапис\w*|студи\w*|музыкант\w*|песн\w*|исполнител\w*|запис\w* альбом\w*",
        r"сведени\w*|мастеринг\w*|звукорежисс\w*|аранжиров\w*|тираж\w*|"
        r"обложк\w*|оплат\w* студи\w*|песн\w*|track\w*|съ[её]м\w* клип\w*"
    ),
    "physical_construction_or_restoration": (
        r"строительств\w*|реставраци\w*|восстановлени\w*|реконструкци\w*|ремонт\w*",
        r"помещени\w*|жил\w* дом\w*|кровл\w*|храм\w*|детск\w* площадк\w*|газон\w*|"
        r"спортивн\w* (?:зал\w*|площадк\w*)|сельск\w* клуб\w*|электропроводк\w*|"
        r"вентиляци\w*|сануз\w*|площадь помещени\w*|ленточн\w* фундамент\w*",
        r"смет\w*|закуп\w*|кирпич\w*|бетон\w*|чертеж\w*|аренд\w*|дос\w*|"
        r"строительн\w* материал\w*|материал\w* для|фундамент\w*|бригада|\d+\s*(?:кв\b|м²)"
    ),
    "physical_merchandise_or_clothing": (
        r"серьг\w*|украшени\w*|брелок\w*|кошел[её]к\w*|футболк\w*|"
        r"куртк\w*|рубашк\w*|нос[окк]\w*|юбк\w*|швейн\w* мастерск\w*|"
        r"детск\w* одежды|керамическ\w* посуд\w*|чехл\w* для смартфон\w*",
        r"изготов\w*|тираж\w*|пошив\w*|производ\w*|швей\w*|коллекци\w*|"
        r"печат\w*|бисер\w*|натуральн\w* кож\w*|ручн\w* работ\w*",
        r"ткан\w*|партия\w*|упаков\w*|принт\w*|чехл\w*|размер\w*|"
        r"серебр\w*|золот\w*|хлоп\w*|картон\w*|вышив\w*|гравиров\w*|мастерск\w*|"
        r"эскиз\w*|сертификат\w*|обработк\w*|доставк\w*"
    ),
}
RULES={lang:{name:tuple(map(rx,terms)) for name,terms in families.items()} for lang,families in (("fr",FR),("ru",RU))}
AMBIGUOUS=rx(r"accessoire de jeu|plans? de campagne|univers [àa] explorer|jeu pour les joueurs|miniature de jeu|"
             r"картограф\w*|самостоятельн\w* игр\w*|игра про путешестви\w*|походов и настольн\w*|майнинг\w*|майнинг-ферм\w*|"
             r"комплект для игротек\w*|ролев\w*|дополнени\w* к игр\w*")

def surrounding(match,radius=58):
    return match.string[max(0,match.start()-radius):match.end()+radius]

def classify(lead,body,budget,lang):
    text=lead+" "+body+" "+budget
    text=re.sub(r"(?:dans|en|sur|tout|de) l.hexagone"," ",text)
    if RISK.search(text) or AMBIGUOUS.search(text):
        return None,"target_or_mixed_signal"
    intent=FRENCH_ANCHORED if lang=="fr" else RUSSIAN_ANCHORED
    if len(body)<350 or not (funding:=intent.search(budget or body)):
        return None,"missing_concrete_original_funding_intent"
    kinds=[]
    for name,(offer,operation,proof) in RULES[lang].items():
        if not (a:=offer.search(lead+" "+body[:520])) or not (b:=operation.search(budget+" "+body)):
            continue
        hits=[m for m in proof.finditer(budget+" "+body) if m.group()!=b.group()]
        if not hits:
            continue
        independent={m.group() for m in hits if m.group() not in {a.group(),b.group()}}
        if len(independent)<2:
            continue
        # The standalone purpose is either confirmed by its own budget or twice in the creator explanation.
        proof_of_purpose=None
        if budget and any(proof.search(budget) and matcher.search(budget) for matcher in (offer,operation)):
            proof_of_purpose=(offer.search(budget) or operation.search(budget))
        else:
            for fund in intent.finditer(body):
                passage=body[max(fund.start()-110,0):fund.end()+155]
                proof_of_purpose=offer.search(passage)
                if proof_of_purpose and (operation.search(passage) or offer.search(lead)):
                    funding=fund
                    break
                proof_of_purpose=None
        if not proof_of_purpose:
            continue
        kinds.append((name,(a,b,hits[0],funding,proof_of_purpose)))
    if len(kinds)!=1:
        return None,"conflicting_or_insufficient_purpose"
    name,terms=kinds[0]
    return {"rule":"original_primary_use_"+name,
            "matched_terms":[item.group() for item in terms],
            "witnesses":[surrounding(item) for item in terms]},None


# Sources are retained copies of the original platform response bodies.
FRAMES = {
    "Ulule": (
        ("next13/next12-pending.ndjson",
         "agent-work/research/crowdfunding/project-throughput/2026-12-27-162736-crowdfunding-70-text/summary.json"),
        ("next10/analysis-source.ndjson",
         "agent-work/research/crowdfunding/project-throughput/2026-12-27-153712-crowdfunding-70/retrieval-summary.json"),
    ),
    "Boomstarter": tuple(
        (name+"/boom-native-holds-full.ndjson",
         json.loads((Path("batch70")/name/"summary.json").read_text())["checkpoint_ref"].rsplit("/",1)[0]+"/native-archive-cursor.json")
        for name in ("next48","next49","next50")
    ),
}
OUTCOMES = {"Ulule":"ulule-original-budget-items-decisions.ndjson",
            "Boomstarter":"boomstarter-concrete-offer-decisions.ndjson"}
IGNORED_IDS = {
    "Ulule": {29764,61754},  # The exhibition is bundled with collectible minifigures.
    "Boomstarter": {113036,163821,70104,53298,126020,27057},
}
BOOM_CENSUS_FOLDERS = ("next48", "next49", "next50")

def boomstarter_census():
    memberships = defaultdict(set)
    sources = []
    for name in BOOM_CENSUS_FOLDERS:
        folder = Path("batch70")/name
        ref = read(folder/"summary.json")["checkpoint_ref"].rsplit("/",1)[0]
        for path in sorted(folder.glob("disjoint-below-goal-launches-*.ndjson.gz")):
            sources.append(ref+"/"+path.name)
            with gzip.open(path,"rt") as file:
                for row in map(json.loads,file):
                    memberships[row["native_id"]].add(row["canonical_url"])
    return memberships,sources

DIGEST = re.compile(r"[0-9a-f]{64}")
ULULE_PATH = re.compile(r"/[a-zA-Z0-9_%.-]+/?")
BOOM_PATH = re.compile(r"/projects/[a-zA-Z0-9_%.-]+/[a-zA-Z0-9_%.-]+/?")

def read(path):
    return json.loads(path.read_text())

def write_records(path, rows):
    path.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows))

@lru_cache(maxsize=32)
def ulule_native_listing(path):
    if not path or not re.fullmatch(r"agent-work/research/crowdfunding/project-throughput/[a-zA-Z0-9._/-]+\.json\.gz",path):
        return {}
    if ".." in Path(path).parts:
        return {}
    local=Path("batch70/repo")/path
    if not local.is_file():
        return {}
    with gzip.open(local,"rt") as file:
        return {(page["meta"]["offset"], project["id"]):(project.get("absolute_url"),project.get("date_start"))
                for page in json.load(file) for project in page["projects"]}

def valid_source(platform, row):
    canon = urlsplit(row.get("canonical_url") or "")
    if canon.query or canon.fragment or canon.username or canon.scheme not in {"https","http"}:
        return False
    if platform=="Ulule":
        return (row.get("status")=="retrieved" and
                bool(re.fullmatch(r"20(?:1[0-9]|2[0-6])-\d\d-\d\dT.*", row.get("launch_utc","")))
                and row["launch_utc"] < "2026-12-04"
                and canon.hostname in {"www.ulule.com","ulule.com","fr.ulule.com"}
                and ULULE_PATH.fullmatch(canon.path)
                and row.get("source_url")==f"https://api.ulule.com/v1/projects/{row['native_id']}"
                and DIGEST.fullmatch(row.get("body_hash","")))
    capture = row.get("capture","")
    archive = urlsplit(row.get("archive_url") or "")
    return (row.get("status")=="ready_to_review" and bool(row.get("positive_launch_witness"))
            and canon.hostname in {"boomstarter.ru","www.boomstarter.ru"}
            and BOOM_PATH.fullmatch(canon.path)
            and re.fullmatch(r"20(?:1[2-9]|2[0-6])\d{10}",capture)
            and capture < "20261204"
            and archive.hostname == "web.archive.org"
            and not archive.query and not archive.fragment and not archive.username
            and archive.path.startswith(f"/web/{capture}id_/")
            and DIGEST.fullmatch(row.get("source_sha256","")))

def full_title(row):
    return plain(row["title"]+" "+(row.get("pitch") or ""))

def run(root, previous, preview=False):
    repo=Path("batch70/repo")
    _, prior=reconcile.replay(repo, previous)
    census,census_refs=boomstarter_census()
    sources={}
    pending={}
    reviews={}
    ranked_signals=re.compile(r"hex[ -]?(?:crawl|grid|map)|hexag[oô]n|гекс|картограф|regional.map|карта (?:мира|региона)",re.I)
    for platform,frames in FRAMES.items():
        seen=defaultdict(list)
        route_ids=defaultdict(set)
        all_stats=Counter()
        frame_audits=[]
        for source,source_ref in frames:
            digest=hashlib.sha256()
            count=0
            with (Path("batch70")/source).open("rb") as file:
                for index,line in enumerate(file,1):
                    digest.update(line)
                    row=json.loads(line)
                    count+=1
                    all_stats["input_rows"]+=1
                    native=row.get("native_id")
                    if not isinstance(native,int) or native<=0:
                        all_stats["invalid_identity_rows"]+=1
                        continue
                    route=reconcile.route((platform,native),row.get("canonical_url") or "")
                    if route[1]:
                        route_ids[route].add(native)
                    seen[native].append((index,row,route,source,source_ref))
            frame_audits.append({"frame_ref":source_ref,"retained_filename":Path(source).name,
                                 "frame_rows":count,"frame_sha256":digest.hexdigest()})
        by_rule=Counter()
        excluded=[]
        held=[]
        for native,versions in seen.items():
            all_stats["distinct_input_ids"]+=1
            if (platform,native) in prior:
                all_stats["already_credited_ids"]+=1
                continue
            index,row,route,source,source_ref=max(versions,key=lambda v:(
                bool(valid_source(platform,v[1])), len(v[1].get("campaign_description") or v[1].get("story") or "")
            ))
            key=dict(platform=platform,native_id=native,source_frame_row=index,source_frame_ref=source_ref,canonical_url=row.get("canonical_url"))
            if len({v[2] for v in versions})!=1 or len(route_ids.get(route,()))!=1:
                held.append({**key,"reason":"unverified_native_route_alias_or_conflict"})
                continue
            if not valid_source(platform,row):
                held.append({**key,"reason":"insufficient_original_launch_or_source_provenance"})
                continue
            if platform=="Ulule":
                body=plain(row.get("campaign_description"))
                budget=plain(row.get("campaign_uses"))
            else:
                body=plain(row.get("story"))
                budget=""
            lead=full_title(row)
            result,reason=classify(lead,body,budget,"fr" if platform=="Ulule" else "ru")
            if native in IGNORED_IDS[platform]:
                result,reason=None,"held_after_context_review"
            if result and result["rule"].endswith("food_or_farm_equipment") and re.search(r"книг|приложени",lead):
                result,reason=None,"funded_object_differs_from_operational_topic"
            if not result:
                held.append({**key,"reason":reason,
                             **({"regional_text_review_needed":True} if ranked_signals.search(lead+" "+body+" "+budget) and reason=="target_or_mixed_signal" else {})})
                continue
            if platform=="Ulule" and ulule_native_listing(row.get("archive")).get((row.get("offset"),native)) != (
                    row["canonical_url"],row["launch_utc"]):
                held.append({**key,"reason":"exact_named_known_population_membership_requires_reconciliation"})
                continue
            if platform=="Boomstarter" and census.get(native)!={row["canonical_url"]}:
                held.append({**key,"reason":"exact_named_known_population_membership_requires_reconciliation"})
                continue
            provenance={k:row[k] for k in ("title","launch_utc","source_url","source_fields","body_hash","archive","offset",
                        "archive_url","source_sha256","positive_launch_witness","capture","timer_text","index_source") if k in row}
            if platform=="Boomstarter":
                provenance.update(launch_period_lower_bound="2012",launch_period_upper_bound=row["capture"][:8],
                                  launch_period_basis="Public launch evidence on the original platform page dated by its archived capture.")
            verdict={**key,**provenance,"source_frame_ref":source_ref,"rule":result["rule"],
                     "source_field_locator":{"headline":["title","pitch"],"creator":["description_fr","description_funding_fr"]
                                                if platform=="Ulule" else ["original_campaign_story"]},
                     "normalized_text_sha256":hashlib.sha256((lead+"\n"+body+"\n"+budget).encode()).hexdigest(),
                     "matched_terms":result["matched_terms"],
                     "status":"excluded_verified_original_funded_offer"}
            by_rule[result["rule"]]+=1
            excluded.append(verdict)
            if preview:
                reviews.setdefault(result["rule"],[]).append({**verdict,"witnesses":result["witnesses"]})
        for row in held:
            all_stats["held_"+row["reason"]]+=1
        all_stats["term_supported_decisions_before_final_replay"]=len(excluded)
        sources[platform]={"frames":frame_audits,"counts":dict(all_stats),"rules":dict(by_rule)}
        if platform=="Boomstarter":
            sources[platform]["named_population_membership"]={
                "checks":["matching native numeric project ID","same canonical campaign route","prior released terminal-below-goal roster"],
                "named_native_ids":len(census),"source_refs":census_refs,
            }
        pending[platform]=held
        write_records(root/OUTCOMES[platform],excluded)
    write_records(root/"preserved-primary-pending.ndjson",(row for rows in pending.values() for row in rows))
    (root/"stocked-source-audit.json").write_text(json.dumps(sources,ensure_ascii=False,indent=2)+"\n")
    if preview:
        write_records(root/"local-quality-review.ndjson",(row for rows in reviews.values() for row in rows))
    print({k:v["counts"] for k,v in sources.items()})

if __name__=="__main__":
    run(Path(sys.argv[1]),Path(sys.argv[2]),preview="--preview" in sys.argv)
