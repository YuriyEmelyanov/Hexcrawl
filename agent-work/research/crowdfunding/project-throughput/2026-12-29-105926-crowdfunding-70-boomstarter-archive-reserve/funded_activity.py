"""Find an announced operation and a specific real-world or digital output."""
from creator_witness import ALIAS, ROLE, MIX, rx

ACTIONS=rx(r"(?:планиру\w*|собираем\w*|хот\w*|цель|будем|будет|нужн\w*|решил\w*|представля\w*|предлага\w*|мы\s+созда\w*|нашим\s+проект\w*)")
OPERATIONS={
 "displayed_physical_goods":rx(r"(?:изготавлива\w*|изготов\w*|шь[её]\w*|прода[её]\w*|производ\w*|представляем\s+линейк\w*)\s+(?:[\w-]+\s+){0,4}(?:чехл\w*|кошельк\w*|украшени\w*|нанес\w*\s+принт\w*|кожан\w*\s+сум\w*|детск\w*\s+одежд\w*|шапк\w*|мыл\w*|подуш\w*|свеч\w*|наручн\w*\s+час\w*|обув\w*|настенн\w*\s+часы)"),
 "owned_food_facility":rx(r"(?:запус\w*|созда\w*|откры\w*|оборуд\w*)\s+(?:[\w-]+\s+){0,4}(?:пиццери\w*|кондитерск\w*\s+мастерск\w*|кафе|мини[ -]?пекарн\w*|кофейн\w*|столов\w*|сыроварн\w*|пищев\w*\s+производств\w*)"),
 "original_venue_operation":rx(r"(?:стро\w*|восстанов\w*|ремонт\w*|отремонт\w*|аренд\w*|оборуд\w*)\s+(?:[\w-]+\s+){0,4}(?:спортзал\w*|сцен\w*\s+для\s+концерт\w*|детск\w*\s+площад\w*|водопровод\w*|крыш\w*|кровл\w*|пекарн\w*|вольер\w*|скейт[ -]?парк\w*|библиотек\w*|музейн\w*\s+пространств\w*)"),
 "original_specific_physical_event":rx(r"(?:устро\w*|организ\w*|провест\w*|провед\w*|организаци\w*|принять\s+участи\w*)\s+(?:[\w-]+\s+){0,5}(?:благотворительн\w*\s+концерт\w*|соревновани\w*\s+по\s+(?:футбол\w*|борьб\w*|танц\w*|плавани\w*|лыж\w*)|образовательн\w*\s+форум\w*|мастер[ -]класс\w*\s+по\s+(?:танц\w*|рисовани\w*|вязани\w*|гимнастик\w*)|кинопоказ\w*|дебютн\w*\s+выставк\w*|театральн\w*\s+постанов\w*)"),
 "original_public_music_release":rx(r"(?:запис\w*|переизда\w*|опубликов\w*|выпуст\w*|изда\w*|сведени\w*|свести|мастеринг\w*|перезапис\w*)\s+(?:[\w-]+\s+){0,6}(?:CD[ -]?диск\w*|винил\w*\s+пластинк\w*|дебютн\w*\s+(?:альбом\w*|сингл\w*)|нов\w*\s+(?:альбом\w*|пес\w*|сингл\w*)|альбом\s+(?:рок[ -]+групп\w*|инструментальн\w*\s+музык\w*)|пес[енню]+\s+в\s+студи\w*)"),
 "original_physical_animal_welfare":rx(r"(?:оплат\w*|покуп\w*|куп\w*|организ\w*|постро\w*|наня\w*)\s+(?:[\w-]+\s+){0,5}(?:корм\w*\s+для\s+(?:кош\w*|собак\w*|бездомн\w*\s+животн\w*)|стерилизаци\w*\s+(?:кош\w*|собак\w*|бездомн\w*\s+животн\w*)|реабилитаци\w*\s+(?:кош\w*|собак\w*|животн\w*)|лечени\w*\s+(?:кош\w*|собак\w*|животн\w*)|вольер\w*\s+для\s+(?:кош\w*|собак\w*|животн\w*))"),
 "original_bounded_digital_workflow":rx(r"(?:сайт\w*|портал\w*|сервис\w*|приложени\w*)\s+(?:[\w-]+\s+){0,6}(?:поиск\w*\s+попутчик\w*|поиск\w*\s+фрилансер\w*|поиска\s+жиль\w*|купить\s+авиабилет\w*|контроля\s+за\s+расход\w*|заказа\s+ед[аы]|заказа\s+такси|сравнени\w*\s+цен\s+на\s+продукт\w*|сбора\s+пожертвовани\w*\s+в\s+приют\w*|поиска\s+спортивн\w*\s+секци\w*|поиск\w*\s+ваканси\w*)"),
}

def funded_activity(row):
    title,pitch,story=row["title"],row["pitch"],row["story"]
    combined=title+" "+pitch+" "+story
    if ROLE.search(combined) or MIX.search(combined) or ALIAS.search(combined):
        return None
    results=[]
    for paragraph in row.get("paragraphs",[]):
        if not (20<=len(paragraph)<=1500 and (intro:=ACTIONS.search(paragraph))):
            continue
        for kind,rule in OPERATIONS.items():
            found=rule.search(paragraph)
            if found and abs(found.start()-intro.start())<=140:
                results.append((kind, found.group(), paragraph[max(0,found.start()-54):found.end()+57]))
    if len({r[0] for r in results})==1:
        return results[0]
    return None
