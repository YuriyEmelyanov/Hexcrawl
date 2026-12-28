"""Resolve unscreened Boomstarter launches with an explicit creative or civic deliverable."""
from pathlib import Path
import sys
import boomstarter_creator_budget as review
from boomstarter_scoped_offers import MIXED

OUTPUTS = [
    ("theatre_performance",
     r"постанов\w* (?:спектакл\w*|пьес\w*|мюзикл\w*|опер\w*)|показ\w* спектакл\w*|премьер\w* (?:спектакл\w*|пьес\w*|мюзикл\w*)|поставить (?:спектакль|пьесу|мюзикл)",
     r"репетици\w*|театральн\w* сцен\w*|актерск\w* состав\w*|актер\w*|режиссер\w*|декораци\w*|сценограф\w*"),
    ("public_art_exhibition",
     r"(?:открыт\w*|организова\w*|провести|проведен\w*) (?:персональн\w* |художественн\w* |фото\w* |музейн\w* )?выстав\w*|монтаж\w* экспозици\w*",
     r"выставочн\w* зал\w*|экспонат\w*|художественн\w* музе\w*|куратор\w*|багет\w*|экспозици\w*|фоторабот\w*"),
    ("animal_shelter",
     r"(?:постро\w*|строительств\w*|расшир\w*|открыт\w*|открыть|содержан\w*|ремонт\w*) (?:нов\w* |наш\w* )?(?:вольер\w*|приют\w* (?:для (?:кош\w*|собак\w*|животн\w*)))",
     r"корм\w*|ветеринар\w*|стерилизаци\w*|клет\w*|бездомн\w* животн\w*"),
    ("food_shop",
     r"(?:открыт\w*|открыть|запустить|запуск\w*|ремонт\w*|оснастить|оснащен\w*) (?:сво\w* |наш\w* |нов\w* )?(?:кофейн\w*|пекарн\w*|кондитерск\w*|сыроварн\w*|кафе|фермерск\w* магаз\w*)",
     r"печ\w*|кофемашин\w*|печь\w*|кухонн\w* оборудован\w*|меню|барист\w*|выпечк\w*|санитарн\w*|витрин\w*"),
    ("civic_physical_infrastructure",
     r"(?:постро\w*|строительств\w*|обустро\w*|ремонт\w*|отреставр\w*) (?:нов\w* |наш\w* )?(?:детск\w* площад\w*|спортивн\w* площад\w*|школьн\w* спортзал\w*|школьн\w* стадион\w*|пешеходн\w* мост\w*)",
     r"фундамент\w*|смет\w*|бетон\w*|стройматериал\w*|дренаж\w*|огражден\w*|резинов\w* покрыти\w*|асфальт\w*|качел\w*"),
    ("clinical_expenses",
     r"(?:оплат\w*|стоимост\w*|сбор\w* (?:средств\w* )?на) (?:мою |его |ее |её |курс\w* )?(?:операци\w*|реабилитаци\w*|лечени\w*|химиотерапи\w*|протезир\w*)",
     r"клиник\w*|госпитал\w*|лечащ\w* врач\w*|стационар\w*|реабилитационн\w* центр\w*|диагноз\w*|восстановлени\w* после"),
    ("public_artist_equipment",
     r"(?:закуп\w*|приобрет\w*|купить|покупк\w*) (?:для (?:нашей |моей )?студи\w*.{0,26})?(?:фортепиано|рояль|пианино|саксофон\w*|скрипк\w*|керамическ\w* печ\w*|гончарн\w* круг\w*|швейн\w* машин\w*)",
     r"ремесл\w*|композитор\w*|партитур\w*|тембр\w*|учебн\w* занят\w*|исполнител\w*|обжиг\w*|керамик\w*|глин\w*|вышив\w*|шить\w*"),
    ("physical_documentary_screening",
     r"(?:провести|организова\w*|организовать|билет\w* на|аренд\w* зал\w* для) (?:благотворительн\w* |премьерн\w* |открыт\w* )?(?:кинопоказ\w*|показ\w* фильм\w*|показ\w* документальн\w* фильм\w*)",
     r"кинотеатр\w*|режиссер\w*|режиссёр\w*|зрител\w*|премьер\w*|экранизаци\w*"),
    ("education_real_enrollment",
     r"(?:оплат\w*|финанс\w*|деньг\w* на|средств\w* на) (?:моё |мое |его |её |ее )?(?:обучени\w*|уч[её]б\w*|учебн\w* программ\w*|стажировк\w*) (?:в |у |на )",
     r"университет\w*|академи\w*|поступ\w*|стипенди\w*|семестр\w*|диплом\w*|обучени\w* за рубежом"),
    ("food_training_or_growing_equipment",
     r"(?:купить|строительств\w*|строим|закуп\w*|монтаж\w*|приобрет\w*) (?:нов\w* |наш\w* )?(?:теплиц\w*|пасек\w*|уль[ий]\w*|доильн\w* аппарат\w*|сепаратор\w*|хлебопекарн\w* печ\w*)",
     r"растени\w*|урожай\w*|рассад\w*|пч[её]л\w*|м[её]д\w*|молок\w*|коров\w*|хлебопечени\w*|выпечк\w*"),
    ("sports_team_travel",
     r"(?:финанс\w*|оплат\w*|наша|нашу|средств\w* на) (?:поездк\w*|перел[её]т\w*) (?:в|на) (?:чемпионат\w*|соревновани\w*|кубок\w*)",
     r"спортсмен\w*|тренер\w*|спортивн\w* команд\w*|трениров\w*|спортивн\w* клуб\w*|аккредитаци\w*"),

]
FUNDING = review.rx(r"цел[ьи] (?:сбор\w*|проект\w*)|собира\w* (?:деньг\w*|средств\w*)|деньги пойдут|средства пойдут|нам (?:нужн\w*|необходимо)|помоги\w* (?:нам |мне )?|сбор (?:средств|денег)|ваша поддержка|просим (?:вас )?(?:помоч\w*|поддерж\w*)")
RULES = [(family, review.rx(name), review.rx(detail)) for family, name, detail in OUTPUTS]


def identify(row):
    title, pitch, story = (review.norm(row.get(key)) for key in ("title", "pitch", "story"))
    if len(story) < 280 or MIXED.search(" ".join((title, pitch, story))) or review.SCOPE.search(story):
        return None
    results = []
    for family, output, detail in RULES:
        lead = output.search(" ".join((title, pitch, story[:480])))
        if not lead:
            continue
        for anchor in FUNDING.finditer(story):
            target = output.search(story, max(0, anchor.start() - 50), min(len(story), anchor.end() + 85))
            if not target:
                continue
            other = next((value for value in detail.finditer(story) if
                          value.end() < min(anchor.start(), target.start()) or value.start() > max(anchor.end(), target.end())), None)
            if other:
                start, end = min(anchor.start(), target.start()), max(anchor.end(), target.end())
                results.append((family, lead.group(), anchor.group(), target.group(), other.group(), story[start:end + 35]))
                break
    return results[0] if len(results) == 1 else None


if __name__ == "__main__":
    review.identify = identify
    review.main(*map(Path, sys.argv[1:]))
