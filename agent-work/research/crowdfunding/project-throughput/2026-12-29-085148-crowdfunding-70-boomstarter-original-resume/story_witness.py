"""Look for dated creator budgets that identify the object being financed."""
import re
from creator_witness import ALIAS, ROLE, MIX, WITNESSES, evidence, rx
from title_witness import TITLE_PITCH

FUNDS=rx(r"(?:собр\w*|выдел\w*|необходим\w*|привлеч\w*|поступ\w*)\s+(?:нам\s+|проект\w*\s+)?(?:деньг\w*|средств\w*|финанс\w*)|(?:средств\w*|деньг\w*)\s+(?:необходим\w*|нужн\w*|пойдут|будут\s+потрач\w*)|(?:финансировани\w*|сбор\s+средств|сбор\s+денег|сумма\s+сбора)\s+(?:на|для)|цел\w*\s+(?:нашего\s+)?сбора|мы\s+собираем\s+на|деньги\s+на|средства\s+на|помогите\s+нам\s+(?:снять|записать|выпуст\w*|издать|опубликовать|построить|открыть|купить)|(?:направить|вложить|потратить|перечислить)\s+(?:средств\w*|деньг\w*)")
SPECIFIC_OBJECTS = {
 "creator_budget_for_film": r"(?:полнометражн\w*|короткометражн\w*|документальн\w*|художественн\w*|анимационн\w*)\s+(?:фильм\w*|сериал\w*)|(?:монтаж\w*|съ[её]м\w*|озвуч\w*|прокат\w*|постпродакш\w*)\s+(?:нашего\s+|нового\s+|вид\w*\s+)?(?:фильм\w*|сериал\w*|клип\w*|мультфильм\w*|видеоролик\w*)|съ[её]мочной\s+групп\w*",
 "creator_budget_for_music": r"(?:студийн\w*\s+запис\w*|запис\w*|сведени\w*|мастеринг\w*|тираж\w*)\s+(?:[\w-]+\s+){0,4}(?:сингл\w*|альбом\w*|диск\w*|пес\w*|трек\w*|пластинк\w*)|аренд\w*\s+звукозаписыва\w*\s+студи\w*",
 "creator_budget_for_print_work": r"(?:изда\w*|печат\w*|напечат\w*|типограф\w*|тираж\w*)\s+(?:[\w-]+\s+){0,4}(?:книг\w*|сборник\w*|журнал\w*|брошюр\w*|комикс\w*|роман\w*|справочник\w*|методическ\w*\s+пособи\w*)",
 "creator_budget_for_stage": r"(?:постанов\w*|репетиц\w*|реквизит\w*|декораци\w*)\s+(?:[\w-]+\s+){0,2}(?:спектакл\w*|театрал\w*|сцен\w*|танцевальн\w*\s+шоу)|аренд\w*\s+театрал\w*\s+зал\w*",
 "creator_budget_for_offline_facility": r"(?:строительств\w*|строи\w*|ремонт\w*|восстановлени\w*|реконструкци\w*|закупк\w*|покупк\w*|аренд\w*)\s+(?:[\w-]+\s+){0,3}(?:цех\w*|крыш\w*|кровл\w*|пекарн\w*|вольер\w*|оборудован\w*\s+для\s+(?:пекарн\w*|пиццери\w*|изготовлени\w*\s+сладост\w*)|водопровод\w*|детск\w*\s+площад\w*)",
 "creator_budget_for_animal_or_clinical_care": r"(?:корм\w*|лечен\w*|вакцинаци\w*|реабилитаци\w*|стерилизаци\w*|содержани\w*|операци\w*)\s+(?:[\w-]+\s+){0,4}(?:кот[яе]\w*|кош\w*|собак\w*|ветеринар\w*\s+клиник\w*|животн\w*|медицинск\w*\s+клиник\w*|пациент\w*)|(?:ветеринарн\w*|медицинск\w*)\s+(?:лечен\w*|операци\w*|уход\w*)",
 "creator_budget_for_well_defined_products": r"(?:первая|первую|первой|мелкая|серийн\w*)\s+(?:парт\w*|серия)\s+(?:[\w-]+\s+){0,3}(?:обув\w*|одежд\w*|футболок|сумок|кошельк\w*|кожгалантер\w*|керами\w*\s+посуд\w*|свеч\w*|натурал\w*\s+мыл\w*)",
}
SPECIFIC_OBJECTS={name:rx(rule) for name,rule in SPECIFIC_OBJECTS.items()}
STORY_MEDIUM=rx(r"фильм\w*|сериал\w*|книг\w*|журнал\w*|альбом\w*|концерт\w*|выпуск\w*|фестивал\w*|выставк\w*|строитель\w*|ремонт\w*|пекарн\w*|питом\w*|приют\w*|посуд\w*|обув\w*|футболк\w*|хостинг\w*")
BOUNDED_OPEN=rx(r"(?:это|представляем|снимаем|изда\w*|выпуска\w*|созда\w*|производим|записыва\w*|открыва\w*)\s+(?:[\w-]+\s+){0,6}(?:фильм\w*|сериал\w*|альбом\w*|книг\w*|цех\w*|пекарн\w*|курсы?|запис\w*|спектакл\w*)")

def story_evidence(row):
    title,pitch,story=row["title"],row.get("pitch",""),row.get("story","")
    if len(story)<100 or ALIAS.search(title+" "+pitch+" "+story):
        return None
    if ROLE.search(title+" "+pitch+" "+story) or MIX.search(title+" "+pitch+" "+story):
        return None
    paragraphs=row.get("paragraphs",[])
    pieces=[]
    for paragraph in [*paragraphs,story]:
        for match in FUNDS.finditer(paragraph):
            start=max(0,match.start()-35)
            end=min(len(paragraph),match.end()+235)
            local=paragraph[start:end]
            for label,pat in SPECIFIC_OBJECTS.items():
                target=pat.search(local)
                if target and target.start()>=match.start()-start-12:
                    pieces.append((label,match.group()+" / "+target.group(),local))
    kinds={r[0] for r in pieces}
    if len(kinds)==1:
        return pieces[0]
    if pieces:
        return None
    context=" ".join(paragraphs[:4])[:850] or story[:850]
    if not BOUNDED_OPEN.search(context) and not STORY_MEDIUM.search(title+" "+pitch):
        return None
    matches=[]
    for paragraph in paragraphs[:5] or re.split(r"(?<=[.!?])\s+",story[:650])[:5]:
        if not 30<=len(paragraph)<=1400:
            continue
        if outcome:=evidence(title,paragraph):
            if STORY_MEDIUM.search(title+" "+pitch) or BOUNDED_OPEN.search(paragraph):
                matches.append((*outcome,paragraph[:350]))
        for label,(medium,use) in TITLE_PITCH.items():
            first=medium.search(title+" "+pitch)
            second=use.search(paragraph)
            if first and second:
                matches.append((label,first.group()+" / "+second.group(),paragraph[:350]))
    if len({r[0] for r in matches})==1:
        return matches[0]
    return None
