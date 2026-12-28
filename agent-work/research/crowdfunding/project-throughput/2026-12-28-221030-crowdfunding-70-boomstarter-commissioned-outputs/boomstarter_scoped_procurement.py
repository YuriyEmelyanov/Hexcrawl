"""Resolve specific creator-stated purchases and their implementation from Boomstarter originals."""
from pathlib import Path
import sys

import boomstarter_creator_budget as review
from boomstarter_scoped_offers import MIXED

PURCHASE = review.rx(
    r"приобрести|приобретениw*|закупw*|купить|покупкw*|оплатить|оплатw*|"
    r"оборудоваw*|оснастw*|арендоваw*|установw*|отремонтирw*|"
    r"построw*|изготовw*|записw*|издатw*|напечатw*|провести"
)
CAUSE = review.rx(
    r"собирw* средства|сбор (?:средств|денег)|собраннw* средствw*|"
    r"цель (?:сбора|проекта)|выделеннw* средствw*|"
    r"(?:деньгw*|средствw*) (?:пойдут|будут направлены|будут потрачены|требуются)|"
    r"нам (?:необходимо|нужно)|прошу (?:помочь|поддержать)|просим (?:помочь|поддержать)|"
    r"помогите|ваша поддержка|финансированиw*|формированиw* бюджетw*"
)
RECEIPTS = (
    ("professional_photo_production", r"фотокамерw*|фотоаппаратw*|фотостудиw*|осветительнw* приборw*",
     r"фотосьемкw*|фотосъемкw*|фотовыставw*|фотографw*|объективw*|фотосессиw*|студийнw* свет"),
    ("mobile_transport_service", r"микроавтобусw*|пассажирскw* автобусw*|автомобилw* скорой помощи|реанимобилw*",
     r"перевозкw*|пассажирw*|организованнw* поездкw*|доставкw*|медицинскw* бригадw*|подопечнw*"),
    ("education_room_equipment", r"школьнw* партw*|учебнw* дос[окк]w*|лабораторнw* оборудованw*|оборудованw* учебнw* классw*",
     r"учебнw* процессw*|учебнw* занятиw*|педагогw*|школьникw*|учащw*|школьнw* урокw*"),
    ("regional_physical_utilities", r"артезианскw* скважинw*|насосw* для водw*|водопроводw* сетw*|водопроводw* трубw*",
     r"питьевw* водw*|водоснабженw*|санитарw*|водонапорw*|водоочистw*|водw* в домw*"),
    ("musical_instrument_access", r"пианино|фортепиано|барабаннw* установкw*|акустическw* гитарw*|саксофонw*",
     r"музыкальнw* школw*|обученw* музыкw*|репетицw*|концертw*|инструментw*|музыкантw*"),
    ("household_or_civic_roof", r"школьнw* крышw*|крышw* домw*|крышw* зданw*|кровлw*|стропилw*",
     r"протекw*|кровельнw* материалw*|сметw*|шиферw*|черепицw*|металлочерепицw*|отремонтирw*"),
    ("independent_publishing_edition", r"биографиw*|фотоальбомw*|книгw* стихw*|книгw* о войнw*|книгw* воспоминаниw*|альбомw* фотографw*",
     r"типографw*|тиражw*|литературнw* редактурw*|твердw* переплетw*|печать книгw*|экземплярw*"),
    ("production_and_maintenance_tools", r"токарнw* станw*|лазернw* граверw*|сверлилw* станw*|сварочнw* аппаратw*|электролобзикw*",
     r"столярw*|деревообработw*|плотникw*|фрезерw*|обрабатываw* заготовw*|сваркw*|металлообработw*"),
    ("animals_care_facility", r"зоогостиницw*|кормw* для бездомнw*|вакцинw* для собакw*|стерилизw* (?:бездомн\w* |домашн\w* )?(?:кошек|собак)",
     r"ветеринарw*|приютw*|бездомнw*|животнw* в вольерw*|подопечнw*|волонтерw*"),
    ("actual_sports_equipment", r"футбольнw* формw*|роликовw* конькw*|сноубордическw* оборудованw*|гимнастическw* матw*",
     r"футбольнw* командw*|спортсменw*|тренерw*|тренировочнw* занятиw*|турнирw*|гимнастw*"),
    ("charitable_household_supply", r"продуктовw* наборw*|наборw* канцтоварw*|школьнw* рюкзакw*|зимнw* одеждw*",
     r"малоимущw*|многодетнw*|нуждающw*|вынужденнw* переселенw*|социальнw* помощw*|гуманитарнw* помощw*"),
    ("actual_bakery_or_milling", r"бытовw* мельницw*|печw* для пиццw*|хлебw* собственной выпечкw*|оборудованw* пекарнw*",
     r"тестw*|кондитерw*|мучнw*|пекарw*|мукw*|помолw*|выпечкw*|цехw*"),
)
RULES = [(label, review.rx(subject), review.rx(use)) for label, subject, use in RECEIPTS]


def identify(row):
    title, pitch, story = (review.norm(row.get(key)) for key in ("title", "pitch", "story"))
    if len(story) < 225 or MIXED.search(" ".join((title, pitch, story))) or review.SCOPE.search(story):
        return None
    lead = " ".join((title, pitch, story[:480]))
    scoped = []
    for cause in CAUSE.finditer(story):
        start, end = max(0, cause.start()-18), min(len(story), cause.end()+155)
        phrase = story[start:end].split("\n")[0]
        action = PURCHASE.search(phrase)
        if action:
            scoped.append((cause.group(), phrase, action.group()))
    decisions = []
    for label, subject, detail in RULES:
        main, use = subject.search(lead), detail.search(story)
        if not (main and use):
            continue
        direct = next(((cause, phrase, m, action) for cause, phrase, action in scoped
                       if (m := subject.search(phrase))), None)
        if direct:
            cause, phrase, target, action = direct
            if any(separator in phrase[min(PURCHASE.search(phrase).end(), target.end()):max(PURCHASE.search(phrase).start(), target.start())] for separator in ".?!"):
                continue
            decisions.append((label, main.group(), cause, target.group(), use.group(), phrase))
    return decisions[0] if len(decisions) == 1 else None


if __name__ == "__main__":
    review.identify = identify
    review.main(*map(Path,sys.argv[1:]))
