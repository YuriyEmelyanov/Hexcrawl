"""Reconcile native Boomstarter projects and apply explicit original-offer rules."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re

from screen_startmen import offer, RISK
from explicit_original_offer import explicit_offer

TOPICAL= re.compile(
    r"(?i)\b(?:настольн\w*|ролев\w*|гекскро\w*|гексаго\w*|гекс\w*|гексов\w*|"
    r"гексагональн\w*|таблетоп\w*|dungeons? and dragons|d[&n]d|ttrpg|rpg|pathfinder|"
    r"mausritter|hexcrawl|shadowdark|hexagonal|tabletop|wargame|олдскульн\w*|"
    r"подземел\w*|сеттинг\w*|карта (?:ми[рр]а|региона|гексов|приключени\w*)|"
    r"страт[еэ]гическая игра|игровые правила|правила игры|игра с мастером|"
    r"генератор[а-я]* (?:карт|мира)|приключение на двоих|"
    r"перезапуск\w*|повторн\w* (?:сбор|кампани\w*)|"
    r"другой краудфандинговый|повторяем сбор|новый сбор на тот же|втор\w* попытк\w*|"
    r"интерактивн\w* (?:фильм|кино|сериал)|виртуальн\w* реальност\w*)\b"
)

def rule(label, item, proof):
    return label,re.compile(r"\b(?:"+item+r")\b",re.I),re.compile(r"\b(?:"+proof+r")\b",re.I)


RULES=(
    rule("documentary_or_feature_film",
         r"(?:документальн\w*|художественн\w*|короткометражн\w*|полнометражн\w*) (?:кино)?фильм\w*|"
         r"кинокартин\w*|короткометражн\w* кино|анимационн\w* (?:фильм\w*|сериал\w*)|"
         r"режисс[её]рск\w* дебют\w*|анимационн\w* короткометражк\w*",
         r"съ[её]м\w*|кинопрокат\w*|камер\w*|монтаж\w*|оператор\w*|режисс[её]р\w*|"
         r"постпродак\w*|акт[её]р\w*|фестивал\w*|экранизац\w*|сценари\w*|прем[ьи]ер\w*|"
         r"производств\w* фильм\w*|снима\w*|снял\w*|премьер\w*|снят\w*"),
    rule("physical_reading_work",
         r"издани\w* книг\w*|изда\w* (?:нов\w* |перв\w* |детск\w* |мо\w* )?книг\w*|"
         r"книжн\w* (?:тираж\w*|сери\w*|издани\w*)|сборник\w* (?:стих\w*|очерк\w*|"
         r"поэзи\w*|рассказ\w*|новелл\w*|рецепт\w*)|автобиографи\w*|книг\w* (?:стих\w*|рецепт\w*)|"
         r"детск\w* книг\w*|повест\w*|текст\w* роман\w*|фотокниг\w*|альманах\w*",
         r"типограф\w*|издательств\w*|облож\w*|тираж\w*|иллюстрац\w*|страниц\w*|"
         r"печат\w*|экранизац\w*|сборник\w*|чита\w*|сюжет\w*|роман\w*|автор\w*|ISBN"),
    rule("studio_music_or_film_score",
         r"дебютн\w* альбом\w*|альбом\w* (?:музык\w*|групп\w*|пес\w*|на винил\w*)|"
         r"винил\w* пластин\w*|музыкальн\w* альбом\w*|саундтрек\w*|запис\w* альбом\w*|"
         r"запис\w* пластин\w*|записать (?:наш\w* |перв\w* |нов\w* )?альбом\w*|"
         r"сведени\w* и мастеринг\w*",
         r"запис\w*|вокал\w*|звукорежисс[её]р\w*|сведени\w*|аранжиров\w*|"
         r"композиц\w*|студи\w*|трек\w*|музык\w*|пес\w*|диск\w*|пластин\w*"),
    rule("public_performance_exhibition",
         r"фотовыстав\w*|выставк\w* (?:фот\w*|рисунк\w*|живопис\w*)|"
         r"организаци\w* выстав\w*|театральн\w* (?:спектакл\w*|постанов\w*)|"
         r"постанов\w* спектакл\w*|мюзикл\w*|сценическ\w* представл\w*|"
         r"организаци\w* концерт\w*|концерт\w* зал\w*",
         r"зрител\w*|декораци\w*|сцен\w*|аренд\w*|репетиц\w*|театрал\w*|"
         r"костюм\w*|акт[её]р\w*|музык\w*|оркестр\w*|представл\w*|экспозици\w*|"
         r"фотограф\w*|галере\w*|монтаж\w*|выставочн\w*"),
    rule("direct_benefit_or_facilities",
         r"приют\w* (?:для |бездомн\w* )?(?:животн\w*|собак\w*|кош\w*)|"
         r"ветеринарн\w* (?:лечени\w*|клиник\w*|оборудован\w*)|"
         r"реабилитаци\w* (?:реб[её]нк\w*|после операци\w*|детей)|"
         r"реконструкци\w* (?:здани\w*|спортзал\w*|больниц\w*)|"
         r"детск\w* (?:спортивн\w* |игров\w* )?площадк\w*|"
         r"инвалидн\w* (?:коляск\w*|кресл\w*)|благотворительн\w* столов\w*",
         r"помо\w+|лечени\w*|корм\w*|подопечн\w*|операци\w*|куп\w*|"
         r"постро\w*|ремонт\w*|ветеринар\w*|вакцин\w*|реабилитаци\w*|"
         r"оплат\w*|строительств\w*|собира\w*"),
    rule("physical_equipment_or_real_service",
         r"столярн\w* мастерск\w*|гончарн\w* мастерск\w*|кондитерск\w* (?:производств\w*|мастерск\w*)|"
         r"оборудован\w* (?:для пекарн\w*|для студи\w*|для производств\w*)|"
         r"кухонн\w* (?:нож\w*|оборудован\w*|гаджет\w*)|производств\w* шоколад\w*|"
         r"велосипедн\w* (?:фонар\w*|сум\w*|аксессуар\w*)|светодиодн\w* светильник\w*|"
         r"керамическ\w* (?:посуд\w*|круж\w*|ваз\w*)|термокруж\w*|"
         r"пошив\w* (?:одежд\w*|футбол\w*)|производств\w* (?:обув\w*|одежд\w*|мебел\w*)",
         r"покуп\w*|аренд\w*|изготов\w*|станок\w*|откры\w*|помещени\w*|"
         r"куп\w*|поддерж\w*|выпуск\w*|ручн\w*|материал\w*|"
         r"финанс\w*|заработ\w*|использован\w*|установ\w*|ручн\w*"),
    rule("named_print_and_reader_audience",
         r"тираж\w* книг\w*|издани\w* роман\w*|издани\w* (?:поэтическ\w* |авторск\w* )?сборник\w*|"
         r"поэтическ\w* (?:сборник\w*|альбом\w*)|психологическ\w* роман\w*|"
         r"детективн\w* роман\w*|биографическ\w* книг\w*|автобиографическ\w* роман\w*|"
         r"учебн\w* пособ\w*|публикаци\w* сборник\w*|перевод\w* сборник\w*",
         r"читател\w*|перевод\w*|редактур\w*|изда\w*|рассказ\w*|воспоминани\w*|"
         r"публикаци\w*|рисунк\w*|печат\w*|перепл[её]т\w*|книжн\w* сери\w*|"
         r"презентаци\w* книги|иллюстрац\w*|пагинац\w*|страниц\w*"),
    rule("local_venue_or_facility",
         r"строительств\w* (?:байк.парк\w*|спортзал\w*|теплиц\w*|детск\w* площадк\w*)|"
         r"велопарк\w*|горнолыжн\w* курорт\w*|кинологическ\w* площадк\w*|"
         r"круглогодичн\w* теплиц\w*|уличн\w* тренаж[её]р\w*|"
         r"ремонт\w* (?:учебн\w* зал\w*|школ\w*|помещени\w*|крыши)|"
         r"столов\w* для бездомн\w*|обр[её]зк\w* (?:парков\w*|больничн\w* дерев\w*)",
         r"финанс\w*|стро\w*|зал\w*|благоустройств\w*|территор\w*|"
         r"оборудован\w*|помещени\w*|тр[еэ]ниров\w*|куп\w*|расход\w*|"
         r"монтир\w*|расчист\w*|город\w*|приобрет\w*"),
    rule("specific_physical_household_or_vehicle_product",
         r"автомобильн\w* коврик\w*|коврик\w* для автомобил\w*|наручн\w* час\w*|"
         r"настенн\w* зарядн\w* устройств\w*|USB розетк\w*|"
         r"послойной печати на 3Д принтере|деревянн\w* сувенир\w*|"
         r"нагревател\w* для бани|тестомесильн\w* машин\w*|"
         r"чехл\w* для (?:телефон\w*|ноутбук\w*|очк\w*)|"
         r"термобель[еья]\w*|отопительн\w* панел\w*|"
         r"открывалк\w*|многоразов\w* мешочк\w*|съ[её]мн\w* лезви\w*",
         r"собир\w*|выпуст\w*|произв\w*|изготов\w*|куп\w*|"
         r"впит\w*|стоимост\w*|предзаказ\w*|спроект\w*|металл\w*|"
         r"серийн\w*|встро\w*|дерев\w*|пластик\w*|"
         r"температур\w*|заряд\w*|печат\w*|углерод\w*"
         ),
    rule("named_edible_food_or_preparation",
         r"торт\w* (?:со сливочн\w*|с ягодн\w*|с начинк\w*)|"
         r"новогодн\w* торт\w*|авторск\w* торт\w*|"
         r"картофельн\w* чипс\w*|кондитерск\w* издели\w*|пекарн\w*|"
         r"молочн\w* продукт\w*|фермерск\w* сыр\w*|кофейн\w* фестиваль|"
         r"пасек\w*|кондитерск\w* цех\w*",
         r"вкусов\w*|начин\w*|ягод\w*|безлактозн\w*|"
         r"производств\w*|дегустац\w*|пригот(?:ов|ав)\w*|"
         r"выпеч\w*|цех\w*|ингредиент\w*|обжарк\w*|"
         r"поддерж\w*|закуп\w*|откры\w*|печ[ьёе]\w*"),
    rule("documented_charitable_material_purchase",
         r"стерилизаци\w* (?:бездомн\w* |кош\w* |собак\w* )?(?:бездомн\w* |собак\w*|животн\w*)|"
         r"ящик\w* для (?:сбора )?пожертвован\w*|покраск\w* стен\w*|"
         r"роспис\w* стен\w*|помощ\w* ветеранам|"
         r"школ\w* спортивн\w* (?:танц\w*|гимнастик\w*)",
         r"куп\w*|корм\w*|лечени\w*|больниц\w*|ветеринар\w*|"
         r"волонт[её]р\w*|помог\w*|закуп\w*|изготов\w*|"
         r"краск\w*|покрыти\w*|линолеум\w*|расход\w*|сбор средств"),
    rule("named_decorative_artwork",
         r"авторск\w* открыт\w*|фотоальбом\w*|художественн\w* фотокниг\w*|"
         r"авторск\w* эко.пано\w*|авторск\w* панно\w*|фотообои\w*|"
         r"художественн\w* плакат\w*|печатн\w* картин\w*|"
         r"фотографическ\w* альбом\w*|серия фотографи\w*",
         r"печат\w*|тираж\w*|пейзаж\w*|экспозици\w*|галере\w*|"
         r"утепл\w*|отделк\w*|холст\w*|интерьер\w*|ламин\w*|"
         r"иллюстрац\w*|бумаг\w*|рамк\w*|выставк\w*|"
         r"расход\w*|портрет\w*|полиграф\w*"),
    rule("specific_professional_app_or_tutorial",
         r"(?:мобильн\w*|цифров\w*) приложени\w*|"
         r"онлайн\w* (?:сервис\w*|платформ\w*)|социальн\w* сет\w*|"
         r"специализированн\w* веб.сайт\w*",
         r"бронир\w* (?:отел\w*|гостиниц\w*|ресторан\w*)|"
         r"печать (?:ваших |своих )?фотографи\w*|"
         r"заказыва\w* (?:доставк\w* еды|продукт\w*|медицинск\w* консультац\w*)|"
         r"уч[её]т\w* (?:калори\w*|финансов\w* операц\w*)|"
         r"провер\w* качеств\w* бензин\w*|"
         r"онлайн.консультаци\w* врач\w*|уч[её]бн\w* пособ\w*|"
         r"программа подготовки бухгалтер\w*"),

    rule("linear_recorded_music_video",
         r"музыкальн\w* клип\w*|съ[её]м\w* (?:музыкальн\w* |нов\w* )?клип\w*|"
         r"сним\w* (?:наш\w* |нов\w* )?клип\w*|клип\w* (?:на песн\w*|для групп\w*|на композиц\w*)|"
         r"производств\w* видеоклип\w*",
         r"съ[её]м\w*|оператор\w*|кинокамер\w*|монтаж\w*|запис\w*|студи\w*|"
         r"пес\w*|оркестр\w*|музык\w*|продюсер\w*|режисс\w*|сценари\w*|"
         r"ролик\w*|акт[её]р\w*|вокал\w*|радиостанц\w*"),
    rule("published_nonfiction_or_fixed_narrative",
         r"нов\w* (?:детективн\w* |историческ\w* )?роман\w*|"
         r"печатн\w* (?:книг\w*|выпуск\w*|сборник\w*)|переиздани\w* (?:книг\w*|роман\w*)|"
         r"литературн\w* альманах\w*|литературн\w* журнал\w*|"
         r"фантастическ\w* повест\w*|презентаци\w* книг\w*|"
         r"издани\w* дневник\w*|книг\w* воспоминани\w*|"
         r"биографи\w* (?:писател\w*|художник\w*|музыкант\w*)",
         r"читател\w*|перевод\w*|редактур\w*|издатель\w*|"
         r"рассказ\w*|воспоминани\w*|публикаци\w*|рисунк\w*|"
         r"печат\w*|перепл[её]т\w*|книжн\w* сери\w*|"
         r"иллюстрац\w*|страниц\w*|типограф\w*|корректор\w*"),
    rule("specified_assistance_or_non_game_venue",
         r"домашн\w* музе\w*|реставраци\w* церк\w*|восстановлени\w* храм\w*|"
         r"открыти\w* кофейн\w*|первая кофейн\w*|строительств\w* мастерск\w*|"
         r"покупк\w* медицинск\w* оборудован\w*|оборудован\w* реабилитационн\w* центр\w*|"
         r"поддержк\w* бездомн\w* животн\w*|приют\w* для кош\w*|"
         r"питомник\w* для собак\w*|строительств\w* вольер\w*|"
         r"ремонт\w* крыш\w*|техническ\w* оснащени\w* школ\w*",
         r"стро\w*|предостав\w*|фундамент\w*|ремонт\w*|волонт[её]р\w*|"
         r"оборудован\w*|закуп\w*|обустройств\w*|ветеринар\w*|"
         r"откры\w*|помещени\w*|пластиков\w*|покрыти\w*|"
         r"материал\w*|работник\w*|подопечн\w*|детск\w*"),
    rule("physical_craft_consumer_offer",
         r"кожан\w* (?:кошел[её]к\w*|сумк\w*|рем[её]нь\w*)|"
         r"маникюрн\w* (?:набор\w*|оборудован\w*)|"
         r"оригинальн\w* арома[ -]?свеч\w*|"
         r"натуральн\w* (?:мыло|косметик\w*)|"
         r"парфюмери\w* ручн\w* работ\w*|"
         r"керамическ\w* (?:кружк\w*|чайник\w*|горш\w*)|"
         r"эко[ -]?сумк\w*|городск\w* рюкзак\w*|"
         r"футболк\w* ручн\w*|гравировк\w* на дерев\w*|"
         r"цветочн\w* горш\w*|декоративн\w* светильник\w*",
         r"кож\w*|пошив\w*|дерев\w*|материал\w*|ткан\w*|"
         r"изготов\w*|керами\w*|использ\w*|упак\w*|ручн\w*|"
         r"воск\w*|аромат\w*|производ\w*|швей\w*|перерабат\w*"),

    rule("independent_published_graphic_narrative",
         r"графическ\w* роман\w*|графическ\w* повест\w*|графическ\w* новелл\w*|"
         r"печатн\w* выпуск\w* комикс\w*|альбом\w* иллюстрац\w*|"
         r"книг\w* сказ\w*|энциклопеди\w* (?:растени\w*|животн\w*|оружи\w*|"
         r"архитектур\w*|автомобил\w*|домашн\w* животн\w*)",
         r"печат\w*|издатель\w*|тираж\w*|страниц\w*|шрифт\w*|"
         r"выпуск\w*|рассказ\w*|художник\w*|сценари\w*|оригинальн\w* иллюстрац\w*|"
         r"чернов\w* рисунк\w*|текст\w*|эпизод\w*|рукопис\w*|облож\w*"),
    rule("independent_studio_album_or_media",
         r"студи[йй]н\w* альбом\w*|студи\w* звукозапис\w*|"
         r"цифров\w* альбом\w*|сольн\w* альбом\w*|"
         r"диск\w* (?:на компак\w*|пес\w*|музык\w*)|"
         r"снимем клип\w*|мультфильм\w*",
         r"студи\w*|запис\w*|музык\w*|композиц\w*|сведени\w*|"
         r"мастеринг\w*|инструмент\w*|мелоди\w*|пес\w*|артист\w*|"
         r"режисс\w*|продюсер\w*|сериал\w*|съ[её]м\w*|прокат\w*|анимаци\w*"),
    rule("open_real_education_or_performance_facility",
         r"школ\w* (?:вокальн\w*|вокал\w*|балет\w*|цирков\w*|кулинар\w*|танц\w*|"
         r"воздушн\w* гимнастик\w*|спортивн\w* гимнастик\w*)|"
         r"урок\w* (?:ирландск\w* танц\w*|вокал\w*|живопис\w*)|"
         r"театральн\w* круж\w*|Открыти\w* музыкальн\w* школ\w*",
         r"заняти\w*|аренд\w*|мастер.класс\w*|откры\w*|"
         r"дет\w*|заведени\w*|постро\w*|оборудован\w*|"
         r"школьн\w*|воспитан\w*|урок\w*|педагог\w*|"
         r"учебн\w*|творческ\w*|наград\w*"),
    rule("finished_durable_consumer_artifact",
         r"светоотражающ\w* пл[её]нк\w*|винилов\w* светоотражающ\w*|"
         r"дизайнерск\w* постельн\w* бель\w*|городск\w* рюкзак\w*|"
         r"рюкзак\w* для (?:город\w*|поход\w*)|"
         r"лимитированн\w* наручн\w* час\w*|"
         r"самодельн\w* игрушк\w* (?:из дерев\w*|из ткан\w*)|"
         r"набор\w* (?:ювелир\w*|почтов\w*|сувенир\w*)|"
         r"декоративн\w* монет\w*",
         r"материал\w*|металл\w*|ткан\w*|обрабаты\w*|"
         r"краск\w*|отраж\w*|нанос\w*|дерев\w*|"
         r"гаранти\w*|удобств\w*|производ\w*|достав\w*|"
         r"физическ\w*|отчекан\w*|мягк\w*|ручн\w*"),

)


DIGITAL_FORMAT=re.compile(
    r"(?i)\b(?:видеоигр\w*|компьютерн\w* игр\w*|браузерн\w* (?:онлайн[ -])?игр\w*|"
    r"мобильн\w* (?:онлайн[ -])?игр\w*|экшен.rpg|MMORPG|PC.app)\b"
)
DIGITAL_EXECUTION=re.compile(
    r"(?i)\b(?:Steam|Google Play|App Store|Android|Windows|iPhone|"
    r"macOS|Linux|игров\w* клиент\w*|браузер\w*|серверн\w* приложени\w*|"
    r"графическ\w* движок\w*|игров\w* сервер\w*|скомпилир\w*|код игр\w*)\b"
)
DIGITAL_SCOPE_DOUBT=re.compile(
    r"(?i)\b(?:настольн\w*|шестигранн\w*|гекскро\w*|"
    r"виртуальн\w* стол\w*|редактор\w* карт\w*|генератор\w* карт\w*|"
    r"создава\w* карт\w*|инструмент\w* для ведущ\w*|"
    r"печатн\w* (?:правил\w*|компонент\w*)|tabletop|worldbuilding tool|"
    r"выгруз\w* карт\w*|экспорт\w* карт\w*|создава\w* мир\w*|"
    r"перезапуск\w*|втор\w* попытк\w*)\b"
)


def digital_delivery(primary):
    brief=" ".join((primary["title"],primary["pitch"]))
    whole=brief+" "+primary["story"]
    item=DIGITAL_FORMAT.search(brief)
    witness=DIGITAL_EXECUTION.search(primary["story"]) or DIGITAL_EXECUTION.search(brief)
    if item and witness and not DIGITAL_SCOPE_DOUBT.search(whole):
        return {"rule":"author_confirmed_digital_game_delivery",
                "exact_product":item.group(),
                "original_description_witness":witness.group()}
    return None


def non_target(primary):
    title=primary["title"]
    pitch=primary["pitch"]
    story=primary["story"]
    if TOPICAL.search(" ".join((title,pitch,story))):
        return None,"tabletop_or_mixed_scope_hold"
    short=" ".join((title,pitch))
    if not RISK.search(short):
        proposal,_=offer({"title":title,"pitch":pitch})
        if proposal:
            return {**proposal,"rule":proposal["rule"].replace("tracker","native_boomstarter")},None
    selected=[]
    for label, item, proof in RULES:
        matched=item.search(short)
        if not matched:
            continue
        independent=proof.search(story)
        if not independent:
            independent=next((x for x in proof.finditer(short)
                              if x.end()<=matched.start() or x.start()>=matched.end()),None)
        if independent:
            trail=independent.string[max(0,independent.start()-35):independent.end()+55]
            selected.append({"rule":"original_boomstarter_funded_"+label,
                             "exact_product":matched.group(),
                             "original_description_witness":trail})
    equivalent={"named_print_and_reader_audience":"physical_reading_work",
                "published_nonfiction_or_fixed_narrative":"physical_reading_work",
                "independent_published_graphic_narrative":"physical_reading_work",
                "independent_studio_album_or_media":"studio_music_or_film_score",
                "open_real_education_or_performance_facility":"local_venue_or_facility",
                "finished_durable_consumer_artifact":"specific_physical_household_or_vehicle_product",
                "linear_recorded_music_video":"studio_music_or_film_score",
                "named_edible_food_or_preparation":"specific_food_or_drink",
                "specified_assistance_or_non_game_venue":"direct_benefit_or_facilities",
                "physical_craft_consumer_offer":"specific_physical_household_or_vehicle_product"}
    if selected and len({equivalent.get(x["rule"].removeprefix("original_boomstarter_funded_"),
                             x["rule"].removeprefix("original_boomstarter_funded_")) for x in selected})==1:
        return selected[0],None
    if not selected:
        corroborated=explicit_offer(title,pitch,story)
        if corroborated:
            return corroborated,None
    return None,"multiple_distinct_funded_forms" if selected else "offer_still_insufficient"


def read(path):
    with path.open() as file:
        yield from map(json.loads,file)


def write(path, records):
    with path.open("w") as file:
        for record in records:
            print(json.dumps(record,ensure_ascii=False),file=file)


def main(args):
    folder=args.folder
    known=set(json.loads((folder/"credited-native-before.json").read_text()))
    outcomes=defaultdict(list)
    transport=Counter()
    for row in read(args.frozen):
        transport[row["status"]]+=1
        fallback=row.get("final_url","")
        effective=re.search(r"/web/(\d{14})",fallback)
        if row["status"]=="ready_to_review" and effective and "20120821000000"<=effective.group(1)<"20261204000000":
            outcomes[row["native_id"]].append(row)
    exact_offers = defaultdict(set)
    stable_routes = defaultdict(set)
    for project, observations in outcomes.items():
        for r in observations:
            stable_routes[r["canonical_route"]].add(project)
            title, pitch = (re.sub(r"[^\w]+"," ",r[key].casefold()).strip()
                            for key in ("title","pitch"))
            if len(title)>=10 and len(pitch)>=45:
                exact_offers[title,pitch].add(project)
    identity_conflicts={n for group in (*stable_routes.values(),*exact_offers.values()) if len(group)>1 for n in group}
    decided, held, towns, failures = [], [], [], []
    for project, observations in outcomes.items():
        if project in identity_conflicts:
            held.append({**observations[0],"reason":"overlapping_exact_native_route_or_repeated_offer"})
            continue
        labels={r["outcome_evidence"] for r in observations}
        final_miss={"failed_explicit_final_state","closed_fixed_goal_below_target"}
        might_be_success=any(r["outcome_evidence"]=="successful" or (
            r.get("goal_rub") and r.get("pledged_rub") is not None
            and r["pledged_rub"]>=r["goal_rub"]) for r in observations)
        if labels & final_miss and not might_be_success:
            failures.append(next(r for r in observations if r["outcome_evidence"] in final_miss))
        if project in known:
            continue
        if len({r["canonical_route"].split("/")[-1] for r in observations})>1:
            held.append({**observations[0],"reason":"canonical_slug_variation_needs_alias_review"})
            continue
        best=max(observations,key=lambda r:(len(r["story"]),len(r["pitch"]),r["capture"]))
        digital=digital_delivery(best)
        if digital and not any(DIGITAL_SCOPE_DOUBT.search(" ".join((r["title"],r["pitch"],r["story"]))) for r in observations):
            decided.append({**best,**digital,"identity_kind":"first_party_archive_native_project_id",
                            "launch_period_lower_bound":"2012-08-21","launch_period_upper_bound":best["capture"][:8],
                            "status":"excluded_verified_native_funded_offer"})
            continue
        if any(TOPICAL.search(" ".join((r["title"],r["pitch"],r["story"]))) for r in observations):
            record=next(r for r in observations if TOPICAL.search(" ".join((r["title"],r["pitch"],r["story"]))))
            towns.append(record)
            held.append({**record,"reason":"tabletop_or_mixed_scope_hold"})
            continue
        proposal,why=non_target(best)
        if not proposal:
            held.append({**best,"reason":why})
            continue
        decided.append({**best,**proposal,"identity_kind":"first_party_archive_native_project_id",
                        "launch_period_lower_bound":"2012-08-21","launch_period_upper_bound":best["capture"][:8],
                        "status":"excluded_verified_native_funded_offer"})
    specific=json.loads((folder/"material-verified-candidates.json").read_text())["scope_decisions_by_native_id"]
    manually=set()
    for ident, decision in specific.items():
        project=int(ident)
        if project in known or project in identity_conflicts:
            continue
        source=next((r for r in outcomes.get(project,[]) if r["archive_url"]==decision["source"]),None)
        if not source:
            continue
        decided=[r for r in decided if r["native_id"]!=project]
        decided.append({**source,**decision,"identity_kind":"first_party_archive_native_project_id",
                        "launch_period_lower_bound":"2012-08-21","launch_period_upper_bound":source["capture"][:8],
                        "status":"excluded_verified_native_funded_offer"})
        manually.add(project)
    held=[r for r in held if r["native_id"] not in manually]
    write(folder/"boom-native-provisional.ndjson",decided)
    write(folder/"boom-native-holds-full.ndjson",held)
    write(folder/"boom-native-topical.ndjson",towns)
    write(folder/"boom-native-explicit-failed.ndjson",failures)
    known_prior_fails=sum(r["native_id"] in known for r in failures)
    rejected=Counter(r["reason"] for r in held)
    grouped=defaultdict(list)
    for r in decided:
        grouped[r["rule"]].append(r)
    rng=random.Random(384)
    sample=[{key:r.get(key) for key in ("native_id","title","pitch","rule","exact_product",
                                        "corroborating_description","original_description_witness","archive_url")}
            for rows in grouped.values() for r in rng.sample(rows,min(len(rows),args.sample))]
    write(folder/"boom-native-quality-sample.ndjson",sample)
    print(json.dumps({"read_transport":dict(transport),"native_launch_proved":len(outcomes),
                      "native_ids_matching_prior_verdicts":len(known & outcomes.keys()),
                      "screen_provisional":len(decided),"manual_primary_adjudications":len(manually),"holds":rejected,
                      "terminal_non_success_native_launches":len(failures),"terminal_non_success_previously_credited":known_prior_fails,
                      "by_rule":{k:len(v) for k,v in grouped.items()}},ensure_ascii=False))


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder",type=Path); cli.add_argument("frozen",type=Path)
    cli.add_argument("--sample",type=int,default=10)
    main(cli.parse_args())
