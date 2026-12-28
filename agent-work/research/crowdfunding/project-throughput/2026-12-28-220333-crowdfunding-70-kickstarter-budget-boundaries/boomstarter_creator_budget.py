"""Recognize original Boomstarter creator statements whose intended output is determinate."""
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from boomstarter_commitments import norm, rx, SCOPE
from reconcile import replay

MIX = rx(r"ролев\w*|настолк\w*|настольн\w* игр\w*|видеоигр\w*|компьютерн\w* игр\w*|"
         r"игрово\w* процесс\w*|игров\w* геймпле\w*|игров\w* приложени\w*|"
         r"интерактивн\w* (?:приложени\w*|книг\w*|игр\w*)|книг\w*[ -]игр\w*|"
         r"сценари\w* приключ\w*|бестиар\w*|локаци\w* регион\w*|гекс\w*|"
         r"перезапус\w*|перенес\w* сбор\w*|предыдущ\w* сбор\w*|повторн\w* сбор\w*")
GOAL=rx(r"(?:я|мы) собира\w*|(?:я|мы) (?:хочу|хотим) (?:созда\w*|сдела\w*|откры\w*|сня\w*|выпусти\w*|"
        r"записа\w*|изда\w*|напечат\w*|постро\w*)|"
        r"(?:наш\w*|этот|мой) (?:проект|сбор) (?:направлен\w*|поможет|позволит|посвящен\w*|для)|"
        r"собранн\w* средства|сбор денежных средств|сбор средств|цель сбор\w*|"
        r"наши планы|наши задачи|для этого нам (?:необходимо|нужно)|"
        r"финансов\w* поддерж\w*|выделенн\w* средства|деньги пойдут|"
        r"помоги\w* (?:снять|записать|издать|выпустить|купить|открыть|построить|изготовить|создать|смонтировать)")
FAMILIES = (
    ("production_video",r"короткометражн\w* (?:фильм\w*|кино)|полнометражн\w* фильм\w*|"
     r"документальн\w* (?:фильм\w*|кино)|мультфильм\w*|мультсериал\w*|"
     r"(?:наш\w*|нов\w*|перв\w*|мой) (?:видеоклип\w*|веб.сериал\w*|фильм\w*)|"
     r"фильм\w* о (?:люд\w*|поездк\w*|спорт\w*|путешеств\w*|войн\w*|животн\w*)",
     r"съемк\w*|кинокамер\w*|монтаж\w*|кинофестивал\w*|режиссер\w*|актер\w*|"
     r"монтажер\w*|озвуч\w*|аренд\w* аппаратур\w*|видеоматериал\w*|сценари\w* фильма|"
     r"гонорар\w* актер\w*|оператор\w*|съемочн\w* групп\w*|светотехн\w*"),
    ("print_production",r"(?:наш\w*|нов\w*|перв\w*|мой) (?:книг\w*|роман\w*|сборник\w*|альманах\w*)|"
     r"поэтическ\w* сборник\w*|детск\w* книжк\w*|книг\w* детск\w* сказ\w*|"
     r"сборник\w* (?:эссе|рассказ\w*|стих\w*|стихотворени\w*|поэм\w*|воспоминани\w*|рецепт\w*)|"
     r"книг\w* (?:для детей|для маленьких|о ребенке|стих\w*|для читател\w*)|"
     r"историческ\w* роман\w*|фотокниг\w*|бумажн\w* издани\w*",
     r"типографи\w*|тираж\w*|литературн\w* редактур\w*|верстк\w*|переплет\w*|"
     r"печать\w*|печат\w* книги|иллюстрац\w*|корректур\w*|обложк\w*|"
     r"цена экземпляр\w*|издательств\w*|страниц\w*"),
    ("audio_production",r"(?:наш\w*|нов\w*|перв\w*|мой|дебютн\w*) (?:альбом\w*|сингл\w*|диск\w*)|"
     r"альбом\w* (?:пес\w*|групп\w*|музык\w*)|студийн\w* альбом\w*|"
     r"музыкальн\w* (?:альбом\w*|диск\w*)|аудиокниг\w*|"
     r"запис\w* (?:пес\w*|новых пес\w*|диск\w*|альбом\w*|музык\w*)",
     r"звукозапис\w*|звукорежиссер\w*|аранжиров\w*|сведени\w*|mastering|мастеринг\w*|"
     r"студи\w*|вокал\w*|микрофон\w*|тираж\w* диск\w*|музыкант\w*|"
     r"писать трек\w*|монтаж\w* запис\w*|выпуск джаз\w*"),
    ("performance_or_event",r"театральн\w* спектакл\w*|постановк\w* спектакл\w*|концерт классическ\w*|"
     r"(?:наш\w*|перв\w*|нов\w*) (?:спектакл\w*|концерт\w*|фотовыставк\w*)",
     r"аренд\w* зал\w*|театрал\w* площадк\w*|исполнител\w*|звук\w*|репетиц\w*|"
     r"декораци\w*|постановк\w*|костюм\w*|касс\w*|зрител\w*|сцена"),
    ("practical_venue",r"собственн\w* (?:пекарн\w*|столярн\w*|пасек\w*|мастерск\w*)|"
     r"мастерск\w* по (?:изготов\w*|ремонт\w*|работ\w*|производ\w*)|"
     r"откр\w* (?:кафе|пекарн\w*|кондитерск\w*|нашу мастерск\w*)|"
     r"ремонт\w* (?:школьн\w*|класс\w*|обществ\w*|крыши)|"
     r"барбершоп\w*|кофейн\w*|сыроварн\w*|кондитерск\w* мастерск\w*|"
     r"обществ\w* библиотек\w*",
     r"материал\w*|закуп\w*|оборудован\w*|аренд\w*|кондитер\w*|мебель\w*|"
     r"продукт\w*|станок\w*|затрат\w*|смет\w*|помещен\w*|покупк\w*|улучшен\w*|"
     r"амортизаци\w*|электрик\w*|сантехник\w*|выпечк\w*|библиотекар\w*"),
)
RULES=[(label,rx(subject),rx(action)) for label,subject,action in FAMILIES]

def identify(row):
    title,pitch,story=[norm(row.get(k)) for k in ("title","pitch","story")]
    if len(story)<280 or any(p.search(" ".join((title,pitch,story))) for p in (SCOPE,MIX)):
        return None
    statements=list(GOAL.finditer(story))
    if not statements:
        return None
    witnesses=[]
    for label,subject,production in RULES:
        main=subject.search(" ".join((title,pitch,story[:750])))
        if not main:
            continue
        direct=next(((g,m) for g in statements if (m:=subject.search(story,max(0,g.start()-20),g.end()+105))),None)
        if not direct:
            continue
        g,scope=direct
        activity=next((x for x in production.finditer(story) if x.end()<g.start() or x.start()>scope.end()),None)
        if activity:
            witnesses.append((label,main.group(),g.group(),scope.group(),activity.group(),story[g.start():scope.end()+42]))
    return witnesses[0] if len(witnesses)==1 else None


def main(repo, prev, output, *sources):
    _, reviewed = replay(repo, prev)
    records=defaultdict(dict)
    stats={}
    for path in sources:
        totals=Counter()
        for position,line in enumerate(path.open(),1):
            row=json.loads(line)
            if not (row.get("positive_launch_witness") and row.get("native_id") and row.get("source_sha256")):
                continue
            native=int(row["native_id"])
            if ("Boomstarter",native) in reviewed or row.get("reason")!="offer_still_insufficient":
                continue
            totals["eligible_rows"]+=1
            records[native][row["archive_url"],row["source_sha256"]]=(path.name,position,row)
        with path.open("rb") as stream:
            stats[str(path)]={"sha256":file_digest(stream,"sha256").hexdigest(),"counts":dict(totals)}
    accepted=defaultdict(list)
    for native,copies in records.items():
        copies=list(copies.values())
        if len({urlsplit(r["canonical_url"]).path.rstrip("/") for _,_,r in copies})!=1:
            continue
        evidence=[identify(r) for _,_,r in copies]
        if not all(evidence) or len({x[0] for x in evidence})!=1:
            continue
        frame,index,row=copies[0]
        kind,offer,goal,target,detail,window=evidence[0]
        fields=("platform","native_id","title","canonical_url","archive_url","source_sha256","positive_launch_witness","outcome_evidence")
        accepted[kind].append({**{k:row.get(k) for k in fields},"frame":frame,"frame_row":index,
                               "rule":"boomstarter_original_creator_intent_"+kind,"verdict":"excluded",
                               "announced_format":offer,"creator_funding_statement":goal,"funded_output":target,
                               "production_work":detail,"goal_excerpt":window})
    native_count=len(records)
    with (output/"original-boomstarter-creator-decisions.ndjson").open("w") as stream:
        for records in accepted.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(631)
    audit=dict(frames=stats,eligible_native_ids=native_count,
               accepted={k:len(v) for k,v in accepted.items()},samples={k:rng.sample(v,min(15,len(v))) for k,v in accepted.items()})
    (output/"original-boomstarter-creator-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
