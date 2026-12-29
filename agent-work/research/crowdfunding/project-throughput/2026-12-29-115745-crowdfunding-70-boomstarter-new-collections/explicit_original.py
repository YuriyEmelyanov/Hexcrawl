"""Recognize original profiles only when the headline and creator narrative corroborate the financed object."""

from creator_witness import ALIAS, ROLE, MIX, rx

RULES = {
    "original_confirmed_print_or_fixed_media": (
        r"\b(?:издани\w*|печат\w*|тираж\w*)\s+(?:[\w-]+\s+){0,3}(?:стих\w*|календар\w*|роман\w*|журнал\w*|открыт\w*|фотоальбом\w*|сборник\w*|повест\w*|книг\w*)\b|\b(?:видеоклип\w*|короткометражн\w*\s+фильм\w*|документальн\w*\s+(?:сериал\w*|фильм\w*))\b",
        r"\b(?:печат\w*|верстк\w*|типогра\w*|напечат\w*|тираж\w*|съ[её]м\w*|сним\w*|монтаж\w*)\b"),
    "original_confirmed_public_event": (
        r"\b(?:выставк\w*\s+(?:[\w-]+\s+){0,3}(?:живопис\w*|фотограф\w*|искусств\w*)|(?:благотворительн\w*|музыкальн\w*|отч[её]тн\w*)\s+концерт\w*|(?:танцевальн\w*|музыкальн\w*|поэтическ\w*)\s+(?:фестивал\w*|конкурс\w*)|участи\w*\s+(?:[\w-]+\s+){0,4}(?:чемпионат\w*|олимпиад\w*|конкурс\w*|квн))\b",
        r"\b(?:аренд\w*|проезд\w*|дорог\w*|помещени\w*|посетител\w*|выступ\w*|соревновани\w*|участник\w*|провод\w*|пройд[её]т|состоится|организов\w*)\b"),
    "original_confirmed_physical_goods": (
        r"\b(?:производств\w*|пошив\w*|изготовлени\w*|закупк\w*|коллекци\w*)\s+(?:[\w-]+\s+){0,3}(?:футбол\w*|мыл\w*|обув\w*|одежд\w*|посуд\w*|перчат\w*|сувенирн\w*\s+монет\w*|галстук\w*|сумок|сумк\w*|рюкзак\w*|свеч\w*|деревянн\w*\s+игруш\w*|косметик\w*)\b",
        r"\b(?:производ\w*|сшит\w*|материал\w*|куп\w*|отправ\w*|достав\w*|станок\w*|оборудован\w*|сшить|пош\w*)\b"),
    "original_confirmed_service_venue": (
        r"\b(?:открыти\w*|создани\w*|обустройств\w*|ремонт\w*|постро\w*)\s+(?:[\w-]+\s+){0,4}(?:спортзал\w*|фотостуди\w*|кофейн\w*|пекарн\w*|пиццери\w*|мастерск\w*|гостиниц\w*|хостел\w*|детск\w*\s+(?:центр\w*|площадк\w*))\b",
        r"\b(?:помещени\w*|аренд\w*|ремонт\w*|оборудован\w*|адрес\w*|станок\w*|мебел\w*)\b"),
    "original_confirmed_digital_utility": (
        r"\b(?:онлайн[ -]+сервис\w*|мобильн\w*\s+приложени\w*|интернет[ -]+магазин\w*|сайт\w*)\s+(?:[\w-]+\s+){0,4}(?:такси|попутчик\w*|(?:авто)?запчаст\w*|авиабилет\w*|ремонт\w*\s+автомобил\w*|регистраци\w*\s+домашн\w*\s+животн\w*|домашн\w*\s+животн\w*|ваканси\w*|маникюр\w*|по\s+подписке|заказ\w*\s+ед[уы]|страховани\w*)\b",
        r"\b(?:разработ\w*|программи\w*|платформ\w*|прилож\w*|хостинг\w*|сайт\w*|достав\w*|оплат\w*)\b"),
    "original_confirmed_pc_or_mobile_video_game": (
        r"\b(?:видеоигр\w*|компьютерн\w*\s+игр\w*|игр\w*\s+для\s+(?:ПК|PC|Android|iOS|Windows))\b",
        r"\b(?:Steam|Unity|Unreal\s+Engine|Android|iOS|Windows|геймпле[йя]|загруз\w*\s+игр\w*)\b"),
}
COMPILED = {rule: (rx(head), rx(body)) for rule, (head, body) in RULES.items()}

def evidence(row):
    head = row["title"] + " — " + row["pitch"]
    story = row["story"]
    combined = head + " " + story
    if len(story) < 150 or any(guard.search(combined) for guard in (ALIAS, ROLE, MIX)):
        return None
    signals = []
    for label, (heading, witness) in COMPILED.items():
        first = heading.search(head)
        second = witness.search(story)
        if first and second:
            signals.append((label, first.group() + " / " + second.group(),
                            story[max(0, second.start() - 70):second.end() + 120]))
    return signals[0] if len(signals) == 1 else None
