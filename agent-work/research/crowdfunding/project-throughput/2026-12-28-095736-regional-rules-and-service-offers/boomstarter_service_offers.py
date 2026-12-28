"""Credit identifiable service commitments from exact Boomstarter captures."""
from pathlib import Path
import sys
import boomstarter_creator_budget as base

SERVICES = (
    ("public_space_improvement",
     r"ремонт\w* (?:библиотек\w*|помещени\w* для|теплиц\w*|здани\w* школы)|"
     r"реставраци\w* (?:здани\w*|церкв\w*|памятник\w*|фасад\w*)|"
     r"детск\w* площадк\w*|постро\w* детск\w*|установ\w* памятник\w*|"
     r"оборуд\w* клас\w*|школьн\w* инфраструктур\w*|благоустройств\w* двор\w*",
     r"материал\w*|рабоч\w*|кровл\w*|строй\w*|оборудован\w*|смонтир\w*|"
     r"аренд\w*|смет\w*|подрядчик\w*|монтаж\w*|инструмент\w*|электрик\w*"),
    ("community_health_care",
     r"оплат\w* лечен\w*|восстанов\w* после травм\w*|медицинск\w* реабилитац\w*|"
     r"курс\w* реабилитац\w*|хирургическ\w* (?:операц\w*|вмешательств\w*)|"
     r"слухов\w* аппарат\w*|инвалидн\w* коляс\w*|лечение заболевани\w*|"
     r"оборудован\w* для больниц\w*|детск\w* хоспис\w*",
     r"врач\w*|диагноз\w*|операц\w*|инвалид\w*|больниц\w*|клиник\w*|реабилитац\w*"),
    ("animal_shelter",
     r"дом\w* для (?:кошек|собак|бездомн\w* собак)|"
     r"приют\w* для (?:бездомн\w* |домашн\w* )?(?:животн\w*|собак\w*|кошек)|"
     r"приют\w* (?:безнадзорн\w*|бездомн\w*)|ветеринарн\w* услуг\w*|"
     r"стерилизац\w* (?:собак\w*|кошек|кошк\w*|животн\w*)|"
     r"лечен\w* (?:бездомн\w* )?(?:животн\w*|кошек|собак)",
     r"ветеринар\w*|вакцин\w*|лечение|котят\w*|щенков|вольер\w*|"
     r"корм\w*|операц\w*|закуп\w*|оплат\w*|крыша"),
    ("regional_food_production",
     r"фермерск\w* хозяйств\w*|пчеловод\w* хозяйств\w*|"
     r"продвижен\w* фермерск\w* продукт\w*|органическ\w* ферм\w*|"
     r"строительств\w* (?:теплиц\w*|пасек\w*)|выращивани\w* (?:овощ\w*|ягод\w*)|"
     r"закуп\w* (?:ульев|сажен\w*|семян)|перв\w* урожа\w*|"
     r"производств\w* (?:сыр\w*|хлеб\w*|джем\w*|сок\w*)",
     r"сажен\w*|урожай\w*|почв\w*|стартап|теплиц\w*|рассад\w*|"
     r"удобрен\w*|фермер\w*|семен\w*|меда|пчел\w*|"
     r"фасов\w*|этикет\w*|печь|оборудован\w*"),
    ("publishing_independent_culture",
     r"научно.популярн\w* книг\w*|энциклопеди\w* о |"
     r"учебн\w* пособи\w*|сборник\w* интервью|"
     r"нов\w* номер\w* журнал\w*|литературн\w* журнал\w*|журнал\w* для читател\w*|"
     r"сборник\w* перевод\w*|сборник\w* рассказ\w*|"
     r"тираж\w* (?:альманах\w*|сборник\w*|учебник\w*)",
     r"корректор\w*|типограф\w*|издательств\w*|дистриб\w*|верстк\w*|"
     r"формат\w* издани\w*|книг\w*|обложк\w*|читател\w*|страниц\w*"),
    ("fixed_art_venue",
     r"фотовыставк\w*|выставк\w* (?:живопис\w*|художник\w*|фотограф\w*|"
     r"картин\w*|скульптур\w*)|выставочн\w* зал\w*|"
     r"уличн\w* арт.объект\w*|городск\w* фреск\w*|уличн\w* мурал\w*",
     r"экспоз\w*|галере\w*|печат\w*|стенд\w*|перевозк\w*|"
     r"открыти\w* выстав\w*|аренд\w*|фоторам\w*|бага\w*|холст\w*"),
)


def identify(row):
    title, pitch, story = (base.norm(row.get(k)) for k in ("title", "pitch", "story"))
    if len(story) < 280 or any(p.search(" ".join((title, pitch, story))) for p in (base.SCOPE, base.MIX)):
        return None
    choices = []
    for label, subject, action in RULES:
        main = subject.search(title + " " + pitch)
        if not main:
            continue
        echo = next((p for p in subject.finditer(story)
                     if set(p.group().split()) & set(main.group().split())), None)
        if not echo:
            continue
        proof = next((p for p in action.finditer(story)
                      if p.group() not in echo.group() and p.group() not in main.group()), None)
        if not proof:
            continue
        window = story[max(0, echo.start()-43):echo.end()+65]
        choices.append((label, main.group(), "matching title and author story", echo.group(), proof.group(), window))
    return choices[0] if len(choices) == 1 else None


RULES = [(name, base.rx(subject), base.rx(action)) for name, subject, action in SERVICES]
if __name__ == "__main__":
    base.identify = identify
    base.main(*map(Path,sys.argv[1:]))
