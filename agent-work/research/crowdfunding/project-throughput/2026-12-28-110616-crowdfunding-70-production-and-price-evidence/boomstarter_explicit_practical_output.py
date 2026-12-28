"""Find specifically named tangible author activity corroborated in primary captured card."""
from pathlib import Path
import sys

import boomstarter_creator_budget as base
from boomstarter_primary_output import LANG

FAMILIES = (
    ("specified_restoration_or_purchase",
     r"реставрац\w* (?:здани\w*|храм\w*|памятник\w*|музе\w*|"
     r"школ\w*|дома?|строени\w*|помещени\w*)|"
     r"ремонт\w* (?:здани\w*|помещени\w*|дом\w*|крыши|"
     r"студи\w*|мастерск\w*|детск\w* площадк\w*|спорт\w* зал\w*)|"
     r"обустройств\w* (?:детск\w* площадк\w*|мастерск\w*|библиотек\w*|"
     r"спорт\w* площадк\w*|помещени\w*|кухн\w*|стади\w*)",
     r"строитель\w*|зал\w*|переезд\w*|реставр\w*|"
     r"плитк\w*|крыша|внутрен\w*|потолк\w*|закупк\w*|вентиляци\w*|"
     r"помещени\w*|фундамент\w*|электропровод\w*|стен\w*|панел\w*"),
    ("funded_travel_to_verified_event",
     r"проезд (?:до|от|команд\w*|участник\w*)|"
     r"денег на поездк\w*|финанс\w* поездк\w*|"
     r"поездк\w* (?:по россии|в европу|на кубок|для сборн\w*)|"
     r"проезд\w* и проживани\w*|транспортн\w* расход\w* на|"
     r"проезд\w* на (?:выставк\w*|конкурс\w*|фестивал\w*)",
     r"билет\w*|виза\w*|аэропорт\w*|авиаперел[её]т\w*|чемпионат\w*|"
     r"транспорт\w*|гостиниц\w*|отел\w*|соревновани\w*|"
     r"спортсмен\w*|аренд\w*|приглашен\w*"),
    ("physical_workshop_fabrication",
     r"изготовлени\w* (?:керамик\w*|посуд\w*|памятн\w*|"
     r"мебел\w*|сувенир\w*|светильник\w*|детск\w* одежд\w*)|"
     r"производств\w* изделий из|пошив\w* одежды|"
     r"производств\w* (?:звуков\w* колон\w*|аудиотех\w*|"
     r"галантер\w*|деревянн\w* мебель\w*|мебел\w*|"
     r"японск\w* керамик\w*|одежд\w*|сумок)|"
     r"оборудовани\w* для (?:пошива|гончар\w*)",
     r"материал\w*|выпил\w*|сборк\w*|паял\w*|"
     r"оборудован\w*|мастерск\w*|фурнитур\w*|кож\w*|ткан\w*|"
     r"мастер\w*|размер\w*|серийн\w*|вручную"),
    ("music_issue_material",
     r"запис\w* (?:музык\w*|пес\w*|нов\w* диск\w*|"
     r"втор\w* диск\w*|перв\w* диск\w*|диск\w*|"
     r"дебютн\w* диск\w*)|"
     r"выпуск\w* (?:нов\w* диск\w*|музык\w* сборник\w*|"
     r"диск\w*|грампластин\w*|винил\w*)|"
     r"производств\w* (?:аудиокассет\w*|грампластин\w*|"
     r"альбом\w* на винил\w*)",
     r"гитар\w*|музыкант\w*|песн\w*|альбом\w*|"
     r"композици\w*|тираж\w*|звукореж\w*|сведени\w*|"
     r"мастеринг\w*|записан\w*|вокал\w*|"
     r"трек\w*|барабан\w*|студи\w*"),
    ("print_cost_explicit",
     r"(?:тираж\w*|экземпляр\w*) (?:книг\w*|газет\w*|журнал\w*|"
     r"сборник\w*|учебник\w*|каталог\w*|брошюр\w*|фотоальбом\w*)|"
     r"стоимост\w* (?:печати|тиража|верстк\w*|редактур\w*)|"
     r"заплатить за (?:корректур\w*|верстк\w*|печать|типограф\w*)|"
     r"затрат\w* на (?:корректур\w*|верстк\w*|печать|типограф\w*)",
     r"глава|издатель\w*|книг\w*|обложк\w*|читател\w*|"
     r"оглавлени\w*|типограф\w*|иллюстрац\w*|страниц\w*|"
     r"редактор\w*|публикац\w*|написал\w*|"
     r"стих\w*|истори\w*|вычит\w*|переплет\w*"),
    ("animal_aid_and_durable_facility",
     r"приют\w* для (?:собак\w*|кош\w*|животн\w*)|"
     r"зооприют\w*|центра? реабилитаци\w* для животн\w*|"
     r"строительств\w* вольер\w*|оборудовани\w* вольер\w*",
     r"волонт\w*|стерилиз\w*|ветерин\w*|корм\w*|"
     r"аренд\w*|клет\w*|закуп\w*|подстил\w*|домик\w*|"
     r"питом\w*|забор\w*|обогрев\w*|купить"),
    ("dedicated_shelving_events_or_arts",
     r"аренд\w* (?:театральн\w* зал\w*|концертн\w* зал\w*|"
     r"оборудован\w* для выставк\w*|звукового оборудования|"
     r"светового оборудования)|выставочн\w* стенд\w*|"
     r"пошив\w* (?:театральн\w* костюм\w*|сценическ\w* костюм\w*)|"
     r"созда\w* декораци\w* для (?:спектакл\w*|фильм\w*|опера\w*)",
     r"сцен\w*|билет\w*|зрител\w*|выступ\w*|"
     r"экспозици\w*|монтаж\w*|репетиц\w*|"
     r"оператор\w*|снима\w*|режиссер\w*|художник\w*")
)
MATCHERS = [(group,base.rx(offer),base.rx(witness)) for group,offer,witness in FAMILIES]
FUNDING = base.rx(r"цел\w* (?:проект\w*|сбор\w*)|"
                  r"помог\w*|собира\w* деньги|средств\w* (?:на|для)|"
                  r"собранн\w* деньги|необходим\w*|"
                  r"будут направлен\w*|сумм\w*|пойдет на|"
                  r"сбор\w* (?:на|для)|поддерж\w*|"
                  r"все деньги|потрат\w*|оплат\w*|куп\w*|"
                  r"[0-9][0-9,. ]* (?:руб\w*|р\.)")

def identify(row):
    title,pitch,story = (base.norm(row.get(key)) for key in ("title","pitch","story"))
    if len(story) < 280 or any(pattern.search(" ".join((title,pitch,story))) for pattern in (base.SCOPE,base.MIX,LANG)):
        return None
    prospect = title + " " + pitch + " " + story
    matches = []
    for group,thing,witness in MATCHERS:
        for funded in thing.finditer(prospect):
            context = prospect[max(0,funded.start()-100):funded.end()+110]
            if not FUNDING.search(context):
                continue
            corroborates = next((match for match in witness.finditer(story)
                                if match.group() not in funded.group()),None)
            if corroborates:
                matches.append((group,funded.group(),"explicit money and real world output in creator copy",
                                funded.group(),corroborates.group(),context))
                break
    return matches[0] if len(matches) == 1 else None


if __name__=="__main__":
    base.identify=identify
    base.main(*map(Path,sys.argv[1:]))
