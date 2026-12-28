"""Preserve manual source adjudications and open regional claims."""
import json
from pathlib import Path
import sys

p=Path(sys.argv[1])
candidates=json.loads((p/"regional-candidate-triage.json").read_text())
known={r[0]["native_id"]:r[0] for r in candidates}
notes={
    321396033:("digital_platform_game_world_map",
               "Карта мира используется для выбора одного из уровней платформенного шутера. Автор сравнивает порядок прохождения с Mario 3."),
    1336968280:("digital_maze_game",
                "Сбор финансирует компьютерный лабиринт. Автор указывает iOS и Android, а упоминание карты относится к появлению имени спонсора в цифровой игре."),
    442379675:("digital_console_rpg_world_map",
               "Кампания финансировала RPG для Mac, PC и Xbox. Отмеченная карта мира встроена в цифровую игру и иллюстрирует масштаб её мира."),
    1078604684:("computer_dungeon_crawler_overland_level_selection",
                "Карта связывает подземелья в компьютерной игре. Автор описывает перемещение по клеткам от первого лица, разработку ПО и цифровые версии."),
    1219229662:("digital_online_world_maps",
                "Сбор финансирует сетевую PC MMORPG с картами планет внутри игры. Описание указывает размещение серверов и цифровую поставку."),
    55640214:("digital_active_time_battle_rpg",
              "Сбор относится к первой главе компьютерной RPG с Active Time Battle. Автор описывает виртуальный геймпад, мобильный интерфейс и iOS среди целей."),

    1140414948:("printed_real_world_cycling_journal",
                "Печатный журнал предназначен для записей и зарисовок о поездках на велосипеде. Карта отмечает реальные места поездки автора."),

    1534693397:("competitive_economic_board_game_with_hex_tiles",
                "Гексы на поле обозначают позиции плиток компаний. Опубликованные издателем правила описывают слияние компаний, куплю и продажу акций и победу по капиталу. World Map Conversion Kit обозначен в отдельном лоте для первого тиража."),

    1735171959:("digital_two_dimensional_island_exploration",
                "Автор описывает разработку двумерной игры и цифровую загрузку готовой игры как лот. Исследование островов является внутриигровой механикой."),
    1665674977:("digital_massively_multiplayer_exploration",
                "Краудфандинг относится к компьютерной MMO с большим общим миром и клиентами для Linux и Mac. Путешествия происходят в программном мире игры."),

    2010056893:("specific_minecraft_server",
                "Кампания собирала поддержку на RPG/PvP-сервер Minecraft. Исследование карты относится к игре на сервере, а уровни спонсорства дают внутриигровые ранги."),
    679715268:("computer_economic_game_with_in_game_world_map",
               "Авторы описывают программирование экономической игры. Карта отображает игровую экономику и размещение рынков; цель состоит в управлении ценами и накоплении капитала."),

    454009721:("play_by_post_website_with_illustrative_world_map",
               "Базовая цель в 10 000 AUD финансировала сайт текстовой игры с модераторами, персонажами и событиями. Карта мира на опубликованной иллюстрации без гексовой сетки, лоты предлагают её загрузку как изображение. Интерактивная анимация карты перечислена среди возможностей при 80 000–100 000 AUD и выше."),

    1462863995:("finished_decorative_world_map_print",
                "Автор собирал средства на тираж собственных акриловых картин с изображением земного шара. Лоты предлагали готовые изображения для печати и оформления интерьера."),
    996345475:("competitive_economic_board_game_with_map_conversion",
                "Игроки размещают плитки компаний, торгуют акциями и получают выплаты при слиянии. Лот World Map Conversion Kit даёт вариант правил экономической игры с сертификатами акций."),

    1455371823:("economic_board_game_with_hex_company_tiles",
                "Издание обновлённой версии экономической игры. При соприкосновении двух гексагональных плиток образуется компания, а покупка и продажа акций определяют результат."),
    1975583309:("fixed_competitive_card_game",
                "В Arkon игроки получают кланы через ставку и розыгрыш карт общей колоды из 52 карт. Изображение карты мира относится к оформлению лота, а действия партии описаны колодой."),
    1434276134:("digital_action_role_playing_game",
                "Лоты предлагают цифровую копию Action RPG и компьютерное дополнение для совместной игры. Карта показана в контексте интерфейса и мира видеоигры."),
    1694107561:("digital_real_time_strategy",
                "Сбор предлагал компьютерную стратегию в реальном времени, доступ к закрытой бете и цифровое изображение карты мира Хендрики в лоте."),
    1033797930:("digital_third_person_moba",
                "Кампания финансировала трёхмерную сетевую боевую игру. Исследование островов входит в 20–40-минутные матчи PvP/PvE."),

    2043035221:("astronomy_board_game_using_real_earth_and_sky",
                "Игроки-астрономы посещают реальные континенты и наблюдают созвездия для набора очков навигации. Партия завершается достижением Луны; карта отображает реальное небо и географию."),

    543216131:("downloadable_computer_dungeon_crawler",
               "Предмет сбора — компьютерный dungeon crawler. Лот предлагает DRM-free копию игры, возможный ключ Steam, руководство и готовое изображение карты мира."),
    755705997:("competitive_economic_board_game_expansion",
               "В оригинальном лоте две дополнительные плитки позволяют открыть, закрыть или увеличить компанию на поле. Вариант правил издавался как расширение экономической настольной игры."),
    712317194:("competitive_board_game_economic_variant",
               "Цель партии — собрать больше монет, чем соперники. В лотах описаны варианты игры с картами и размещением на клетках поля."),

}
extra_holds={
    "1279559829":"Previously established Forbidden Lands core campaign. Its archived hex-map evidence reconfirms the known signal; the campaign was recorded before this pass.",
    "886064623":"The campaign promises a core role-playing system, Players Book, Game Masters Guide and a full-color world map. Public text and rewards do not establish hex topology or an applicable regional traversal procedure.",
    "2111341695":"Augmented reality game creation software. Creator examples from the opened source do not settle whether any regional map workflow is offered.",
}
named={}
for native,(rule,proof) in notes.items():
    if native in known:
        row=known[native]
        named[str(native)]={"rule":rule,"scope_explanation":proof,
                            "source":row["source"],"title":row["title"]}
if "996345475" in named:
    named["996345475"]["related_campaign_id"]=1534693397
    named["996345475"]["launch_identity_note"]="Original 2016 MEGAcquisitions campaign and 2020 GOLD follow-up have distinct first-party native IDs and launch dates under the same creator."
if "1534693397" in named:
    named["1534693397"]["publisher_rule_source"]="https://acquisitiongames.com/index.php/megacquire-gold"
    named["1534693397"]["publisher_condensed_rules"]="https://acquisitiongames.com/index.php/megacquire-gold/condensed-version-of-megacquire-gold"
if "454009721" in named:
    from hashlib import sha256
    image=p/"admoxin-public-campaign-image-0.png"
    named["454009721"]["publisher_campaign_image_source"]="https://s3.amazonaws.com/ksr/assets/002/509/591/4df16ab54dd6253e43d705f0c2be881f_large.png"
    named["454009721"]["publisher_campaign_image_locator"]="World map illustration; What is Admoxin?; How are these unique features managed/maintained?; Funding Milestones."
    if image.exists():
        named["454009721"]["publisher_campaign_image_sha256"]=sha256(image.read_bytes()).hexdigest()
    named["454009721"]["status_at_captured_page"]={"state":"live","capture_utc":"2014-09-09T14:47:00Z",
                                                            "pledged_aud":17,"gross_backers":7,
                                                            "use":"Point-in-time observation only."}
    named["454009721"]["terminal_outcome_followup"]="The exact public CDX path supplied only two captures from 2014-09-09 at 14:47 UTC, both before the 2014-10 deadline. Terminal outcome remains unverified in this source."
record={
    "new_confirmed_count":0,
    "non_target_scope_by_id":named,
    "scope_holds_by_id":extra_holds,
    "regional_positive_candidates_pending":[r[0] for r in candidates if r[0]["native_id"] not in notes and r[0]["native_id"]!=1279559829],
    "reconfirmed_previously_recorded_campaigns":[
        {**known[1279559829],"prior_evidence":"agent-work/research/crowdfunding/2026-12-20-063328-kickstarter-archive.json"}
    ] if 1279559829 in known else [],
}
(p/"regional-review.json").write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")
