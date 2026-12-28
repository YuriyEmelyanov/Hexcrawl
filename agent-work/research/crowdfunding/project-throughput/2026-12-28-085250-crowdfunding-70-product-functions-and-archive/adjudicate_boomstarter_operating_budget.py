"""Resolve specific Boomstarter original activities and their earmarked expense or delivery."""
from collections import Counter, defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from boomstarter_commitments import norm, rx, SCOPE
from reconcile import replay

FUND=rx(r"средств\w*|сбор\w*|бюджет\w*|оплат\w*|финанс\w*|сумм\w*|расход\w*|"
        r"затрат\w*|необход\w*|потребу\w*|перечисл\w*|потрат\w*|"
        r"пойдут\w*|покуп\w*|приобрет\w*|собира\w*|вложения|проект\w* позволит|"
        r"\d[\d .]+\s*(?:рубл\w*|тысяч\w*)")
MULTI=rx(r"игров\w* сеттинг\w*|видеоигр\w*|компьютерн\w* игр\w*|"
         r"настолк\w*|игр\w* по сюжету|интерактивн\w* (?:книг\w*|сказк\w*|рассказ\w*)|"
         r"локаци\w* приключ\w*|полигон\w* ролев\w*|мир\w* для ведущ\w*|"
         r"цифров\w* генератор\w* приключ\w*|ролев\w* симулятор\w*")
FAMILIES = (
    ("real_animal_shelter_operation",
     r"приют\w* (?:для |бездомн\w* |домашн\w* ){0,3}(?:животн\w*|собак\w*|кош\w*)|"
     r"питомник\w* для (?:животн\w*|собак\w*|кош\w*)|собач\w* приют\w*|"
     r"кошач\w* приют\w*|стерилизац\w* бездомн\w*",
     r"корм\w* для (?:собак\w*|кош\w*)|ветеринарн\w* (?:расход\w*|помощ\w*|лечени\w*|"
     r"оборудован\w*|процедур\w*)|стерилизаци\w* (?:собак\w*|кош\w*)|"
     r"покуп\w* корм\w*|строитель\w* вольер\w*|утеплен\w* будок",
     r"волонтер\w*|ветеринар\w*|подопечн\w*|пристро\w*|задерж\w*|"
     r"привив\w*|вакцинир\w*|бездомн\w*|передерж\w*"),
    ("operating_a_farm",
     r"пасек\w*|пчеловодств\w*|фермерск\w* хозяйств\w*|сельскохозяйственн\w* кооператив\w*|"
     r"органическ\w* ферма|сыроварн\w*|ферм\w* по выращиван\w*|"
     r"питомник\w* растени\w*|овощ\w* ферм\w*|садов\w* питомник\w*",
     r"уль\w* (?:для пчел\w*|и пчел\w*)|медогонк\w*|пасечн\w* инвентар\w*|"
     r"теплиц\w*|поливочн\w* оборудован\w*|капельн\w* полив\w*|"
     r"сельскохозяйственн\w* техник\w*|закуп\w* семян|семена овощ\w*|"
     r"пастеризатор\w*|доильн\w* аппарат\w*|корм\w* для скота|"
     r"закуп\w* саженц\w*|холодильн\w* камер\w*",
     r"пчел\w*|мед\b|собира\w* урожай|выращ\w* овощ\w*|корнев\w*|"
     r"сорт\w* овощ\w*|отбор\w* семян|пчеловод\w*|фермер\w*|"
     r"молочн\w*|сбор\w* урожая|пастеризаци\w*|арматура полива"),
    ("bounded_physical_education",
     r"музыкальн\w* школ\w*|школ\w* танц\w*|бесплатн\w* образовательн\w* центр\w*|"
     r"детск\w* сад\w*|учебн\w* класс\w*|школьн\w* библиотек\w*|"
     r"студи\w* детск\w* творчеств\w*|бесплатн\w* урок\w* для детей",
     r"учебн\w* парт\w*|покуп\w* учебник\w*|нотн\w* тетрад\w*|музыкальн\w* инструмент\w* для "
     r"(?:детей|ученик\w*)|ремонт\w* учебн\w* класс\w*|"
     r"закуп\w* школьн\w* принадлежност\w*|"
     r"оборудован\w* школьн\w* библиотек\w*|печать учебн\w* пособ\w*|"
     r"учебная мебель|оборудован\w* класс\w*|материал\w* для урок\w*|"
     r"взнос\w* за обучен\w*",
     r"школьник\w*|заняти\w*|ученик\w*|преподават\w*|учител\w*|"
     r"детск\w* круж\w*|педагог\w*|экзамен\w*|расписани\w*"),
    ("fixed_hospitality_kitchen",
     r"пекарн\w*|семейн\w* кафе|столов\w* для |кондитерск\w* мастерск\w*|"
     r"пищев\w* производств\w*|общепит\w*|ресторан\w*|пивоварн\w*|"
     r"кофейн\w*|производств\w* домашн\w* сыр\w*",
     r"печ\w* для выпеч\w*|тестомес\w*|пекарн\w* оборудован\w*|"
     r"кондитерск\w* оборудован\w*|оборудован\w* для (?:кух\w*|пивовар\w*)|"
     r"пивоваренн\w* установк\w*|вытяжк\w* для кух\w*|кофемашин\w*|"
     r"холодильн\w* камер\w*|ремонт\w* кух\w*|аренд\w* помещени\w* под кафе|"
     r"покуп\w* кухонн\w* техник\w*",
     r"ингредиент\w*|рецепт\w*|тест\w*|выпечк\w*|посетител\w*|"
     r"кафей\w*|приготовлени\w*|пекар\w*|пище\w*|сорт\w* пива|напитк\w*"),
    ("real_sports_venue_or_match",
     r"спортивн\w* секци\w*|футбольн\w* клуб\w*|боксерск\w* клуб\w*|"
     r"хоккейн\w* команд\w*|футбольн\w* школ\w*|"
     r"турнир\w* по (?:бокс\w*|дзюдо|гимнастик\w*|футбол\w*|хокке\w*)|"
     r"команд\w* по (?:хокке\w*|футбол\w*|гимнастик\w*|спортивн\w* ориентирован\w*)",
     r"покуп\w* мяч\w*|спортивн\w* инвентар\w*|детск\w* спортивн\w* форм\w*|"
     r"аренд\w* ледов\w* площад\w*|аренд\w* футбольн\w* пол\w*|"
     r"взнос\w* за участи\w* в турнире|оплат\w* выезд\w* команд\w*|"
     r"закуп\w* спортивн\w* оборудован\w*|постел\w* искусственн\w* газон\w*",
     r"спортсмен\w*|тренер\w*|соревнован\w*|отборочн\w*|спортивн\w* форм\w*|"
     r"финальн\w* матч\w*|трениров\w*|спортивн\w* зал\w*"),
    ("fabrication_equipment_for_household_or_workshop",
     r"мебельн\w* производств\w*|ремонт\w* обув\w*|пошив\w* обув\w*|"
     r"пошив\w* одежды|швейн\w* мастерск\w*|изготовлен\w* керамик\w*|"
     r"изготовлен\w* деревянн\w* мебел\w*|гончарн\w* студи\w*",
     r"закуп\w* швейн\w* машин\w*|швейн\w* оборудован\w*|"
     r"лазерн\w* раскрой\w* ткан\w*|торцовочн\w* пил\w*|гончарн\w* печ\w*|"
     r"обжигов\w* печ\w*|гончарн\w* круг\w*|закуп\w* глин\w*|"
     r"закуп\w* фанер\w*|фрезерн\w* стан\w*|сверлил\w* стан\w*",
     r"кро\w*|вышив\w*|галантер\w*|глин\w*|издели\w*|"
     r"фурнитур\w*|выкро\w*|стан\w*|инструмент\w*|лакиров\w*"),
)
RULES = [(label, rx(a), rx(b), rx(c)) for label,a,b,c in FAMILIES]


def examine(row):
    title,pitch,story = (norm(row.get(key)) for key in ("title","pitch","story"))
    if len(story)<280 or SCOPE.search(" ".join((title,pitch,story))) or MULTI.search(" ".join((title,pitch,story))):
        return None
    results=[]
    for rule, subject, spending, action in RULES:
        main=subject.search(" ".join((title,pitch,story[:1100])))
        operation=next((m for m in action.finditer(story) if main and m.group().casefold()!=main.group().casefold()),None)
        cost=next((m for m in spending.finditer(story)
                   if FUND.search(story[max(0,m.start()-105):m.end()+115])),None)
        if main and cost and operation:
            results.append(dict(rule="boomstarter_original_earmarked_expense_"+rule,
                                funded_activity=main.group(), budget_item=cost.group(), operational_detail=operation.group(),
                                source_offset_normalized=cost.start()))
    return results[0] if len(results)==1 else None


def main(repo, prev, output, *sources):
    _, reviewed = replay(repo,prev)
    observation={}
    checks={}
    skipped=Counter()
    for path in sources:
        with path.open("rb") as stream:
            checks[str(path)]=file_digest(stream,"sha256").hexdigest()
        for line_num,line in enumerate(path.open(),1):
            row=json.loads(line)
            if not (row.get("positive_launch_witness") and row.get("native_id") and row.get("source_sha256")):
                skipped["missing_verified_native_launch"]+=1
                continue
            if ("Boomstarter",int(row["native_id"])) in reviewed:
                skipped["already_credited_rows"]+=1
                continue
            if row.get("reason")!="offer_still_insufficient":
                skipped["prior_hold_specific_to_other_reason"]+=1
                continue
            observation.setdefault(int(row["native_id"]),{})[(row["archive_url"],row["source_sha256"])]=(path,line_num,row)
    candidates=defaultdict(list)
    for native,copies in observation.items():
        if len({urlsplit(row["canonical_url"]).path.rstrip("/") for _,_,row in copies.values()})!=1:
            skipped["native_route_conflict"]+=1
            continue
        results=[(path,line,row,examine(row)) for path,line,row in copies.values()]
        if not results[0][3] or not all(item[3] and item[3]["rule"]==results[0][3]["rule"] for item in results):
            skipped["original_scope_still_unclear"]+=1
            continue
        path, line, row, detail = results[0]
        fields=("platform","native_id","title","canonical_url","archive_url","source_sha256",
                "positive_launch_witness","outcome_evidence","public_state")
        candidates[detail["rule"]].append({**{k:row.get(k) for k in fields},**detail,"source_row":line,
                                       "source_frame":str(path),"verdict":"excluded",
                                       "reason":"The original campaign specifies a real operating activity and attributable expenditure."})
    with (output/"original-boomstarter-activity-decisions.ndjson").open("w") as stream:
        for records in candidates.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(631)
    audit=dict(frames=checks,scoped_unreviewed_native_ids=len(observation),holds=dict(skipped),
               candidates={k:len(v) for k,v in candidates.items()},
               samples={k:rng.sample(v,min(20,len(v))) for k,v in candidates.items()})
    (output/"original-boomstarter-activity-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
