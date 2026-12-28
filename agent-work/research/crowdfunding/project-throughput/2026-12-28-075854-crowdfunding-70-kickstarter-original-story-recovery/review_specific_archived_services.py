"""Apply distinct funded-service and equipment rules to retained non-Kickstarter campaign bodies."""
from collections import Counter
import json
from pathlib import Path
import sys

import screen_primary_use as screen

additional_rules={
    "fr": {
        "named_educational_workshop_or_school_service": (
            r"ateliers? de (?:couture|céramique|poterie|menuiserie|danse)|école de (?:danse|musique)|"
            r"laboratoire p[ée]dagogique|classes? de (?:découverte|musique|cuisine)|"
            r"cours de (?:chant|danse|poterie|cirque)",
            r"am[ée]nag\w*|acheter|ouvrir|lancer|organis\w*|cours|formation|initia\w*",
            r"enseignant\w*|inscription\w*|salles? de cours|professionnel\w*|instruments?|tours? de potier|"
            r"machines? à coudre|four (?:de|pour)|bancs? de travail|intervenant\w*|par semaine|"
            r"équipement\w*|mobilier|habilita\w*",
        ),
        "specific_repair_or_consumer_equipment": (
            r"vélo (?:électrique|cargo)|atelier (?:de réparation|vélo)|station de recharge|"
            r"machine [àa] coudre|imprimante 3d|matériel (?:photographique|de sonorisation)|"
            r"grande table de coupe|panneaux? photovoltaïques|panneaux? solaires|"
            r"serrurerie|dépannage (?:vélo|informatique)",
            r"achat|acheter|fabriqu\w*|install\w*|répar\w*|construi\w*|lou\w*|produi\w*|acqu[ée]rir",
            r"outils?|pièces détachées|matières premières|maintenance|batterie|moteur|soud\w*|"
            r"cadre en|branchement|devis|montage|électri\w*|photovoltaï\w*|kilowatts?",
        ),
        "literal_sports_training_or_equipment": (
            r"club (?:de judo|d.escrime|d.aviron|de voile|de basket|de volleyball)|"
            r"équipement sportif adapté|fauteuil de (?:sport|basket)|tapis de judo|salle de musculation|"
            r"skatepark|canoë[ -]kayak|bateau d.aviron",
            r"acheter|achat|entraîn\w*|entraînement|équiper|install\w*|aménag\w*|ouvrir|construi\w*",
            r"comp[ée]tit\w*|athl[èe]t\w*|licenci[ée]\w*|r[ée]gates?|co[ûu]t|coach\w*|"
            r"combinaisons?|casques?|rampes?|rames?|vestiaires?|mat[ée]riel sportif|tournoi\w*",
        ),
    },
    "ru": {
        "named_educational_workshop_or_school_service": (
            r"школ\w* (?:танц\w*|вокал\w*|гитар\w*|рисовани\w*|шить\w*|керамик\w*)|"
            r"курсы? по (?:шитью|фотографи\w*|вокалу|керамик\w*)|"
            r"мастер[ -]класс\w* по (?:керамик\w*|гончар\w*|рисовани\w*|рукодели\w*|шить\w*)|"
            r"заняти\w* (?:по вокалу|по рисовани\w*|на гитар\w*)|оборудовани\w* учебн\w* класса",
            r"обуч\w*|препода\w*|организ\w*|откры\w*|оборуд\w*|аренд\w*|созда\w*",
            r"преподава\w*|педагог\w*|аренда|заняти\w* в групп\w*|стоимост\w* занят\w*|"
            r"музыкальн\w* инструмент\w*|пособи\w*|материал\w*|"
            r"гончар\w* круг\w*|швейн\w* машин\w*|станок\w*|учебн\w* программ\w*",
        ),
        "funded_repair_or_specific_equipment": (
            r"велосипед\w* (?:с электропривод\w*|электрическ\w*)|электровелосипед\w*|"
            r"ремонтн\w* мастерск\w*|веломастерск\w*|токарн\w* стан\w*|"
            r"гончар\w* печ\w*|столяр\w* мастерск\w*|3d[ -]принтер\w*|"
            r"солнечн\w* панел\w*|зарядн\w* станци\w*|стерилизатор\w* для инструмент\w*|"
            r"звуков\w* оборудовани\w*|меха\w* для гармони\w*|музыкальн\w* инструмент\w* ручн\w* работ\w*",
            r"покуп\w*|сборк\w*|изготов\w*|откры\w*|ремонт\w*|монтаж\w*|"
            r"изобрет\w*|серийн\w* выпуск\w*|оборуд\w*|постав\w*|закуп\w*",
            r"стан\w*|двигател\w*|аккумулятор\w*|запчаст\w*|компонент\w*|"
            r"смет\w*|дорогостоящ\w*|себестоимост\w*|фрез\w*|крепеж\w*|креплени\w*|"
            r"мощност\w*|металл\w*|инструмент\w*|монтаж\w*|провод\w*|контроллер\w*",
        ),
        "literal_sports_equipment_or_program": (
            r"клуб\w* (?:дзюдо|плавани\w*|фехтовани\w*|баскетбол\w*)|"
            r"спорт\w* (?:инвентар\w*|секци\w*)|бассейн\w* для детей|скейт[ -]?парк\w*|"
            r"спортивн\w* коляск\w*|лыжн\w* инвентар\w*|лодк\w* для гребл\w*",
            r"закуп\w*|куп\w*|оборуд\w*|постро\w*|провес\w*|обуч\w*|откры\w*|"
            r"развива\w*|тренир\w*|установ\w*",
            r"тренер\w*|инструктор\w*|соревновани\w*|секци\w*|бассейн\w*|трениров\w*|"
            r"защит\w* экипиров\w*|лыж\w*|гребл\w*|стоимост\w*|одежд\w*|шлем\w*|"
            r"пандус\w*|рамп\w*|волейбол\w*|единоборств\w*",
        ),
    }
}

screen.RULES={lang:{name:tuple(map(screen.rx,terms)) for name,terms in families.items()}
              for lang,families in additional_rules.items()}

context = {
    59948: ("0c5e317c4a90476828558523901aa8ae26e4a8c95b2d125b0aa7ce969c7a3ddc",
            "manual_verified_braille_reading_edition",
            "Сбор оплачивает бумагу для печати шрифтом Брайля, картон для страниц, пластик для иллюстраций и работу типографии. 3D-принтер используется для иллюстраций книги."),
    30737: ("05dafc8a05c1064ba065a4367c5cc28e73c41faee585972cc4cf3fd91ba60633",
            None,
            "Видеоканал, занятия и печать подарков входят в предложение. Основной финансируемый комплект требует дополнительной проверки."),
    186020: ("653895487e732a655ea4de364b68aaba83d50dd445c88f6730265ee1f5032686",
             "manual_verified_equipment_for_physical_altai_bicycle_tours",
             "Страница объявляет предварительную запись на физические туры по Алтаю и описывает сборку электровелосипедов для поездок."),
    7734: ("6e4c23d92037890a840ab6d6b01cef0dd5b86f2db2370a07114293c0f88a6aa6",
           "manual_verified_guided_physical_city_bicycle_tours",
           "Автор запускает еженедельные экскурсии на электрических велосипедах по Москве, с заявленными дневными и ночными маршрутами."),
}

def context_review(folder):
    path=folder/screen.OUTCOMES["Boomstarter"]
    pending=folder/"preserved-primary-pending.ndjson"
    audit=folder/"stocked-source-audit.json"
    cases={}
    accepted=[]
    for row in map(json.loads,path.open()):
        native=row["native_id"]
        if native not in context:
            accepted.append(row)
            continue
        digest, rule, finding=context[native]
        assert row["source_sha256"]==digest
        cases[native]={k:row[k] for k in ("native_id","archive_url","source_sha256","source_frame_row","source_frame_ref")}
        cases[native].update(rule=rule,finding=finding,preliminary_rule=row["rule"])
        if rule is None:
            with pending.open("a") as out:
                print(json.dumps({**cases[native],"platform":"Boomstarter",
                    "canonical_url":row["canonical_url"],"reason":"creator_offer_has_multiple_purpose_components"},ensure_ascii=False),file=out)
        else:
            row.update(rule=rule,scope_explanation=finding)
            accepted.append(row)
    screen.write_records(path,accepted)
    details=json.loads(audit.read_text())
    details["Boomstarter"]["after_exact_context_check"]={"decisions":len(accepted),"rules":dict(Counter(r["rule"] for r in accepted))}
    (folder/"stocked-source-audit.json").write_text(json.dumps(details,ensure_ascii=False,indent=2)+"\n")
    (folder/"archived-service-context-review.json").write_text(json.dumps(cases,ensure_ascii=False,indent=2)+"\n")
    targeted_holds=[row for row in map(json.loads,pending.open()) if row.get("reason") in {
        "exact_named_known_population_membership_requires_reconciliation","creator_offer_has_multiple_purpose_components"}]
    (folder/"new-other-platform-holds.json").write_text(json.dumps(targeted_holds,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    folder=Path(sys.argv[1])
    screen.run(folder,Path(sys.argv[2]),preview="--preview" in sys.argv)
    context_review(folder)
