"""Resolve a public Boomstarter purpose when its exact implementation is stated."""
from boomstarter_commitments import norm, rx, SCOPE, COMMITMENT

FAMILIES = (
    ("digital_billing_and_bookkeeping",
     r"электронн\w* систем\w* учет\w*|показани\w* счетчик\w*|"
     r"онлайн.бухгалтер\w*|учет\w* коммунальн\w*|"
     r"мобильн\w* приложени\w* для (?:финансов\w* учет\w*|учет\w* расходов|должник\w*)",
     r"счетчик\w*|квитанци\w*|начислени\w*|лицев\w* счет\w*|оплат\w*|"
     r"передава\w* показани\w*|отчетност\w*|налогов\w* отчет\w*|учет\w* платеж\w*"),
    ("digital_cars_and_domestic_transport",
     r"приложени\w* для (?:поиск\w* (?:а/м|автомобил\w*)|водител\w* такси|оплат\w* парков\w*)|"
     r"поиск\w* (?:угнанн\w* |пропавш\w*)?автомобил\w*|"
     r"сервис\w* (?:поиск\w* парков\w*|каршер\w*|заказ\w* такси)|сервис\w* для водител\w*",
     r"автомобил\w*|государственн\w* номер\w*|номер\w* автомобиля|"
     r"парков\w* мест\w*|такси|водител\w*|владельц\w*|"
     r"маршрут\w* поезд\w*|бронирован\w* парков\w*"),
    ("digital_historical_or_cultural_reference",
     r"историческ\w* (?:интернет[ -])?портал\w*|интернет[ -]архив\w*|"
     r"оцифровк\w* (?:архив\w*|документ\w*|фотограф\w*)|краеведческ\w* сайт\w*",
     r"фотограф\w*|архив\w*|электронн\w* библиотек\w*|"
     r"биографи\w*|краевед\w*|баз\w* данных|историческ\w* документ\w*"),
    ("recorded_audiobook_or_spoken_program",
     r"аудиокниг\w*|аудиоверси\w* книг\w*|озвуч\w* книг\w*|"
     r"студи\w* запись(?:ю)? (?:роман\w*|повест\w*|книг\w*)|"
     r"радиоспектакл\w*|аудиоспектакл\w*",
     r"звукорежисс\w*|диктор\w*|озвуч\w*|голос\w*|"
     r"студи\w* звукозапис\w*|запис\w* голос\w*|аудиофайл\w*|"
     r"аудиоверси\w*|слушател\w*|звукозапис\w*"),
    ("specific_physical_band_or_performance_facility",
     r"репетиционн\w* (?:зал\w*|баз\w*|помещени\w*)|"
     r"строительств\w* (?:спорт\w*|футбольн\w*) (?:площад\w*|пол\w*)|"
     r"оборудован\w* (?:детско[ -])?(?:спорт\w*|футбольн\w*) площад\w*",
     r"аренд\w* помещени\w*|ремонт\w*|оборудован\w*|"
     r"барабан\w* установк\w*|вокал\w*|усилител\w*|"
     r"газон\w*|ворота|футбольн\w* пол\w*|покрыти\w* площад\w*"),
    ("nonfiction_in_named_book_format",
     r"путеводител\w* по (?:город\w*|музе\w*|театр\w*|архитектур\w*)|"
     r"(?:историческ\w*|биографическ\w*|краеведческ\w*) книг\w*|"
     r"книг\w* (?:об истории|о памятник\w*|о судьб\w*|о художник\w*)|"
     r"(?:печат\w*|издани\w*) (?:сборник\w*|книг\w*) (?:интервью|документ\w*|писем)",
     r"редактур\w*|иллюстраци\w*|верстк\w*|обложк\w*|тираж\w*|"
     r"печат\w*|издательств\w*|глав\w*|читател\w*|страниц\w*|публикаци\w*"),
    ("workshop_for_specified_material_products",
     r"гончарн\w* (?:мастерск\w*|студи\w*)|столярн\w* (?:мастерск\w*|цех\w*)|"
     r"кожевн\w* мастерск\w*|мастерск\w* по пошив\w*|"
     r"мастерск\w* по производств\w* (?:керамик\w*|мебел\w*|одежд\w*)",
     r"печ\w* для обжиг\w*|гончарн\w* круг\w*|глин\w*|"
     r"лак\w*|фанер\w*|фрез\w*|столяр\w*|станк\w*|кож[аиуеой]|"
     r"кро\w*|выкройк\w*|швей\w*|пошив\w*|оборудован\w*"),
    ("produced_clothing_line",
     r"лини\w* одежды|лини\w* (?:одежд\w*|футболок|пальто)|"
     r"одежд\w* из экологич\w*|одежд\w* для детей|авторск\w* (?:плать\w*|пальто)|"
     r"детск\w* коллекци\w* одежды",
     r"ткан\w*|пошив\w*|кро\w*|вышив\w*|трикотаж\w*|"
     r"хлоп\w*|шерст\w*|размер\w* издел\w*|нит\w*|лекал\w*"),
)
RULES = tuple((group,rx(subject),rx(function)) for group,subject,function in FAMILIES)
MIXED = rx(r"игров\w* платформ\w*|виртуальн\w* мир\w*|"
           r"сер\w* игр\w*|компьютерн\w* игр\w*|видеоигр\w*|книг\w*[ -]игр\w*|"
           r"интерактивн\w* сказ\w*|интерактивн\w* книг\w*|выбери продолжени\w*|"
           r"живое ролев\w*|побед\w* в приключени\w*|"
           r"перезапус\w*|следующ\w* краудфандинг\w*|предыдущ\w* сбор\w*")

def offer_rule(row):
    title,pitch,story = (norm(row.get(key)) for key in ("title","pitch","story"))
    if len(story) < 280 or len(pitch) < 22 or not COMMITMENT.search(story):
        return None
    content = " ".join((title,pitch,story))
    if SCOPE.search(content) or MIXED.search(content):
        return None
    opening = title + " " + pitch
    matches = []
    for group, subject, operation in RULES:
        main = subject.search(opening)
        subject_in_body = subject.search(story[:3500])
        if not (main and subject_in_body):
            continue
        description = next((w for w in operation.finditer(story)
                            if (w.end() <= subject_in_body.start() or w.start() >= subject_in_body.end())
                            and COMMITMENT.search(story[max(0, w.start()-150):w.end()+150])),None)
        if not description:
            continue
        matches.append((group, main.group(), subject_in_body.group(), description.group()))
    return matches[0] if len(matches)==1 else None
