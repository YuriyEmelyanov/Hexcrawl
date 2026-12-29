"""Find precisely named uses of funds with supporting scope in Boomstarter originals."""
from creator_witness import ALIAS, ROLE, MIX, rx

ACTIONS=rx(r"(?:средств\w*|выручк\w*|деньг\w*|бюджет\w*|сбор\w*|проект\w*|помогите|помощь|поддерж\w*|финанс\w*|"
           r"приобр\w*|расход\w*|выпуст\w*|купить|покупк\w*|собираем|собрать|потрат\w*|созда\w*|откро\w*|постав\w*)")
RULES = {
    "physical_farm_equipment": (
        r"(?:оборудован\w*|покупк\w*|куп\w*|приобрет\w*|стро\w*)\s+(?:[\w-]+\s+){0,4}(?:теплиц\w*|клет\w*\s+для\s+кролик\w*|инкубатор\w*\s+для\s+(?:кур|перепел\w*)|пчели\w*\s+уль\w*|уль\w*\s+для пч[её]л\w*|птичник\w*|оборудован\w*\s+для\s+молок\w*)",
        r"ферм\w*|посев\w*|урожай\w*|пасек\w*|м[её]д\w*|молоч\w*|овощ\w*|крол\w*|птиц\w*|хозяйств\w*",
    ),
    "fixed_travel_documentary": (
        r"(?:снять|съ[её]м\w*|снима\w*|выпуск\w*|нов\w*\s+сери\w*|финанс\w*)\s+(?:[\w-]+\s+){0,5}(?:видео\s*фильм\w*|документальн\w*\s+фильм\w*|телевизи\w*\s+программ\w*|видео[ -]сер\w*|видео[ -]передач\w*|документальн\w*\s+сериал\w*)",
        r"кино\w*|камер\w*|съ[её]м\w*|монтаж\w*|телеканал\w*|эпизод\w*|серии|видеоматериал\w*|показ\w*",
    ),
    "physical_shop_services": (
        r"(?:запуск\w*|откры\w*|приобрест\w*|покуп\w*|аренд\w*|оборуд\w*)\s+(?:[\w-]+\s+){0,4}(?:парикмахерск\w*|кофейн\w*|мастерск\w*\s+(?:пошив\w*|по ремонту\s+обув\w*|керамик\w*)|салон\w*\s+красот\w*|кафе[ -]кондитер\w*|мини[ -]?пекарн\w*|швейн\w*\s+цех\w*)",
        r"помещени\w*|ремонт\w*|аренда|расход\w*|материал\w*|поставщик\w*|стрижк\w*|клиент\w*|салоны|выручк\w*",
    ),
    "practical_education_vocational_course": (
        r"(?:открыть|открытие|провест\w*|создан\w*|создать|снять|слож\w*\s+программ\w*)\s+(?:[\w-]+\s+){0,4}(?:курс\w*\s+(?:музык\w*|рисовани\w*|дизайн\w*|финансов\w* грамотност\w*|фотогра\w*|пошив\w*|цветовод\w*|психологи\w*)|школ\w+\s+(?:веб.дизайн\w*|компьютерн\w*\s+график\w*|танц\w*|фотогра\w*|футбол\w*)|лекци\w*\s+(?:по истории|по музыке))",
        r"регистрац\w*|урок\w*|заняти\w*|обучени\w*|препода\w*|учебн\w*|слушател\w*|заним\w*|мастер[ -]класс\w*",
    ),
    "practical_geographic_infrastructure": (
        r"(?:пролож\w*|постро\w*|размет\w*|оборуд\w*|ремонт\w*|отремонт\w*)\s+(?:[\w-]+\s+){0,4}(?:туристическ\w*\s+(?:пеш\w*\s+)?(?:троп\w*|маршрут\w*|стоянк\w*)|дорог\w*\s+к\s+источнику|родник\w*|детск\w*\s+спорт\w*\s+площадк\w*|пляж\w*\s+для\s+дет\w*)",
        r"оборуд\w*|настил\w*|пеш\w*|волонт\w*|посетител\w*|подъезд\w*|ходьб\w*|берег\w*|родник\w*|маркирован\w*|тропа",
    ),
}
COMPILED={label:(rx(offer),rx(context)) for label,(offer,context) in RULES.items()}

def specific_funded_output(row):
    all_text=" ".join((row["title"],row.get("pitch",""),row.get("story","")))
    if ALIAS.search(all_text) or ROLE.search(all_text) or MIX.search(all_text):
        return None
    paras=[s for s in row.get("paragraphs",[]) if 22<=len(s)<=2000]
    found=[]
    for label,(offer,context) in COMPILED.items():
        for i,p in enumerate(paras):
            m=offer.search(p)
            a=ACTIONS.search(p)
            if not (m and a and abs(m.start()-a.start())<160):
                continue
            if any(context.search(s) and j!=i for j,s in enumerate(paras)):
                found.append((label,m.group(),p[max(0,m.start()-54):m.end()+72]))
                break
    return found[0] if len(found)==1 else None
