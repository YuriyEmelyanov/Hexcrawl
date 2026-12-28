"""Resolve specific original campaign purposes from attributed historical tracker records."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import reconcile

ROOT=Path("agent-work/research/crowdfunding/project-throughput")
FORMER_PLANETA=ROOT/"planeta-charity-2012-2020/planeta-charity.tsv.gz"
FORMER_BOOM=ROOT/"ulule-boomstarter-early-cards/early-platforms-results.json.gz"
PLATFORMS={"Boomstarter","Planeta.ru"}
STARTS={"Boomstarter":"2012-08-21","Planeta.ru":"2012-06-07"}
RISK=re.compile(
    r"(?i)\b(?:игр(?:а|ы|у|е|ой|ами?|овые?|овых|ового)|"
    r"игров(?:ая|ой|ого|ое|ую|ые|ых)|играем|настольн\w*|сеттинг\w*|ролев\w*|"
    r"гекскро\w*|ка(?:р|т)тограф\w*|географическ\w*|гекс\w*|"
    r"карты? (?:мир[аоу]|приключени\w*|регион\w*|гекс\w*|путешестви\w*|местности)|"
    r"правила игры|квест\w*|данжен\w*|кубик\w*|"
    r"стратеги(?:я|ческ\w+)|набор для игры|"
    r"перезапус\w*|повторн\w* (?:сбор|кампани\w*)|"
    r"ранее собирал\w*|возобновл\w* (?:сбор|кампания)|"
    r"tabletop|wargame|ttrpg|hexcrawl|rpg|gamebook|board ?game|hex[- ]?grid|campaign setting)\b")
ACTION=re.compile(
    r"(?i)\b(?:изда\w*|сним\w*|снят\w*|съ[её]м\w*|созда\w*|"
    r"выпус\w*|выпуст\w*|откры\w*|постро\w*|куп\w*|"
    r"делаем|разрабатыва\w*|сдела\w*|напечат\w*|опубликов\w*|"
    r"организ\w*|поддерж\w*|установ\w*|собира\w*|хотим|помог\w*|"
    r"помо\w+|презенту\w*|нов\w*|первых?|перв\w*|"
    r"в производств\w*|производ\w*|серийн\w*|мастерская|реставр\w*)\b")
MARKERS={
    "fixed_fiction_or_nonfiction_print": (
        r"\b(?:роман[аеуы]?|повест\w+|сборник стих\w+|книг\w* (?:о |для |рецепт\w*|стих\w*|воспоминани\w*|сказ\w*)|"
        r"комикс\w*|фотоальбом\w*|альбом (?:фото|иллюстрац)\w*)\b",
        r"\b(?:страниц\w*|печат\w*|тираж\w*|изда\w*|иллюстрац\w*|энциклопеди\w*|автобиограф\w*|ISBN|облож\w*|иллюстр\w*|читател\w*|томов?|мемуар\w*)\b",
        True),
    "film_or_animation_production": (
        r"\b(?:документальн\w* фильм\w*|художественн\w* фильм\w*|короткометраж\w*|кинокартин\w*|"
        r"мультфильм\w*|анимацион\w* сериал\w*|музыкальн\w* (?:видео)?клип\w*)\b",
        r"\b(?:снима\w*|съ[её]м\w*|снят\w*|режисс\w*|сериал\w*|озвуч\w*|монтаж\w*|экранизац\w*|оператор\w*|кадр\w*|акт[её]р\w*)\b",
        True),
    "physical_music_release": (
        r"\b(?:музыкальн\w* альбом\w*|(?:нов\w*|дебютн\w*|перв\w*) альбом\w*|"
        r"альбом\w* (?:групп\w*|пес\w*)|винил\w* пластин\w*|музыкальн\w* диск\w*|альбом\w* на (?:cd|винил\w*))\b",
        r"\b(?:звукозапис\w*|музыкант\w*|студи\w*|диск\w*|cd|винил\w*|песн\w*|трек\w*|запис\w*|сведени\w*|аранжиров\w*)\b",
        True),
    "live_performance_or_exhibition": (
        r"\b(?:театральн\w* постанов\w*|сценическ\w* постанов\w*|кукольн\w* спектакл\w*|"
        r"спектакл\w* (?:для |по )|фотовыстав\w*|выставк\w* фотограф\w*|"
        r"музыкальн\w* фестиваль|фестивал\w* (?:музык\w+|танц\w+)|благотворительн\w* концерт\w*)",
        r"\b(?:прем[ьи]ер\w*|репетиц\w*|сцен[ауеой]|костюм\w*|реквизит\w*|зрител\w*|акт[её]р\w*|выступ\w*|театр\w*|исполнител\w*|фотограф\w*|галере\w*|фотографи\w*)\b",
        True),
    "real_world_clinic_care": (
        r"\b(?:лечени\w* рак\w*|протез\w*|медицинск\w* реабилитац\w*|хирургическ\w* операц\w*|"
        r"реабилитаци\w* (?:реб[её]нк\w*|после)|детск\w* хоспис\w*|ветеринарн\w* помощ\w*|"
        r"стерилизаци\w* бездомн\w*)\b",
        r"\b(?:болезн\w*|боле\w*|реб[её]н\w*|детск\w*|пациент\w*|клиник\w*|операц\w*|"
        r"диагноз\w*|медицин\w*|больниц\w*|ветеринар\w*|собак\w*|кош\w*|спас\w*)\b",
        False),
    "real_building_or_nonprofit_facility": (
        r"\b(?:ремонт\w* (?:вход\w*|помещ\w*|здани\w*|кры\w*|кровл\w*)|"
        r"реставраци\w* (?:музе\w*|храм\w*|двор\w*|церк\w*|усадьб\w*)|"
        r"приют\w* (?:для (?:животн\w+|собак\w*|кош\w*|бездомн\w+))|"
        r"модернизаци\w* (?:вход\w+|экспозиц\w*|помещ\w+)|"
        r"строительств\w* (?:приют\w*|площадк\w*|храм\w*|церк\w*|детс\w* с[ао]д\w*))\b",
        r"\b(?:ремонт\w*|строй\w*|здани\w*|выстав\w*|помещени\w*|музе\w*|"
        r"оборуд\w*|волонт[её]р\w*|бездомн\w*|животн\w*|ветеринар\w*|жители|детям)\b",
        False),
    "specific_food_or_drink": (
        r"\b(?:шоколад\w*|пекарн\w*|кофейн\w*|сыроварн\w*|лимонад\w*|"
        r"кондитерск\w*|пивовар\w*|фермерск\w* сыр\w*|сух\w* напит\w*|"
        r"морожен\w*|овощ\w* ферм\w*|пищев\w* продукт\w*)\b",
        r"\b(?:готов\w*|рецепт\w*|состав\w*|упаков\w*|гастроном\w*|дегустац\w*|"
        r"напит\w*|пищ\w*|питани\w*|ферм\w*|печ\w*|прода\w*|ингредиент\w*|"
        r"достав\w*|варим|ресторан\w*|производ\w*|вкус\w*)\b",
        False),
    "specific_consumer_hardware": (
        r"\b(?:wi[- ]?fi радиопри[её]мник\w*|светодиодн\w* светильник\w*|"
        r"радиоуправляем\w* дрон\w*|зарядн\w* устройств\w*|"
        r"портативн\w* аккумулятор\w*|"
        r"чехол\w* для (?:телефон\w*|ноутбук\w*|фотоаппарат\w*)|"
        r"чердачн\w* лестниц\w*|винтов\w* лестниц\w*|модульн\w* лестниц\w*|"
        r"велосипед\w*|велосипедн\w* фонар\w*|электросамокат\w*|"
        r"солнечн\w* батаре\w*|компрессионн\w* одежд\w*)\b",
        r"\b(?:корпус\w*|сбор\w*|устройств\w*|изготов\w*|производ\w*|"
        r"дерев\w*|металл\w*|механизм\w*|помещен\w*|встроен\w*|"
        r"складн\w*|модификац\w*|дюйм\w*|складыв\w*|"
        r"пита\w*|цена|алюмини\w*|ёмкост\w*|емкост\w*|ёмкость|usb|wi[- ]?fi)\b",
        False),
    "ordinary_body_product_or_textile": (
        r"\b(?:мыло|косметик\w*|кожан\w* сумк\w*|льнян\w* одежд\w*|футболк\w*|"
        r"одежд\w* для (?:дет\w*|беремен\w*|спор\w*)|носк\w*|повседневн\w* обув\w*)\b",
        r"\b(?:мыл\w*|мыловар\w*|натурал\w*|кож[аиесй]|хлоп\w*|текстил\w*|"
        r"швей\w*|сдела\w*|шерст\w*|ткан\w*|мо[ею]т\w*|"
        r"производ\w*|органическ\w*|назначени\w*|дизайн\w*|чистот\w*|состав\w*)\b",
        False),
    "real_sports_undertaking": (
        r"\b(?:спортивн\w* соревнован\w*|велогон\w*|авторал\w*|"
        r"турнир\w* по (?:теннис\w*|футбол\w*|баскетбол\w*|дзюдо|самбо|кикбокс\w*)|"
        r"чемпионат\w* по (?:теннис\w*|футбол\w*|баскетбол\w*|дзюдо|самбо|кикбокс\w*)|"
        r"плавательн\w* мараф\w*)\b",
        r"\b(?:спортсмен\w*|трениров\w*|команд\w*|спорт\w*|атлет\w*|приз\w*|"
        r"разряд\w*|автомобил\w*|организац\w*|участи\w*|поезд\w*|матч\w*)\b",
        True),
    "standalone_software_nonplay": (
        r"\b(?:мобильн\w* приложени\w*|android[- ]приложени\w*|ios[- ]приложени\w*|"
        r"интернет[- ]сервис\w*|программ\w* для|онлайн[- ]сервис\w*)\b",
        r"\b(?:обмен\w* фото\w*|изучени\w* языков?|поиск\w* работ\w*|"
        r"сервис\w* брони\w*|покупк\w* билет\w*|интернет[- ]магазин\w*|"
        r"уч[её]т\w* (?:личн\w* финанс\w*|расход\w*|трат\w*)|"
        r"достав\w* ед\w*|трекер\w* здоров\w*|измер\w* пульс\w*|"
        r"учебн\w* курс\w*|аудиоурок\w*|переводчик\w*)\b",
        True),
}
MARKERS.update({
    "filmed_fixed_work": (
        r"\b(?:снима\w* фильм\w*|с[ъь][её]м\w* фильма|финансировани\w* фильма|"
        r"фильм\w* (?:о |об |про |посвящ\w*|\d{4} года)|"
        r"(?:наш|свой) фильм|короткометраж\w* фильм\w*|кинофильм\w*|"
        r"завершени\w* к/фильма)\b",
        r"\b(?:кинофестивал\w*|экранизац\w*|сценари\w*|постпродакшн\w*|"
        r"снима\w*|режисс\w*|акт[её]р\w*|оператор\w*|с[ъь][её]м\w*|"
        r"монтаж\w*|студи\w*|киношкол\w*|документ\w*|"
        r"в главных ролях|прем[ьи]ер\w*|экран\w*)\b",
        False),
    "book_for_reading": (
        r"\b(?:изда\w* книг\w*|печат\w* книг\w*|напечат\w* книг\w*|"
        r"напис\w* (?:и изда\w* )?книг\w*|"
        r"детск\w* книг\w*|фотокниг\w*|новая книг[аеиу]|"
        r"книг\w* (?:для реб\w*|об искусств\w*))\b",
        r"\b(?:тираж\w*|печат\w*|читател\w*|страниц\w*|"
        r"рисунк\w*|иллюстрац\w*|литератур\w*|"
        r"литератор\w*|поэт\w*|писател\w*|ISBN|облож\w*|"
        r"типограф\w*|издательств\w*|переиздан\w*|макет книг\w*)\b",
        True),
    "studio_recording": (
        r"\b(?:запись (?:в студии )?(?:нашего |нового |дебютного |первого )?альбом\w*|"
        r"работ\w* над альбом\w*|альбом\w* (?:в запис\w*|с групп\w*)|"
        r"музыкальн\w* (?:сборник\w*|релиз\w*))\b",
        r"\b(?:автор\w* пес\w*|музык\w* групп\w*|студи\w* звукозапис\w*|"
        r"мастеринг\w*|писать песни|звукорежисс\w*|гитар\w*|вокал\w*|"
        r"композиц\w*|трек\w*|диск\w*|сведени\w*|пластинк\w*)\b",
        False),
    "animal_support_actual_product": (
        r"\b(?:корм\w* для (?:животн\w*|собак\w*|кош\w*)|"
        r"оборудован\w* (?:для приют\w*|ветеринар\w* кабин\w*)|"
        r"волонт[её]р\w* приют\w*|стерилизац\w* (?:собак\w*|кош\w*))\b",
        r"\b(?:содержан\w*|ветеринар\w*|уход\w*|лечен\w*|"
        r"подопечн\w*|котят\w*|вольер\w*|приют\w*|волонт[её]р\w*|вакцин\w*)\b",
        False),
})

PATTERNS={k:(re.compile(a,re.I),re.compile(b,re.I),c) for k,(a,b,c) in MARKERS.items()}

def route_id(row):
    path=urlsplit(row["canonical_url"]).path.strip("/")
    raw=path.split("/",1)[1]
    return int(raw) if raw.isdigit() else raw.casefold()

def old_research(repo,prev):
    _, reviewed=reconcile.replay(repo,prev)
    consumed={k for k in reviewed if k[0] in PLATFORMS}
    with gzip.open(repo/FORMER_PLANETA,"rt") as source:
        for line in source:
            ident=line.split("\t",1)[0].casefold()
            consumed.add(("Planeta.ru",int(ident) if ident.isdigit() else ident))
    with gzip.open(repo/FORMER_BOOM,"rt") as source:
        boom=json.load(source)
    early_alias={}
    for row in boom:
        if row.get("platform")!="Boomstarter":
            continue
        if row["verdict"]=="excluded":
            consumed.add(("Boomstarter",row["native_route"].casefold()))
        if row.get("corroborating_image_id"):
            early_alias[row["corroborating_image_id"]]=row["native_route"].casefold()
    return consumed,early_alias

def offer(row):
    title,pitch=(row.get(k,"").strip() for k in ("title","pitch"))
    if len(title)<4 or len(pitch)<36 or not len(set(re.findall(r"\w+",pitch)))>=6:
        return None,"absent_or_too_short_original_offer"
    all_text=f"{title} {pitch}"
    if RISK.search(all_text):
        return None,"possible_tabletop_regional_scope_or_multiple_launch"
    matches=[]
    for rule,(form,details,needs_action) in PATTERNS.items():
        artifact=form.search(title) or form.search(pitch)
        if not artifact:
            continue
        extra=pitch
        if artifact.string==pitch:
            extra=pitch[:artifact.start()]+" "+pitch[artifact.end():]
        feature=details.search(extra)
        if not feature or (needs_action and not ACTION.search(all_text)):
            continue
        matches.append((rule,artifact.group(),feature.group()))
    related={"filmed_fixed_work":"film_or_animation_production",
             "book_for_reading":"fixed_fiction_or_nonfiction_print",
             "studio_recording":"physical_music_release"}
    ids={kind for kind,_,_ in matches}
    normalized_types={related.get(kind,kind) for kind in ids}
    if len(normalized_types)==1:
        kind,product,feature=matches[0]
        return dict(rule="original_attributed_tracker_pitch_"+kind,exact_product=product,corroborating_description=feature),None
    return None,"offer_still_insufficient" if not matches else "multiple_product_forms_need_review"

DECLARED_TITLE = re.compile(
    r"(?i)\b(?:с[ъь][её]мк[аи]\s+(?:(?:художественн\w*|полнометражн\w*|"
    r"короткометражн\w*|документальн\w*)\s+)?(?:фильм\w*|кинокартин\w*|музыкальн\w* (?:видео)?клип\w*)|"
    r"завершени\w* (?:с[ъь][её]мо\w* )?(?:к/фильм\w*|фильм\w*)|"
    r"(?:издани\w*|печать|типографск\w* выпуск) (?:книг\w* (?:стих\w*|сказ\w*|рецепт\w*|воспоминани\w*)|сборник\w* стих\w*|роман\w*|фотоальбом\w*|художественн\w* книг\w*)|"
    r"запись (?:в студии )?(?:(?:дебютн\w*|нов\w*|перв\w*|втор\w*|трет\w*) )?альбом\w*)"
    r'\s*[«"„“:—–-]\s*[A-Za-zА-Яа-яЁё0-9][^\n]{2,}$'
)
CONFIRM_CATEGORY={"Видео","Издания","Музыка","Фотография"}
def declared_listing(row, listings):
    for line in listings:
        title=line["title"]
        if line.get("category") not in CONFIRM_CATEGORY or RISK.search(title):
            continue
        if not (witness:=DECLARED_TITLE.search(title)):
            continue
        supporters=line.get("sponsor_count_text") or ""
        if not re.search(r"[1-9]",supporters) and not re.search(r"[1-9]",row.get("tracker_supporters_display","")):
            continue
        return dict(rule="specific_title_declares_created_work_with_raised_funds",
                    exact_product=witness.group(),corroborating_description=line["category"],
                    category_title_witness=line)
    return None


def write_ndjson(path,rows):
    with path.open("w") as file:
        for row in rows:
            print(json.dumps(row,ensure_ascii=False),file=file)

def verify_observation(row):
    if row["status"]!="card_with_original_campaign_link" or not row.get("launch_in_scope_indicated"):
        return False
    captured=datetime.strptime(row["archive_capture"],"%Y%m%d%H%M%S").date().isoformat()
    if not STARTS[row["platform"]]<=captured<"2026-12-04":
        return False
    positive=re.search(r"[1-9]",row.get("tracker_supporters_display","")+row.get("tracker_money_display",""))
    if positive:
        return True
    # A mere expected deadline/countdown proves no publication when no backers or recorded intake are visible.
    return False

def category_launch(row,listings):
    """Use a positive sponsor count from a separate dated card linked by the exact tracker ID."""
    for listing in listings:
        if not re.search(r"[1-9]",listing.get("sponsor_count_text") or ""):
            continue
        if not re.fullmatch(r"20(?:1[2-9])\d{10}",listing["archive_capture"]):
            continue
        known_title=row.get("title","").strip()
        if len(known_title)>=4:
            normalized=lambda text: re.sub(r"[^\w]+"," ",text.casefold()).strip()
            if normalized(known_title)!=normalized(listing["title"]):
                continue
        at=listing["archive_capture"]
        return dict(archive_capture=at,archive_url=listing["source_ref"],trigger="positive_sponsors_in_exact_tracker_catalog_card",
                    original_tracker_id=row["tracker_id"],sponsors_display=listing["sponsor_count_text"])
    return None


def main(repo, prev, out, paths, category_file=None):
    credited, aliases=old_research(repo,prev)
    categories={} if not category_file else {
        r["tracker_id"]:r["title_records"] for r in map(json.loads,category_file.open())}
    source_rows=[]
    for p in paths:
        for line in p.open():
            try:
                source_rows.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    by_route=defaultdict(list)
    by_tracker=defaultdict(set)
    reason_counts=Counter()
    for row in source_rows:
        if row.get("platform") not in PLATFORMS:
            reason_counts[row["status"]]+=1
            continue
        key=(row["platform"],route_id(row))
        by_route[key].append(row)
        by_tracker[row["tracker_id"]].add(key)
    by_image=defaultdict(set)
    for key,rows in by_route.items():
        for row in rows:
            if key[0]=="Boomstarter" and row.get("platform_media_campaign_id"):
                by_image[row["platform_media_campaign_id"]].add(key)
    conflicted={key for keys in by_tracker.values() if len(keys)>1 for key in keys}
    conflicted.update(key for keys in by_image.values() if len(keys)>1 for key in keys)
    equivalent_text=defaultdict(set)
    for key,rows in by_route.items():
        for row in rows:
            title=re.sub(r"[^\w]+"," ",row.get("title","").casefold()).strip()
            pitch=re.sub(r"[^\w]+"," ",row.get("pitch","").casefold()).strip()
            if len(title)>=10 and len(pitch)>=45:
                equivalent_text[(key[0],title,pitch)].add(key)
    conflicted.update(key for keys in equivalent_text.values() if len(keys)>1 for key in keys)
    holds=[]; accepted={}; observed_sources={}
    for key,rows in by_route.items():
        if key in credited:
            reason_counts["already_credited_original_route"]+=1
            continue
        evidence=next((x for x in rows if verify_observation(x)),None)
        if not evidence:
            evidence=next((s for row in rows
                           if (s:=category_launch(row,categories.get(row["tracker_id"],[])))),None)
        if evidence:
            observed_sources[key]=dict(
                platform=key[0],native_id=key[1],canonical_url=rows[0]["canonical_url"],
                archive_capture=evidence["archive_capture"],archive_url=evidence["archive_url"],
                positive_supporters=evidence.get("tracker_supporters_display") or evidence.get("sponsors_display"),
                positive_amount=evidence.get("tracker_money_display"),
                evidence_basis=evidence.get("trigger","observed_contribution_on_exact_tracker_campaign_card"),
                launch_window_only=True,
            )
        reason="original_launch_not_verified"
        if key in conflicted or any(
            row.get("platform_media_campaign_id") in aliases and str(key[1])!=aliases[row["platform_media_campaign_id"]]
            for row in rows if row.get("platform_media_campaign_id")):
            reason="unresolved_native_route_alias"
        elif not evidence:
            pass
        elif any(RISK.search(str(r.get("title",""))+" "+str(r.get("pitch",""))) or
                 any(RISK.search(x["title"]) for x in categories.get(r["tracker_id"],[]))
                 for r in rows):
            reason="possible_tabletop_regional_scope_or_multiple_launch"
        else:
            for card in rows:
                row=dict(card)
                listings=categories.get(row["tracker_id"],[])
                title_source=None
                if len(row.get("title",""))<4 and listings:
                    title_source=next((x for x in listings if len(x["title"])>=4),None)
                    if title_source:
                        row["title"]=title_source["title"]
                result,reason=offer(row)
                result=result or declared_listing(row,listings)
                if result:
                    if title_source:
                        result.setdefault("category_title_witness",title_source)
                    accepted[key]=dict(row,**result,native_id=key[1],status="excluded_explicit_non_target_offer",
                                       identity_kind="official_campaign_permalink",
                                       observed_launch_by=evidence["archive_capture"],
                                       launch_period_lower_bound=STARTS[key[0]],
                                       launch_period_upper_bound=evidence["archive_capture"][:8],
                                       launch_time_precision="in_scope_interval",
                                       original_launch_evidence_ref=evidence["archive_url"],
                                       original_launch_evidence_kind=evidence.get("trigger","positive_contributions_in_exact_tracker_campaign_card"))
                    break
        if key not in accepted:
            reason_counts[reason]+=1
            first=next((r for r in rows if r.get("title") and r.get("pitch")),rows[0])
            holds.append(dict(native_id=key[1],platform=key[0],tracker_id=first["tracker_id"],canonical_url=first["canonical_url"],
                              title=first.get("title"),reason=reason,source_ref=first["archive_url"]))
    write_ndjson(out/"startmen-provisional-decisions.ndjson",accepted.values())
    write_ndjson(out/"startmen-exact-unresolved.ndjson",holds)
    observations={k:r for k,r in observed_sources.items() if k not in conflicted and
                  not any(row.get("platform_media_campaign_id") in aliases and str(k[1])!=aliases[row["platform_media_campaign_id"]]
                          for row in by_route[k] if row.get("platform_media_campaign_id"))}
    write_ndjson(out/"startmen-observed-in-scope.ndjson",observations.values())
    audit={
        "tracker_attempts":len({r["tracker_id"] for r in source_rows}),
        "original_platform_links":dict(Counter(k[0] for k in by_route)),
        "original_platform_scope_witness_after_historical_replay":dict(Counter(k[0] for k in observations)),
        "provisional_decisions_by_platform":dict(Counter(k[0] for k in accepted)),
        "provisional_decisions_by_rule":dict(Counter(r["rule"] for r in accepted.values())),
        "prior_route_and_native_guards_by_platform":dict(Counter(k[0] for k in credited)),
        "holds":dict(reason_counts),
    }
    (out/"source-screen-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo",type=Path);cli.add_argument("prev",type=Path);cli.add_argument("out",type=Path)
    cli.add_argument("sources",nargs="+",type=Path)
    cli.add_argument("--categories",type=Path)
    opt=cli.parse_args()
    main(opt.repo,opt.prev,opt.out,opt.sources,opt.categories)
