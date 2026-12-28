"""Preserve original-source explanations and adjudications of selected topical hits."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
manual={
    12632: ("party_card_prompt_game","Карты Против Всех",
            "Застольная игра с карточками для вечеринок. На странице описано взаимодействие за столом по карточкам и подведение результата партии."),
    214541: ("simultaneous_rock_paper_scissors_card_game","КНБ",
             "В опубликованных правилах игроки разыгрывают карты камня, ножниц или бумаги, сравнивают их и считают очки до исчерпания рук."),
    5369: ("digital_adaptation_of_an_existing_board_game","Пираты для Android",
           "Автор собирал средства на перенос работающей компьютерной беты на Android. Упомянутая старая настольная игра служит основой адаптации."),
    201356: ("match_three_computer_game","Matchcraft: Efir Adventure",
             "Кампания финансировала match-3 RPG для Steam, App Store и Google Play. Путешествие между биомами встроено в компьютерную игру."),
    72690: ("digital_arcade_platform_game","Forest Riders",
            "Описание платформера и демоуровня привязано к анимации, прыжкам и разработке линейных игровых уровней. Сбор предназначен для производства новых уровней."),
    105079: ("standalone_competitive_species_survival_card_game","Эволюция. Естественный отбор",
             "Кампания предлагает локализацию соревновательной карточной игры Evolution. Карты задают характеристики видов и способы выживания, а побеждает игрок с лучшим результатом по правилам настольной партии."),
    31158: ("separate_computer_role_playing_game_launch","Ведьмы Дюны",
            "Повторный сбор средств на компьютерную игру. Автор указывает демоверсию, ранний доступ к новым уровням и отдельный бюджет после первого запуска."),
    15153: ("separate_computer_role_playing_game_launch","Witches of Dune",
            "Ранний сбор на компьютерную игру с бесплатной демоверсией, разработкой программного обеспечения и переводом."),
    144756: ("local_deduction_and_combat_board_game","Земля Вечных",
             "Партия до 90 минут проходит в поместье и окрестностях. Игроки разгадывают четыре загадки, второй исход партии определяется боем с Вечным. Игровое поле обслуживает локальный сценарий."),
    111986: ("local_miniature_skirmish_game","Гидрофилия",
             "Тактические миссии малых отрядов в одном полисе. Миниатюры 32 мм тратят очки действий на движение и стрельбу в отдельной партии."),
    207862: ("configurable_tactical_battlefield","Скандинавская битва",
             "Игроки раскладывают поле боя на 256 клеток для тактической партии. Оба режима определяют победителя по уничтоженным воинам."),
    217433: ("two_named_competitive_card_games","ДЕФЛОПЕ и ХОПА",
             "Одна кампания за две настолки. Первая посвящена конкуренции ресторанов через торги и розыгрыш карт, вторая розыгрышу карт и реакции участников."),
    131728: ("two_named_competitive_board_games","Cytosis и Century: Spice Road",
             "Сбор за две локализации. Cytosis использует размещение рабочих в областях клетки, Century покупку, обмен и продажу специй с помощью карт."),
    216846: ("party_card_vote_game","КОММЕНТЫ",
             "Игроки сопоставляют карточки комментариев с превью видеороликов и разыгрывают раунды по этим парам."),
    127560: ("local_flicking_board_game","Тульская Блоха",
             "На раскладном игровом поле участники щелчками перемещают блох. Партия ограничена физическим игровым полем."),
    146608: ("local_pipe_builder_board_game","Фонтан драгоценностей",
             "Семейная игра на сборку соединений трубопроводов для драгоценных камней на поле отдельной партии."),
    180465: ("fixed_party_storytelling_game","Подслушано",
             "Участники пишут истории и передают их читающему, фигурки на планшетах отмечают состояние партии."),
}
hold={
    205319: "Площадка помечает вторую волну. Нужен предшествующий нативный ID и сопоставление срока и суммы прежде, чем добавлять независимый вердикт.",
}
items={}
for row in map(json.loads,(folder/"frozen-results.ndjson").open()):
    key=row.get("native_id")
    if row["status"]!="ready_to_review" or key not in manual.keys() | hold.keys():
        continue
    if key not in items or len(row["story"])>len(items[key]["story"]):
        items[key]=row

decisions={}
holds=[]
for key,row in items.items():
    source=row["archive_url"]
    if key in manual:
        rule,product,proof=manual[key]
        decisions[str(key)]={"rule":rule,"exact_product":product,"source":source,
                            "scope_explanation":proof}
    else:
        holds.append({"native_id":key,"title":row["title"],"source":source,
                      "campaign_gross_pledges":row["supporters"],"reason":hold[key]})
pair=[]
for key in (15153,31158):
    if key in items:
        row=items[key]
        pair.append({field:row.get(field) for field in ("native_id","archive_url","title","timer_text","supporters","pledged_rub")})
if len(pair)!=2 or pair[0]["timer_text"]==pair[1]["timer_text"] or pair[0]["pledged_rub"]==pair[1]["pledged_rub"]:
    for key in ("15153","31158"):
        decisions.pop(key,None)
result={"new_confirmed_regional_hexcrawl_signals":[],
        "held_candidates":holds,"scope_decisions_by_native_id":decisions,
        "witches_of_dune_launch_pair":{"first_party_records":pair,
            "disposition":"Distinct native campaigns with separate collection end dates and pledged amounts. The August source explicitly records changed scope and budget following the first launch."}}
(folder/"material-verified-candidates.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
