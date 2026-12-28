import collections
import gzip
import json
import re
import sys
import unicodedata
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("batch70")

def path(ref):
    return root / ref.replace("/", "__")

def rows(file):
    opener = gzip.open if str(file).endswith(".gz") else open
    with opener(file, "rt", encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]

def normalized(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(c)).replace("’", "'")

def title_key(value):
    value = re.sub(r"\b(?:отмененн\w*|перезапуск)\b", " ", normalized(value))
    return " ".join(re.findall(r"[^\W_]+", value))

def route(value):
    return re.sub(r"^https?://(?:www\.)?", "", value.casefold().split("?")[0].split("#")[0]).rstrip("/")

# A concrete authored format or object. Exact matched phrase is retained with the disposition.
# Any known language for a potentially mixed tabletop product blocks this automatic rule.
common_hold = re.compile(r"\b(?:rpg|ttrpg|hexcrawl|hex[ -]crawl|dnd|osr|dungeon|pathfinder|wargame|role[ -]?play\w*|[1-9]d(?:4|6|8|10|12|20)|lore|hexag\w*|d[&+]d|gamifi\w*|board[ -]?game|tabletop|gamebook|dice|miniatures?|jeu\w*|jouer|jouet\w*|jouabl\w*|роле\w*|настол\w*|игра\w*|игр\w*|игров\w*|подземель\w*|модуль|сценар\w*|фэнтез\w*|киберпан\w*|легенд\w*|квест\w*|карт\w*|гекс\w*|карта\w*|figurine\w*|ludique\w*|fantasy|fantasti\w*|carte\w*|scenario\w*|aventur\w*|figur\w*|donjon\w*|zine|livre-jeu|escape|immers\w*)\b")

fr = {
    "screen_production": r"court[ -]metrage|long[ -]metrage|film documentaire|documentaire (?:sur|de|consacre|qui)|(?:tournage|realisation|production) d'un (?:film|documentaire|court[ -]metrage|long[ -]metrage)|serie (?:web|documentaire)|web[ -]?serie",
    "recorded_music_or_concert": r"album (?:musical|de musique|de chansons|studio|de jazz|de rock)|(?:premier|deuxieme|nouvel|nouveau|enregistrement d'un) album|(?:premier|nouveau|deuxieme) ep|clip (?:musical|video)|album \d+ titres|concert (?:de |du |en |a )|pressage (?:du |de |en )?vinyle",
    "performing_arts": r"(?:piece|spectacle) (?:de theatre|de danse|musical|choregraphique)|creation theatrale|com edie musicale|comedie musicale|mise en scene (?:d'une piece|du spectacle)|festival (?:de musique|de jazz|de theatre|de danse)|(?:creation|production) d'un spectacle",
    "specific_athletic_competition": r"championnats? (?:de france|du monde|d'europe)|trail (?:de |du |des )|(?:rallye|raid) (?:des gazelles|4l|automobile)|\b(?:4l trophy|marathon|triathlon)\b|course (?:cycliste|a pied|automobile|solidaire)|tournoi (?:de football|de tennis|de rugby|de basket)|competition (?:sportive|de ski|de surf|de danse)",
    "printed_single_work": r"(?:recueil|livre|volume) (?:de poesie|de poemes|de recettes|de cuisine|de photographies|photographique|autobiographique|de chansons)|roman (?:policier|historique|autobiographique)|(?:edition|impression|publication|parution) (?:de|du|d'un|d'une) (?:mon |notre |premier )?(?:roman|recueil de poesie|recueil de poemes)|bande dessinee (?:documentaire|historique|autobiographique)",
    "apparel_or_food_product": r"(?:collection|marque|gamme) (?:de vetements|de bijoux|de lingerie|de chaussures|de sacs|de cosmetiques)|(?:brasserie|boulangerie|epicerie|restaurant|creperie) (?:artisanale?|biologique|solidaire|vegetal\w*|bio)|brassage (?:de biere|artisanale?)",
    "specific_civic_or_veterinary_work": r"(?:renovation|restauration) (?:de |d'|du )(?:l'eglise|une eglise|la chapelle|une chapelle|la toiture|la facade|du clocher|du monument)|(?:operations?|soins) veterinaires?|sterilisation (?:des?|de nos) (?:chats?|chiens?)|refuge (?:pour |de )(?:animaux|chiens|chats)",
}
ru = {
    "screen_production": r"документальн\w* фильм\w*|короткометражн\w* фильм\w*|полнометражн\w* фильм\w*|веб[ -]сериал\w*|съ[её]мк\w* (?:документальн\w* |художественн\w* )?фильм\w*|кинофестивал\w*",
    "recorded_music_or_concert": r"(?:музыкальн\w*|дебютн\w*) альбом\w*|(?:запис\w*|выпуск\w*|издани\w*) (?:первого |дебютного |второго |нового |музыкального )?альбом\w*|музыкальн\w* клип\w*|дебютн\w* клип\w*|рок[ -]?фестивал\w*|джаз\w* фестивал\w*",
    "performing_arts": r"театральн\w* постановк\w*|постановк\w* спектакл\w*|танцевальн\w* спектакл\w*|театральн\w* фестивал\w*|хореографическ\w* спектакл\w*",
    "specific_athletic_competition": r"соревнован\w* по \w+|чемпионат\w* (?:мира|россии|европы)|спортивн\w* (?:соревнован\w*|турнир\w*)|веломарафон\w*|бегово\w* марафон\w*|турнир\w* по (?:футбол\w*|волейбол\w*|теннису|баскетбол\w*|единоборств\w*)",
    "printed_single_work": r"сборник\w* (?:стих\w*|рецепт\w*|фотографий|песен|поэзи\w*)|книг\w* (?:рецепт\w*|о кулинарии|о здоровом питании)|издани\w* (?:научн\w*|биографическ\w*|автобиографическ\w*) книг\w*",
    "specific_physical_object": r"керамическ\w* (?:украшени\w*|посуд\w*|сосуд\w*)|(?:пошив\w*|производств\w*|коллекци\w*|линейк\w*) (?:женск\w* |детск\w* |мужск\w* )?(?:одежд\w*|обув\w*|головн\w* убор\w*)|(?:ручн\w*|портативн\w*|мобильн\w*) (?:кофевар\w*|кофемашин\w*|пылесос\w*)|выращивани\w* (?:гриб\w*|томат\w*|клубник\w*|земляник\w*)",
    "specific_civic_or_veterinary_work": r"ремонт\w* (?:крыш\w*|кровл\w*|храм\w*|церк\w*)|реставраци\w* (?:храм\w*|церк\w*|часовни|памятник\w*|орган\w*)|приют\w* (?:для |безнадзорн\w* )+(?:собак\w*|кош\w*|животн\w*)|стерилизаци\w* (?:кош\w*|собак\w*)",
    "explicit_digital_non_tabletop": r"видеоигр\w*|многопользовательск\w* (?:стратеги\w*|шутер\w*)|браузерн\w* расширени\w* для поиск\w* (?:скидок|купон\w*)|мобильн\w* приложени\w* для (?:родител\w*|беременн\w*|уч[её]т\w* финанс\w*)",
}

fr.update({
    "screen_production": fr["screen_production"] + r"|courtmetrage|documentaire|longmetrage|film d'animation|film (?:d'horreur|de fiction|de fin d'etudes)|saison \d+ de (?:la )?web.?serie",
    "recorded_music_or_concert": fr["recorded_music_or_concert"] + r"|festival de metal|musique de chambre|album de [123456789]\d? titres|ep [123456789]\d? titres|clip de rap|clip de musique|album \(cd\)|(?:nouveau|premier|second|deuxieme) vinyle",
    "performing_arts": fr["performing_arts"] + r"|opera contemporain|festival d'improvisation|spectacle vivant|festival d'arts de rue",
    "specific_athletic_competition": fr["specific_athletic_competition"] + r"|trophee (?:andros|roses des sables)|skatepark|velo tout terrain|handisport|club de rugby|championnat de boxe|festival d'escalade|raid humanitaire",
    "printed_single_work": fr["printed_single_work"] + r"|livre de cuisine|receuil de poemes|poesies illustrees|parution d'un recueil|carnet de recettes|roman noir|recueil photographique",
    "apparel_or_food_product": fr["apparel_or_food_product"] + r"|microbrasserie|food[ -]truck|fromagerie|distillerie|chocolaterie|epicerie vrac|boulangerie|savonnerie|brasserie|bar a jus|cafe associatif|restaurant vegan|cafe solidaire|pain au levain|ferme maraichere",
    "specific_civic_or_veterinary_work": fr["specific_civic_or_veterinary_work"] + r"|soins d'urgence pour|refuge animalier|chat errant|clinique veterinaire|prothese (?:de |pour |dentaire)|(?:eau potable|puits d'eau) (?:au |en |pour )|reconstruction (?:de l'ecole|du village)|ecole maternelle (?:au |en |pour )",
    "functional_hardware": r"borne de recharge|station meteo|panneau solaire|capteur de pollution|imprimante 3d|velo electrique|prothese robotique|station de compostage",
})
ru.update({
    "screen_production": ru["screen_production"] + r"|мультфильм\w*|анимационн\w* фильм\w*|съ[её]мк\w* сериал\w*|анимационн\w* сериал\w*|интернет[ -]радио\w*|радиостанци\w*",
    "recorded_music_or_concert": ru["recorded_music_or_concert"] + r"|(?:поп[ -]рок|хип[ -]хоп|хэви[ -]метал|панк[ -]рок)\w* (?:групп\w*|альбом\w*)|запис\w* пес\w*|видеоклип\w*|концерт\w* (?:поп[ -]рок|джаз\w*|групп\w*|ансамбл\w*|оркестр\w*)|фестиваль народн\w* музык\w*",
    "performing_arts": ru["performing_arts"] + r"|спектакл\w* (?:театра|театральн\w*|для детеи)|танцевальн\w* фестивал\w*|танцевальн\w* постановк\w*",
    "printed_single_work": ru["printed_single_work"] + r"|книг\w* (?:о собак\w*|о кошк\w*|о переезде|для будущих мам)|фотоальбом\w*|фотокниг\w*|автобиографическ\w* роман\w*|историческ\w* роман\w*|сборник детск\w* рассказ\w*",
    "specific_physical_object": ru["specific_physical_object"] + r"|биоразлагаем\w* упаковк\w*|вальц\w* стан\w*|кофеи[нн]+\w*|фермерск\w* сыр\w*|сыроварн\w*|пекарн\w*|бездрожжев\w* хлеб\w*|производств\w* (?:колбас\w*|сыр\w*|копченост\w*)|органическ\w* косметик\w*|натуральн\w* мыл\w*|кожан\w* кошель\w*|(?:вязаны\w*|вязанн\w*) шап\w*",
    "specific_civic_or_veterinary_work": ru["specific_civic_or_veterinary_work"] + r"|операци\w* (?:для кош\w*|для собак\w*|по стерилизаци\w*)|бездомн\w* (?:животн\w*|собак\w*|кош\w*)|питьев\w* вод\w*|субботник\w*|уборк\w* территори\w*",
    "specific_non_game_service": r"курсы программировани\w*|видеоуроки английск\w* язык\w*|видео для запоминания английских слов|поиск\w* купон\w*|портал недвижимости|предкраудфандингов\w* платформ\w*|(?:турбореактивн\w*|электрическ\w*) двигател\w*|кислородн\w* концентратор\w*|анализ\w* слюн\w*|диагностик\w* рак\w*",
})


def match(title, pitch, patterns):
    fields = [normalized(title), normalized(pitch)]
    if not all(fields) or common_hold.search(" ".join(fields)):
        return None
    signals = [(key, m.group()) for key, pattern in patterns.items()
               for field in fields if (m := re.search(r"(?<!\w)(?:" + normalized(pattern) + r")(?!\w)", field))]
    classes = {key for key, phrase in signals}
    return signals[0] if len(classes) == 1 else None

def ulule_candidates():
    audit = json.loads(path("ulule-audit.json").read_text())
    holds = rows(path(audit["original_hold_ref"]))
    prior = {r["native_id"] for f in root.glob("*225644*decisions-*.ndjson") for r in rows(f)}
    assert len(prior) == audit["verified"]
    id_counts = collections.Counter(r["native_id"] for r in holds)
    route_counts = collections.Counter(route(r["canonical_url"]) for r in holds)
    title_counts = collections.Counter(title_key(r["title"]) for r in holds)
    for r in holds:
        i = r["native_id"]
        if (i in prior or r["reason"] != "no_verified_single_deliverable_and_cost"
                or max(id_counts[i], route_counts[route(r["canonical_url"])], title_counts[title_key(r["title"])]) != 1):
            continue
        if result := match(r["title"], r["pitch"], fr):
            yield r, result

def boom_sample():
    audit = json.loads(path("boom-audit.json").read_text())
    queue = {int(r["native_id"]) for r in json.loads(path("boom-queue.json").read_text())}
    prior = set()
    for f in [*(path(f) for f in audit["input_refs"]["previous_decisions"]), *root.glob("*230236*decisions-*.ndjson")]:
        prior.update(int(r["native_id"]) for r in rows(f))
    assert len(prior) == 689
    for ref in audit["input_refs"]["older"]:
        for r in rows(path(ref)):
            i = int(r["native_id"])
            if i not in queue or i in prior or not r.get("pitch"):
                continue
            if result := match(r["title"], r["pitch"], ru):
                yield i, result, r["title"], r["pitch"]

if __name__ == "__main__":
    candidates = list(ulule_candidates())
    boom = list(boom_sample())
    print("screened matches", len(candidates), len(boom), file=sys.stderr)
    print("ulule archive distribution", collections.Counter(r["archive"] for r, _ in candidates).most_common(), file=sys.stderr)
    for i, result, title, pitch in boom:
        print(i, result, title, pitch, sep=" | ")
