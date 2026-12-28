"""Recognize dedicated non-tabletop offers in the original Boomstarter capture."""
from pathlib import Path
import sys

import boomstarter_creator_budget as source


CROSSOVER = source.rx(
    r"ролев\w*|настол\w*|гекс\w*|миниатюр\w*|бестиар\w*|"
    r"колод\w* карт|подземель\w*|краудфандинг\w* для (?:игр|настол)|"
    r"редактор\w* карт|генератор\w* карт|генераци\w* карт|"
    r"картостро\w*|построени\w* карт|dungeons? and dragons?|"
    r"перезапус\w*|предыдущ\w* (?:сбор|кампани\w*)"
)
PAYMENT = source.rx(
    r"средств\w* (?:на|для|пойдут|будут)|собира\w* (?:на|деньги)|"
    r"деньг\w* (?:на|пойдут|нужны|будут)|цел\w* сбор\w*|"
    r"поддержите проект|необходим\w* (?:купить|закуп\w*|оплат\w*|для)|"
    r"помоги\w* (?:купить|оплат\w*|выпусти\w*|изда\w*|"
    r"открыть|провести|запустить)|сумм\w* (?:сбор\w*|денег)|"
    r"сбор (?:на|для)|\d+\s*(?:рублей|рубля|руб)"
)
DIRECT = {
    "school_facility_and_supplies": (
        r"хореографическ\w* класс\w*|школьн\w* кабинет\w*|компьютерн\w* класс\w*|"
        r"спортивн\w* зал\w*|школьн\w* библиотек\w*|класс\w* хореографи\w*|"
        r"студи\w* хореографи\w*",
        r"купить\s+(?:нов\w* |\d+ )?(?:жалюзи|ноутбук\w*|компьютер\w*|"
        r"спортивн\w* инвентар\w*|скаме\w*|станк\w*|зеркал\w*)|"
        r"закуп\w* (?:учебник\w*|учебн\w* оборудовани\w*|ноутбук\w*|"
        r"компьютер\w*|спортинвентар\w*|спортивн\w* инвентар\w*)|"
        r"установ\w* (?:зеркал\w*|жалюзи|турник\w*|хореографическ\w* станк\w*)",
    ),
    "fixed_reader_reference": (
        r"разговорник\w*|фотоальбом\w*|арт.гид\w*|путеводител\w*|настенн\w* календар\w*|"
        r"печатн\w* журнал\w*|детск\w* сказк\w*|книжк\w*.раскраск\w*|сборник\w* рецептов",
        r"печат\w* тираж\w*|тираж\w* (?:в |перв\w* )?\d+\s*экземпляр\w*|"
        r"перв\w* тираж\w*|стоимост\w* печати|верстк\w* и печат\w*|"
        r"на печать (?:книг\w*|журнал\w*|альбом\w*|тираж\w*|календар\w*)|"
        r"печать (?:первых|первого) \d+\s*экземпляр\w*|оплат\w* типограф\w*",
    ),
    "real_sports_event": (
        r"спортивн\w* соревнован\w*|(?:детск\w*|городск\w*) (?:чемпионат\w*|турнир\w*)|"
        r"конкурс\w* гимнаст\w*|(?:сборн\w*|команд\w*) по (?:футбол\w*|баскетбол\w*|хокке\w*|плавани\w*)",
        r"аренд\w* (?:стадион\w*|катк\w*|бассейн\w*|спортивн\w* зал\w*)|"
        r"закуп\w* спортивн\w* форм\w*|регистрационн\w* взнос\w*|"
        r"оплат\w* (?:спортивн\w* форм\w*|стартов\w* взнос\w*)",
    ),
}
DIRECT = {label: (source.rx(subject), source.rx(action)) for label, (subject, action) in DIRECT.items()}
SOFTWARE = source.rx(
    r"видеоигр\w*|компьютерн\w* игр\w*|мобильн\w* игр\w*|"
    r"игр\w* для (?:пк|android|ios|windows)|"
    r"платформер\w*|шутер\w*|кликер\w* для (?:android|ios)"
)
RUNTIME = source.rx(
    r"на (?:android|ios|steam|windows phone|windows|playstation \d|xbox one)|"
    r"для (?:пк|android|ios|windows|playstation \d|xbox one)|"
    r"steam greenlight|app store|google play|windows store"
)
EXECUTION = source.rx(
    r"движ\w* unity|на unity|unreal engine|скача\w* (?:демо|игрово\w* клиент\w*)|"
    r"игрово\w* клиент\w*|клавиш\w* (?:wasd|управлени\w*)|"
    r"поддерж\w* геймпад\w*|сенсорн\w* управлени\w*|"
    r"установ\w* (?:приложени\w*|игр\w*) на|десктопн\w* верси\w*"
)
EDITOR = source.rx(
    r"редактор\w* (?:уровн\w*|сценари\w*|кампани\w*|игр\w*)|"
    r"(?:созда\w*|редактиру\w*|рису\w*) (?:свои|собственн\w*) (?:карт\w*|игр\w*)"
)


def identify(row):
    title, pitch, story = (source.norm(row.get(key)) for key in ("title", "pitch", "story"))
    if len(story) < 280 or CROSSOVER.search(" ".join((title, pitch, story))):
        return None
    header = title + " " + pitch
    if not EDITOR.search(story):
        medium = SOFTWARE.search(header)
        runtime = RUNTIME.search(header + " " + story)
        control = EXECUTION.search(story)
        if medium and runtime and control:
            excerpt = story[max(0, control.start() - 70):control.end() + 130]
            return ("standalone_executable_game", medium.group(), header, runtime.group(), control.group(), excerpt)
    results = []
    for label, (subject, activity) in DIRECT.items():
        name = subject.search(header + " " + story[:320])
        if not name:
            continue
        for anchor in PAYMENT.finditer(story):
            excerpt = story[max(0, anchor.start() - 70):anchor.end() + 150]
            if cost := activity.search(excerpt):
                results.append((label, name.group(), anchor.group(), cost.group(), "creator expense tied to the named purpose", excerpt))
                break
    return results[0] if len(results) == 1 else None


if __name__ == "__main__":
    source.identify = identify
    source.main(*map(Path, sys.argv[1:]))
