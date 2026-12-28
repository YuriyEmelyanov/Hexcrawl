"""Reopen Boomstarter text holds where a named activity and its deliverable are explicit."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from boomstarter_commitments import norm, rx, SCOPE, COMMITMENT

FAMILIES = {
    "screen_film": (
        r"короткометраж\w*|документальн\w* фильм\w*|анимационн\w* фильм\w*|"
        r"мультфильм\w*|мультсериал\w*|фильм ужасов|полнометраж\w* фильм\w*|"
        r"сним\w* фильм\w*|съе?м\w* фильм\w*",
        r"съем\w*|сним\w*|акт[её]р\w*|режисс\w*|анимаци\w*|кинопрокат\w*",
        r"сценари\w* фильма|кинофестивал\w*|кинопоказ\w*|выпуст\w* на экраны|"
        r"озвуч\w*|съемочн\w* групп\w*|кинопрокат\w*|эпизод\w* мультсериал\w*|"
        r"камерах?|костюм\w* актер\w*|раскадров\w*|оператор\w*|постпродак\w*|монтаж\w* фильма"
    ),
    "book_for_readers": (
        r"издани\w* (?:новой |первой |этой )?(?:книг\w*|лекций|роман\w*|альманах\w*)|"
        r"(?:фантастическ\w*|историческ\w*|любовн\w*) роман\w*|книга для детей|"
        r"детск\w* книг\w*|сборник\w* (?:поэзи\w*|рассказ\w*|стих\w*)|настенн\w* календар\w*|"
        r"фотокниг\w*|печат\w* (?:книг\w*|роман\w*|календар\w*)",
        r"читател\w*|печат\w*|издательств\w*|издани\w*|типограф\w*|тираж\w*|переплет\w*",
        r"корректор\w*|верстк\w*|обложк\w*|(?:электронн|печатн|бумажн)\w* экземпляр\w*|"
        r"публикаци\w*|\d+ страниц\w*|подписан\w* экземпляр\w*|печатн\w* верси\w*|"
        r"типограф\w*|расшифров\w* (?:аудио\w*|лекци\w*)|\bISBN\b"
    ),
    "physical_production": (
        r"производств\w* (?:бетон\w*|блок\w*|кирпич\w*|масл\w*|молок\w*|мебел\w*|"
        r"сыр\w*|хлеб\w*|кофе|шоколад\w*|керамзит\w*|теплиц\w*)|"
        r"(?:овощн\w*|молочн\w*|козья|семейн\w*) ферм\w*|"
        r"выращивани\w* (?:овощ\w*|зелени|ягод\w*|клубник\w*)|"
        r"домашн\w* (?:варень\w*|мыл\w*|выпечк\w*)|"
        r"чехл\w* для (?:iphone|айфон\w*|смартфон\w*)|"
        r"пищев\w* производств\w*|сыроварн\w*|пекарн\w*|пошив\w* (?:курт\w*|обув\w*)",
        r"закуп\w*|выращ\w*|почв\w*|земельн\w*|сырь\w*|аренд\w*|цех\w*|теплиц\w*|швей\w*|"
        r"себестоим\w*|подготов\w* оборудован\w*|производ\w*",
        r"оборудован\w*|упаков\w*|ингредиент\w*|формы для|технологи\w*|"
        r"посевн\w*|сажен\w*|урожа\w*|ткани|кож\w*|баноч\w*|"
        r"пластиков\w*|электроснабжени\w*|кирпич\w*|станк\w*|помещени\w*"
    ),
    "specific_social_software": (
        r"сервис\w* (?:для |по )?(?:инвентаризаци\w*|доставк\w*|учет\w* заказ\w*)|"
        r"проведени\w* инвентаризац\w*|приложени\w* для знакомств|"
        r"(?:мобильн\w*|web[ -]\w*|облачн\w*) (?:клиент\w*|приложени\w*|сервис\w*) (?:социальн\w* сет\w*|знакомств\w*)|"
        r"(?:клиент|агрегатор) социальн\w* сет\w*|бот правов\w*|фотобанк\w*",
        r"приложени\w*|мобильн\w*|учетн\w*|пользовател\w*|"
        r"баз\w* данных|подписк\w*|телеграм\w*|telegram|"
        r"социальн\w* сет\w*|разработ\w*|установ\w*|функци\w*",
        r"онлайн[ -]касс\w*|сканир\w* штрих[ -]код\w*|штрих[ -]код\w*|"
        r"инвентаризаци\w*|аккаунт\w*|профил\w* пользовател\w*|"
        r"сообщени\w*|платеж\w*|заявк\w*|консультаци\w*|"
        r"синхронизац\w*|уведомлени\w*|фильтрац\w*|загруж\w* фотографии"
    ),
    "real_world_public_event": (
        r"турнир\w* (?:по |для )?(?:боксу|борьб\w*|смешанн\w* единоборств\w*|плавани\w*|футбол\w*)|"
        r"выступлени\w* (?:бакинск\w* |московск\w* |детск\w* )?команд\w* квн|"
        r"фотовыстав\w*|велопарад\w*|велопробег\w*|концерт\w* классическ\w* музык\w*",
        r"состоится|старт\w*|соревновани\w*|велосипед\w*|афиш\w*|площадк\w*|посетител\w*|сцен\w*|"
        r"фотограф\w*|выставочн\w* зал\w*|репетиц\w*|зрител\w*",
        r"билет\w*|вход\w* свободн\w*|спортсмен\w*|"
        r"аренд\w* площадк\w*|аренд\w* зал\w*|финиш\w*|регистраци\w* участник\w*|"
        r"\d{1,2} (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)"
    ),
}
FAMILIES={key: tuple(rx(s) for s in patterns) for key, patterns in FAMILIES.items()}
INTERACTIVE=rx(r"настолк\w*|интерактивн\w* (?:книг\w*|рассказ\w*|фильм\w*|игр\w*)|"
               r"компьютерн\w* игр\w*|видеоигр\w*|дракон\w* и подземель\w*|"
               r"игров\w* карт\w*|геймификаци\w*|игров\w* процесс\w*|"
               r"бизнес[ -]игр\w*|приключени\w* игрок\w*|игры для мастер\w*")
 
def witness(match):
    return match.string[max(0,match.start() - 13):match.end() + 26]

def verdict(row):
    title,pitch,story = map(norm,(row["title"],row.get("pitch"),row.get("story")))
    opening=title+" "+pitch
    if row["reason"] != "offer_still_insufficient" or len(story) < 280:
        return None
    if SCOPE.search(opening+" "+story) or INTERACTIVE.search(opening+" "+story):
        return None
    if not COMMITMENT.search(story):
        return None
    matches={}
    for name,(subject,detail,confirm) in FAMILIES.items():
        main,step,concrete=subject.search(opening),detail.search(story),confirm.search(story)
        if main and step and concrete and step.group().casefold()!=concrete.group().casefold():
            matches[name]=[witness(main),witness(step),witness(concrete)]
    if len(matches) != 1:
        return None
    name,terms=next(iter(matches.items()))
    return dict(rule="boomstarter_verifiable_concrete_offer_"+name,evidence_terms=terms)

target=Path(sys.argv[1])
groups=defaultdict(dict)
source_hashes={}
for name in sys.argv[2:]:
    path=Path(name)
    with path.open("rb") as file:
        digest=sha256()
        for block in iter(lambda:file.read(1_048_576),b""):
            digest.update(block)
    source_hashes[name]=digest.hexdigest()
    for line in path.open():
        row=json.loads(line)
        if not (row.get("positive_launch_witness") and row.get("native_id") and row.get("archive_url")):
            continue
        if row.get("reason")!="offer_still_insufficient":
            continue
        groups[row["native_id"]][row["archive_url"],row["source_sha256"]]=row

output=defaultdict(list)
failures=Counter()
manual_holds={
    31576:"The film is part of an open talent participation project. Full companion activities remain unresolved.",
    150137:"Ancillary delivery example cannot ground the primary financial software offer under this rule.",
    178656:"The original app offers flower ordering; subscription and delivery rewards need a separate reading.",
    195051:"Creator explicitly identifies a second fundraiser for expenses of the same previously delivered edition. Check the original launch relation before claiming a new verdict."
}
for native, observations in groups.items():
    if native in manual_holds:
        failures["manual_context_hold"] += 1
        continue
    record=list(observations.values())
    if len({urlsplit(r["canonical_url"]).path.rstrip("/") for r in record})!=1:
        failures["native_route_conflict"]+=1
        continue
    findings=[verdict(r) for r in record]
    if not all(findings) or len({v["rule"] for v in findings})!=1:
        failures["insufficient_or_mixed_scope"]+=1
        continue
    row=record[0]
    fields=("platform","native_id","canonical_url","archive_url","title","positive_launch_witness",
            "source_sha256","source_bytes_examined","outcome_evidence","public_state")
    proof={f:row[f] for f in fields if f in row}
    v=findings[0]
    output[v["rule"]].append({**proof,**v,"status":"excluded_verified_original_funded_offer"})
(out:=target/"boomstarter-concrete-offer-decisions.ndjson").write_text(
    "".join(json.dumps(row,ensure_ascii=False)+"\n" for rows in output.values() for row in rows))
audit={"reusable_native_holds":len(groups),"source_hashes":source_hashes,
       "scoped_decisions_before_native_dedup":{k:len(v) for k,v in output.items()},
       "failures":dict(failures),"manual_holds":manual_holds,
       "previous_archive_source_refs":[
           "agent-work/research/crowdfunding/project-throughput/2026-12-28-000257-crowdfunding-70-boomstarter-archive-resume/native-archive-cursor.json",
           "agent-work/research/crowdfunding/project-throughput/2026-12-28-003021-crowdfunding-70-boomstarter-archive-tail/native-archive-cursor.json"],
       "samples":{k:random.Random(631).sample(v,min(18,len(v)))
                                     for k,v in output.items()}}
(target/"boomstarter-concrete-offer-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in audit.items() if k != "samples"})
