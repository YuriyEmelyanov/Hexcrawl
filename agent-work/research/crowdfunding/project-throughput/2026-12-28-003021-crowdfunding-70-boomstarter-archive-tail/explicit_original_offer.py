"""Find unambiguous original creator offers omitted by the historical rules."""
import re

FUNDED = re.compile(
    r"(?i)\b(?:собира(?:ем|ю) (?:средств\w*|деньги)|сбор\w* средств\w*|"
    r"собранн\w* средств\w*|собира(?:ем|ю) на|финансировани\w*|"
    r"нам (?:нуж\w+|необходим\w+)|наша цель|"
    r"(?:наш|мой) проект|цель проекта|будут потрачены|"
    r"средства (?:пойдут|будут направлены)|ваша поддержка|"
    r"с вашей помощью|на что пойдут|запуск проекта)\b"
)

# The short original offer specifies the funded purpose. The authored story must
# independently confirm the product family and identify the commitment or use of funds.
PATTERNS = [
    (
        "published_linear_reading_work",
        r"книжк\w* с картинками|(?:бумажн\w*|печатн\w*) книг\w* (?:для чтения|для дошкольников|стихов)|книг\w* (?:сказок|воспоминаний|с иллюстрациями)|"
        r"сборник\w* (?:лирическ\w* )?стих\w*|литературн\w* журнал\w*|"
        r"издани\w* (?:художественн\w* |печатн\w* |электронн\w* )?(?:роман\w*|повест\w*|поэм\w*)",
        r"тираж\w*|типограф\w*|публикаци\w*",
    ),
    (
        "specified_fixed_film_production",
        r"пересъ[её]м\w* сцен\w*|с[ъь][её]м\w* (?:[а-яё]+ ){0,3}(?:фильм\w*|сцен\w*|клип\w*|видеоклип\w*)|"
        r"завершени\w* съ[её]мок|демонстраци\w* фильма|"
        r"короткометражн\w* (?:игровая )?кинокартин\w*|экранизаци\w* (?:роман\w*|повест\w*)",
        r"постпродак\w*|монтаж\w*|режисс[её]р\w*|съ[её]м\w*",
    ),
    (
        "specific_retail_or_food_premises",
        r"запуск кофейни|открыва\w* кофейн\w*|откры\w* (?:сво\w* |перв\w* )?(?:кофейн\w*|пекарн\w*|булочн\w*)|"
        r"строительств\w* рыбоводческ\w* комплекс\w*|комплекс\w*[, ]+для разведения рыб|"
        r"производств\w* (?:фруктов\w* пастил\w*|кофейн\w* напит\w*|фермерск\w* сыр\w*)",
        r"продаж\w*|производств\w*|поставщи\w*|работник\w*|откры\w*|куп\w*|закуп\w*",
    ),
    (
        "explicit_clinic_and_veterinary_work",
        r"строительств\w* центр\w* паллиативн\w* помощи|"
        r"ветеринарн\w* (?:госпитал\w*|стерилизаци\w*)|"
        r"строительств\w* реабилитационн\w* центр\w*|"
        r"оборудовани\w* ветеринарн\w* (?:госпитал\w*|кабинет\w*)",
        r"медицинск\w*|клиник\w*|расход\w*|больниц\w*|лечени\w*|животн\w*",
    ),
    (
        "specific_physical_household_or_professional_hardware",
        r"систем\w* хранени\w* продуктов|контейнер\w* для хранения продуктов|"
        r"опытн\w* образ\w* цифров\w* приборн\w* панел\w*|"
        r"цифров\w* приборн\w* панел\w*|"
        r"светоотражающ\w* велосипедн\w* (?:сумк\w*|жилет\w*)|"
        r"производств\w* (?:пианино|ортопедическ\w* стел\w*|чехл\w* для смартфон\w*)|"
        r"защитн\w* маски с классом защиты ffp2|"
        r"маск\w* (?:медицинск\w*|респиратор\w*)",
        r"прототип\w*|производств\w*|оборудовани\w*|изготов\w*|фильтрац\w*|"
        r"покуп\w*|компонент\w*",
    ),
    (
        "specified_live_performance_or_exhibition",
        r"молод[её]жн\w* фестиваль искусств|организаци\w* фестивал\w* живой музыки|"
        r"организ\w* (?:и провести )?(?:опен[ -]?эйр|концерт\w* живой музыки)|"
        r"персональн\w* выстав\w* живописи|"
        r"фотовыстав\w* (?:портрет\w*|пейзаж\w*)",
        r"прове(?:сти|дени\w*)|сцен\w*|выступлени\w*|выстав\w*|зал\w*",
    ),
]
PATTERNS = [(label,re.compile(r"\b(?:"+item+r")\b",re.I),
             re.compile(r"\b(?:"+delivery+r")\b",re.I)) for label,item,delivery in PATTERNS]


def explicit_offer(title,pitch,story):
    brief=title+" "+pitch
    if not FUNDED.search(story):
        return None
    clauses=re.split(r"(?<=[.!?;])\s+",story)
    evidence=[]
    for label, item, delivery in PATTERNS:
        product=item.search(brief)
        if not product or not delivery.search(story):
            continue
        passage=next((clause for clause in clauses
                      if item.search(clause) and (FUNDED.search(clause) or delivery.search(clause))),None)
        if passage:
            match=item.search(passage)
            words=passage[:match.start()].split()[-5:]+match.group().split()+passage[match.end():].split()[:7]
            evidence.append({"rule":"explicit_native_funded_"+label,
                             "exact_product":product.group(),
                             "original_description_witness":" ".join(words)})
    return evidence[0] if len(evidence)==1 else None
