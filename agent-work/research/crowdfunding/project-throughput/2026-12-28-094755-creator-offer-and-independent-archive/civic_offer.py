"""Find specifically attributed civil, scientific and business outputs in historical card copies."""
import argparse
import re
from pathlib import Path

import screen_startmen

RULES = {
    "accessible_real_facility": (
        r"пандус\w*|под[ъь][её]мник\w* для инвалид\w*|оборудован\w* тактильн\w* зал\w*",
        r"установ\w*|доступ\w*|инвалид\w*|коляс\w*|вход\w*|ступен\w*"),
    "permanent_public_works": (
        r"восстановлен\w* мост\w*|установк\w* памятник\w*|мемориальн\w* дос[окк]\w*|"
        r"снос\w* аварийн\w* здан\w*|ремонт\w* водопровод\w*|ремонт\w* отоплен\w*|"
        r"восстановлен\w* колокол\w*|постро\w* часовн\w*|спортивн\w* площадк\w*",
        r"город\w*|сельск\w*|село|установ\w*|строитель\w*|подряд\w*|"
        r"жител\w*|православн\w*|деревн\w*|водоснабжен\w*"),
    "school_facility_or_meal": (
        r"ремонт\w* школьн\w* класс\w*|класс\w* для дете[йи]|строительств\w* детск\w* сад\w*|"
        r"обед\w* для бездомн\w*|горяч\w* обед\w*|покупк\w* учебник\w*|школьн\w* столов\w*",
        r"учени\w*|школ\w*|детск\w*|детям|помещен\w*|благотвор\w*|педагог\w*|"
        r"интернат\w*|горяч\w*|обед\w*|порци\w*"),
    "actual_expedition_or_laboratory": (
        r"палеонтологическ\w* экспедици\w*|геологическ\w* экспедици\w*|"
        r"орнитологическ\w* экспедици\w*|орнитологическ\w* исследовани\w*|"
        r"гидрологическ\w* исследовани\w*|лабораторн\w* анализ\w* вод[ыа]|электронн\w* микроскоп\w*",
        r"уч[её]н\w*|проб\w*|лаборатор\w*|экспедиц\w*|университет\w*|институт\w*|"
        r"наблюден\w*|замер\w*|птиц\w*"),
    "fixed_local_arts": (
        r"музыкальн\w* спектакл\w*|танцевальн\w* спектакл\w*|вокальн\w* концерт\w*|"
        r"концертн\w* гастрол\w*|музейн\w* выстав\w*|литературн\w* вечер\w*|"
        r"литературн\w* фестивал\w*|музыкальн\w* гастрол\w*",
        r"посетител\w*|хореограф\w*|билет\w*|танцов\w*|репетиц\w*|"
        r"музыкант\w*|исполнител\w*|литератур\w*|стих\w*|выставочн\w*"),
    "medical_or_veterinary_provision": (
        r"оплат\w* медиц\w* обследован\w*|слухов\w* аппарат\w*|эндопротезирован\w*|"
        r"инсулинов\w* помп\w*|онкологическ\w* операц\w*|курс\w* химиотерап\w*|"
        r"покупк\w* инвалидн\w* коляс\w*|оплат\w* ветеринар\w* услуг\w*|корм\w* для приют\w*",
        r"лечен\w*|диагноз\w*|приют\w*|собак\w*|кош\w*|пациент\w*|"
        r"ветеринар\w*|клиник\w*|врач\w*|госпитал\w*|больниц\w*|операц\w*"),
    "specific_food_or_workshop": (
        r"выпечк\w* хлеб\w*|производств\w* хлеб\w*|нов\w* пасек\w*|"
        r"купить ульи|маленьк\w* сыровар\w*|открыт\w* закусочн\w*|"
        r"гончарн\w* мастерск\w*|ателье по пошиву|ремонтн\w* мастерск\w*",
        r"покуп\w*|открыва\w*|мастер\w*|пек\w*|продаж\w*|глин\w*|печ\w*|"
        r"вручную|заведени\w*|пч[её]л\w*|помещен\w*|инструмент\w*"),
    "fixed_print_or_documentary": (
        r"семейн\w* фотоальбом\w*|стихотворн\w* сборник\w*|книг\w* стихотвор\w*|"
        r"поэтическ\w* книг\w*|сборник\w* кулинарн\w* рецепт\w*|"
        r"документальн\w* кин\w*|портретн\w* фильм\w*",
        r"типограф\w*|печат\w*|изда\w*|тираж\w*|экземпляр\w*|иллюстрац\w*|"
        r"режисс[её]р\w*|монтаж\w*|кино\w*|съем\w*|съём\w*|чита\w*"),
}
PURPOSE = re.compile(
    r"(?i)\b(?:цель\w* (?:сбор\w*|проект\w*)|собира\w* средств\w* на|"
    r"сбор средств на|помог\w* (?:нам |им )?|средств\w* пойд\w* на|"
    r"нуж\w* средств\w* на|для (?:закуп\w*|приобрет\w*|открыти\w*|покуп\w*|оплат\w*)|"
    r"открыва\w*|планиру\w* постро\w*|планиру\w* выпуст\w*|"
    r"делаем|запуска\w*|хоти\w* (?:изда\w*|выпуст\w*|сдела\w*|купи\w*|откры\w*))\b"
)
RES = {name: (re.compile(rf"\b(?:{item})\b", re.I), re.compile(rf"\b(?:{use})\b", re.I))
       for name, (item, use) in RULES.items()}


def civic_offer(row):
    title, pitch = (row.get(k, "").strip() for k in ("title", "pitch"))
    if len(title) < 4 or len(pitch.split()) < 7 or screen_startmen.RISK.search(title + " " + pitch):
        return None, "insufficient_or_possible_tabletop"
    found = {}
    action = PURPOSE.search(pitch)
    for rule, (offer, detail) in RES.items():
        title_offer = offer.search(title)
        pitch_offer = offer.search(pitch)
        if not title_offer and not pitch_offer:
            continue
        if not title_offer and (not action or abs(pitch_offer.start() - action.start()) > 85):
            continue
        residual = pitch if not pitch_offer else pitch[:pitch_offer.start()] + " " + pitch[pitch_offer.end():]
        if (explanation := detail.search(residual)):
            found[rule] = {
                "rule": "original_attributed_tracker_civic_" + rule,
                "exact_product": (title_offer or pitch_offer).group(),
                "corroborating_description": explanation.group(),
            }
    if len(found) == 1:
        return next(iter(found.values())), None
    return None, "multiple_or_unproven_outputs"


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo", type=Path)
    cli.add_argument("previous", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("category", type=Path)
    cli.add_argument("sources", nargs="+", type=Path)
    opts = cli.parse_args()
    screen_startmen.offer = civic_offer
    screen_startmen.declared_listing = lambda *_: None
    screen_startmen.main(opts.repo, opts.previous, opts.output, opts.sources, opts.category)
