"""Resolve Boomstarter original creator offers with a corroborating commitment."""
import re
import unicodedata


def rx(terms):
    return re.compile(r"\b(?:" + terms + r")\b", re.I)


def norm(value):
    return " ".join(unicodedata.normalize("NFKC", value or "").replace("ё", "е").replace("Ё", "Е").split())


SCOPE = rx(
    r"гекс\w*|hex\w*|карта (?:мира|региона|местности)|"
    r"созда\w* карт\w*|генера\w* карт\w*|картограф\w*|"
    r"ролев\w* (?:настольн\w* )?игр\w*|настольн\w* игр\w*|"
    r"созда\w* мир\w*|игров\w* вселенн\w*|"
    r"игров\w* движ\w*|сюжетн\w* модул\w*|ведущ\w* игр\w*|"
    r"игров\w* пол\w*|игров\w* правила?|"
    r"пошагов\w* игр\w*|кубик\w*|локаци\w* приключ\w*|"
    r"tabletop|pathfinder|d&d|dnd|hexcrawl|role.?play\w*|rpg|квест\w*|игр\w* с правилами"
)

COMMITMENT = rx(
    r"планиру\w*|цель|будет\w*|будут\w*|помог\w*|необход\w*|нуж\w*|смож\w*|"
    r"хочу|хотим|собира\w*|средств\w*|финанс\w*|"
    r"запуст\w*|выпуст\w*|оплат\w*|сним\w*|запис\w*|поддерж\w*|опублику\w*"
)

RULES = (
    ("scheduled_performance_at_named_location",
     r"концерт\w*|спектакл\w*|фестиваль\w*|гастрол\w*|фотовыстав\w*|танцевальн\w* шоу",
     r"сцен\w*|театрал\w*|зрител\w*|билет\w*|зрительск\w* зал\w*|костюм\w*",
     r"репетиц\w*|аренд\w* зал\w*|аренд\w* площадк\w*|"
     r"сценическ\w* свет\w*|светов\w* оборуд\w*|оплат\w* площадк\w*|"
     r"декораци\w*|расход\w* на организ\w*|"
     r"(?:\d{1,2}|\d{1,2}[-–]\d{1,2}) (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)"),
    ("studio_recording_or_edition",
     r"музыкальн\w* альбом\w*|альбом\w* (?:песен|музык\w*)|песенн\w* альбом\w*|"
     r"(?:выпуск|запись|записать|записываем|издание) (?:моего |нашего |нового |дебютного |первого |второго )+альбом\w*|"
     r"(?:дебютн\w*|музыкальн\w*|нов\w*|второй|первый) альбом\w*|"
     r"запись\w* (?:песн\w*|альбом\w*|сингл\w*|клип\w*)|аудио[ -]диск\w*|видеоклип\w*",
     r"песн\w*|звукозапис\w*|аудио\w*|студи\w* звукозапис\w*|музыкант\w*",
     r"сведени\w*|мастеринг\w*|аренд\w* студи\w*|студи\w* звукозапис\w*|"
     r"тираж\w* диск\w*|печат\w* диск\w*|выпуск\w* сингл\w*|запис\w* вокал\w*|студийн\w* запис\w*"),
    ("specified_film_for_screen",
     r"фильм\w*|кинокартин\w*|короткометраж\w*|документальн\w* кино|"
     r"кинофильм\w*|анимационн\w* фильм\w*|веб[ -]сериал\w*|мультфильм\w*",
     r"режисс\w*|кадр\w*|оператор\w*|кинопоказ\w*|съемочн\w* групп\w*",
     r"постпродак\w*|звукомонтаж\w*|монтаж\w* фильма|цветокорр\w*|"
     r"оплат\w* съем\w*|аренд\w* съемочн\w*|прокат\w* оборудован\w*|"
     r"съемочн\w* групп\w*|съемк\w* на локаци\w*|гонорар\w* актер\w*"),
    ("fixed_print_or_documentary_edition",
     r"сборник\w* (?:стих\w*|поэм\w*|эссе|рассказ\w*|рецепт\w*)|"
     r"книг\w* (?:стих\w*|детск\w* сказ\w*|воспоминани\w*|рецепт\w*)|"
     r"фотокниг\w*|косплей[ -]календар\w*|настенн\w* календар\w*|"
     r"издани\w* (?:нового |первого |новой |второго )*(?:роман\w*|книг\w*|альманах\w*|повест\w*|сборник\w*)|"
     r"печат\w* (?:новой |первой |этой )?(?:книг\w*|сборник\w*|фотоальбом\w*)",
     r"тексты|публикац\w*|читател\w*|автор\w*|страниц\w*|книг\w*|съемк\w*",
     r"тираж\w*|типограф\w*|верстк\w*|корректур\w*|"
     r"предпечатн\w*|обложк\w*|оплат\w* печат\w*|на печат\w*|печат\w* экземпляр\w*"),
    ("contracted_clinic_treatment_or_material_support",
     r"курс\w* реабилитац\w*|операци\w* (?:на |по |для )+|"
     r"сбор\w* на лечени\w*|лечение в (?:клини\w*|больниц\w*)|"
     r"закуп\w* (?:медицинск\w* оборудован\w*|лекарств\w*|коляс\w*|протез\w*)|"
     r"ветеринарн\w* (?:клиник\w*|операц\w*|госпитал\w*)|"
     r"приют\w* для (?:кош\w*|соба\w*|животн\w*)",
     r"врач\w*|клиник\w*|больниц\w*|ветеринар\w*|оплат\w*|"
     r"пациент\w*|питомц\w*|подопечн\w*|волонтер\w*",
     r"стоимост\w* (?:операц\w*|лечени\w*|курс\w*|протез\w*)|"
     r"курс\w* реабилитац\w*|на лечени\w*|закуп\w* корм\w*|"
     r"оплат\w* (?:операц\w*|процедур\w*|ветеринар\w*|клиник\w*)|"
     r"счет\w* (?:из |от )(?:клини\w*|больниц\w*)"),
    ("funded_agricultural_or_ground_work",
     r"посад\w* (?:леса|дерев\w*|сажен\w*)|восстанов\w* лес\w*|"
     r"строительств\w* теплиц\w*|строительств\w* ферм\w*|"
     r"восстанов\w* (?:храм\w*|усадьб\w*|музе\w*)|"
     r"строительств\w* (?:детск\w* |спортивн\w* )?площадк\w*",
     r"сажен\w*|почв\w*|земельн\w* участ\w*|гектар\w*|"
     r"площадк\w*|парк\w*|помещени\w*|фундамент\w*|лес\w*",
     r"закуп\w* (?:сажен\w*|семен\w*|стройматериал\w*)|"
     r"куп\w* (?:сажен\w*|оборудован\w*|материал\w*)|"
     r"высад\w* (?:сажен\w*|дерев\w*)|посад\w* \d+|"
     r"ремонт\w* кровл\w*|залив\w* фундамент\w*|"
     r"покрас\w* фасад\w*|восстанов\w* стен\w*"),
    ("sewn_or_manufactured_clothing",
     r"серия футболок|поши\w* (?:одежд\w*|футбол\w*|плать\w*|курт\w*)|"
     r"коллекци\w* (?:одежд\w*|футбол\w*|плать\w*|бижутер\w*)|"
     r"авторск\w* футбол\w* с принт\w*|дизайнерск\w* сумк\w*",
     r"ткани|трикотаж\w*|хлоп\w*|размер\w*|швей\w*|принт\w*",
     r"тираж\w* футбол\w*|печат\w* принт\w*|"
     r"заказ\w* (?:футбол\w*|ткан\w*)|закуп\w* ткан\w*|"
     r"оплат\w* пошив\w*|индивидуальн\w* размер\w*|себестоим\w*"),
    ("software_with_specific_non_game_workflow",
     r"приложени\w*|мессенджер\w*|онлайн[ -]сервис\w*|интернет[ -]сервис\w*|фотобанк\w*",
     r"разработ\w*|пользовател\w*|обновлени\w*|приложени\w*|"
     r"предзаказ\w*|платформ\w*|тестирован\w*|сервис\w*",
     r"вызов\w* специалист\w*|запис\w* (?:к врачу|в клинику|на прием)|"
     r"трекинг\w* посыл\w*|учет\w* (?:заказ\w*|оплат\w*|расход\w*)|"
     r"скач\w* (?:стоков\w* |лицензионн\w* )?фотограф\w*|"
     r"перевод\w* (?:текст\w*|слов\w*|счето\w*)|"
     r"заказ\w* еды|доставк\w* продукт\w*|"
     r"отправ\w* (?:текстов\w* )?сообщен\w*|видеозвон\w*|"
     r"оплат\w* (?:услуг\w*|заказ\w*|счет\w*)"),
)
RULES = tuple((name,rx(h),rx(s),rx(d)) for name,h,s,d in RULES)


def classify(row):
    title,pitch,story=map(norm,(row["title"],row.get("pitch"),row.get("story")))
    opening=title+" "+pitch
    if row.get("reason")!="offer_still_insufficient" or len(story)<280 or SCOPE.search(opening+" "+story):
        return None
    if not COMMITMENT.search(story):
        return None
    matches=[]
    for rule,subject,anchor,detail in RULES:
        main=subject.search(opening)
        if not main or not anchor.search(story):
            continue
        passage=next((m for m in detail.finditer(story)
                      if COMMITMENT.search(story[max(0,m.start()-165):m.end()+165])),None)
        if not passage:
            continue
        short_subject = subject.search(story[:2600])
        if not short_subject:
            continue
        matches.append((rule,main,short_subject,passage))
    if len(matches)!=1:
        return None
    rule,main,offered,delivery=matches[0]
    return (rule,main.group(),offered.group(),delivery.group())


if __name__=="__main__":
    import json
    from collections import Counter
    from pathlib import Path
    import sys

    rows=map(json.loads,Path(sys.argv[1]).open())
    count=Counter()
    evidence=set(("platform","native_id","canonical_url","archive_url","title","positive_launch_witness",
                  "source_sha256","source_bytes_examined","outcome_evidence","public_state"))
    with Path(sys.argv[2]).open("w") as out:
        for row in rows:
            result=classify(row)
            if result is None:
                continue
            rule,pitch,story,delivery=result
            record={k:row[k] for k in evidence if k in row}
            record.update(rule=rule,creator_header_offer=pitch,original_offer_confirmation=story,
                          original_committed_work=delivery,status="excluded_verified_original_funded_offer")
            print(json.dumps(record,ensure_ascii=False),file=out)
            count[rule]+=1
    print(json.dumps(count,ensure_ascii=False))
