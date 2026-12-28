"""Preserve bounds of relevance for the regional Kickstarter description cohort."""
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

folder=Path(sys.argv[1])
candidates=json.loads((folder/"regional-candidate-triage.json").read_text())
known={hits[0]["native_id"]:hits[0] for hits in candidates}
manual={1275030337,352832682,1162002237,806356227,1171885699,161606230,1001723373,1561672970}
for line in (folder/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    row=json.loads(line)
    native=row.get("native_id")
    if native in manual and native not in known:
        known[native]={k:row[k] for k in ("native_id","title","launch_utc","canonical_url","source_sha256")}
        known[native]["source"]=row["archive_url"]

scope={}
existing={}
included={}
holds={}
proof=[]
if 806356227 in known:
    row=known[806356227]
    campaign="https://www.kickstarter.com/projects/2036759092/advanced-fighting-fantasy-adventure-creation-system"
    rules="https://it.scribd.com/document/800379836/CB77026-Pdf-version-1-2"
    preview="https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/483969-sample.pdf"
    included["806356227"]={"title":row["title"],"source":row["source"],
        "rule":"published_aff2e_supplement_with_regional_hex_creation_and_stocking",
        "offer_type":"published_rules_supplement", "scenarios":["create","fill"],
        "scope_explanation":"Дополнение к AFF2e задаёт области примерно по 10 миль, включает построение карты дикой местности по гексам и назначение типов местности, встреч и постоянных объектов. Шестиугольная сетка предусмотрена наряду с другими разбиениями. Свидетельство относится к выпущенному дополнению.",
        "campaign":campaign,"gross_kickstarter_backings":505,"edition":"2024, CB77026 Version 1.2",
        "rules_text_source":rules,"publisher_preview":preview,
        "rules_locator":"6.1 Creating your Wilderness, pp. 196–199, including Random Wilderness Generator and Example Map"}
    proof.append({**row,**included["806356227"],"backer_unit":"gross platform campaign backings"})
if 1171885699 in known:
    row=known[1171885699]
    scope["1171885699"]={"title":row["title"],"source":row["source"],
        "rule":"published_urban_investigation_with_card_prompts",
        "scope_explanation":"Кампания и опубликованная автором редакция описывают самостоятельные расследования в одном городе с карточными подсказками. Игровое действие состоит в построении расследования с помощью колоды.",
        "creator_release":"https://seanfsmith.itch.io/exuviae"}
    proof.append({**row,**scope["1171885699"]})
for native,question in {
    161606230:"Автор подтверждает приключение для D&D 3.5 на континенте Lan’A’Nark. Форма карты и правила передвижения по континенту требуют примера из оплачивавшегося модуля.",
    1001723373:"Кампания финансировала настольную НРИ о космическом исследовании и не достигла цели. Нужен лист карты или правило перемещения между её ячейками.",
    1561672970:"Кампания настольной НРИ об исследовании постапокалипсиса отменена. Для вердикта нужны правила исследования или карта из предложенной версии.",
}.items():
    if native in known:
        row=known[native]
        holds[str(native)]=question
        proof.append({**row,"remaining_question":question})
if 1275030337 in known:
    row=known[1275030337]
    holds["1275030337"]="Для Pathfinder подтверждены готовый сеттинг Skybourne и дополнение Woodfaring Adventures: таблицы встреч, примеры карт и лесные вылазки. Открытые материалы не подтверждают геометрию региональной карты или гексагональную процедуру. Снимок со счётчиком 368 сделан до закрытия сбора."
    proof.append({**row,"funded_material":"Pathfinder setting and Woodfaring Adventures",
        "publisher_locator":"https://www.dropdeadstudios.com/skybourne-campaign-setting",
        "creator_funded_edition_details":"https://skybourne-a-pathfinder-campaign-setting.backerkit.com/hosted_preorders/project_updates?page=10",
        "pledge_manager":"https://skybourne-a-pathfinder-campaign-setting.backerkit.com/hosted_preorders/",
        "canonical_named_campaign":"https://www.kickstarter.com/projects/adammeyers/skybourne-a-pathfinder-campaign-setting",
        "gross_backings_at_archive_capture":368,"platform_state_at_capture":"live","capture_utc":"2015-02-13T17:54:54Z",
        "platform_deadline_utc":"2015-02-15T07:59:00Z",
        "needed":"Regional map image or travel/stocking procedure in the exact Woodfaring Adventures edition. Snapshot count is not a final count and the pledge manager is not an independent campaign."})
if 352832682 in known:
    row=known[352832682]
    proof.append({**row,"publisher_format":"Linked miniatures scenarios that form a solo, cooperative or competitive campaign",
        "publisher":"https://rebelminispress.com/products/adventures-in-the-lost-lands-pdf",
        "official_named_alias":"https://www.kickstarter.com/projects/atzguy/15mm-minis-and-rules-for-pulp-steam-punk-and-vsf-g",
        "gross_kickstarter_backings":35,
        "edition_rule_locator":"Adventures in the Lost Lands, Time in the Campaign / Areas",
        "observed":"Campaign travel is between adjacent named areas. An encounter can be selected in an area. No hex procedure is described in the cited rule section."})
    scope["352832682"]={"title":row["title"],"source":row["source"],"rule":"miniature_scenarios_with_adjacent_named_areas",
        "scope_explanation":"Оригинальный сбор на 15-мм миниатюры и свод связанных сценариев. Региональный переход по именованным связным областям, локальные встречи по правилам миниатюр. 35 спонсорств относятся к изданию этих материалов."}
if 1162002237 in known:
    row=known[1162002237]
    existing["1162002237"]={"title":row["title"],"source":row["source"],"rule":"already_documented_regional_mapping_and_travel_supplement",
        "scope_explanation":"Запуск Perilous Journeys финансировал выпущенное дополнение The Perilous Wilds для Dungeon World. Включал совместную подготовку карты, таблицы наполнения и опциональные гекс-шаблоны. Нативный ID уже задокументирован.",
        "evidence_ref":"../../2026-12-05-103032-perilous-wilds.json",
        "prior_rating_reconciliation":"../../final-2026-12-23/reconciliation.json"}
    proof.append({**row,**existing["1162002237"]})
if 1626796301 in known:
    row=known[1626796301]
    holds["1626796301"]="Hellfrost Atlas of the Frozen North для Savage Worlds подтверждён как отдельный сбор на географический атлас, 157 спонсорств. Пример Alantaris Isle в выпущенном модуле Fantasy Grounds показывает поселения и маршруты без гекс-сетки. Для вывода по остальному атласу нужны соответствующие карты или правила."
    proof.append({**row,"offered":"Regional and settlement maps and a geographic gazetteer for Hellfrost, Savage Worlds",
        "gross_kickstarter_backings":157,"source_state":"successful",
        "official_preview_map":"https://www.fantasygrounds.com/images/screenshots/Screenshots/TAG10017SW/screenshot4.webp",
        "official_preview_sha256":"19818897f8e4cc384c37cb91231957ddf5e005741106e1b59547e8bcfed51a59",
        "visual_observation":"Alantaris Isle: terrain, settlement markers, sea routes and geographical labels; no hex grid on the inspected published example.",
        "still_open":"Any hex geography or hex travel procedure beyond the official example."})
if 868406504 in known:
    row=known[868406504]
    holds["868406504"]="Автор подтвердил самостоятельную НРИ с отдельной мировой картой. Кампания Cleadonia завершилась без достижения цели при 42 спонсорствах. На доступном фрагменте карты видны именованные области, реки и маршруты без гекс-сетки. Требуется доступ к процедуре регионального путешествия и полной карте."
    proof.append({**row,"campaign_confirmed_offer":"Standalone tabletop RPG with a fold-out world map",
        "campaign_closed_state":"failed","pledges_reported_by_platform":42,
        "cartographer_portfolio":"https://www.behance.net/gallery/20964527/World-map-for-the-RPG-Cleadonia",
        "cartographer_public_thumbnail":"https://mir-s3-cdn-cf.behance.net/projects/404/20964527.54552c92bd1dd.jpg",
        "thumbnail_sha256":"c62c384ae0cc1a50cb2fa2cc03c69f0833a3396e335cb107b191eeb414f73562",
        "published_full_game":"https://www.drivethrurpg.com/en/product/143319/cleadonia-a-high-fantasy-adventure-game",
        "creator_linked_quickstart":"https://www.drivethrurpg.com/en/product/139011/cleadonia-temple-of-the-serpent-king",
        "still_open":"Geometry in the rest of the map and published exploration procedure."})
if 1360796826 in known:
    row=known[1360796826]
    holds["1360796826"]="Первый сбор Pythos не достиг цели. Карта мира была обещана как дополнительная цель. Издатель подтверждает последующий выпуск игры, у отдельного сбора 144 спонсорства. Пригодность региональных правил и формат карты требуют проверки, суммы двух сборов здесь не объединялись."
    proof.append({**row,"initial_campaign_state":"failed","initial_map_scope":"Stretch goal poster and high-resolution PDF",
        "published_current_game":"https://www.starlitgames.com/",
        "published_quickstart_and_scenario":"https://www.starlitgames.com/downloads/",
        "separate_later_launch":"https://www.kickstarter.com/projects/starlitgames/pythos-tabletop-rpg",
        "gross_backings_of_later_separate_campaign":144,
        "still_open":"Hex geometry or a practical regional hex procedure in the funded edition."})
if 1745534614 in known:
    row=known[1745534614]
    holds["1745534614"]="Кампания Longsword отменена. Доступный релиз в Steam подтверждает редактор боевых полей и кампаний, а оригинальная страница описывает обзорные карты, связывающие бои. Применение для региональной гекс-карты НРИ ещё не подтверждено."
    proof.append({**row,"kickstarter_state":"canceled","released_game":"https://store.steampowered.com/app/428610",
        "creator_release_notes":"https://store.steampowered.com/news/posts/?enddate=1500500664&feed=steam_community_announcements",
        "original_offer":"Battle map editor and campaign overview for linked tactical skirmishes",
        "still_open":"Hex geometry of the campaign overview or a demonstrated regional tabletop RPG workflow."})
if 325317511 in known:
    row=known[325317511]
    holds["325317511"]="Карта, связывающая приключения вокруг Whitesparrow, подтверждена оригинальной кампанией. В предыдущей партии сохранены образец и доказательства. Геометрия полной карты и региональная гекс-процедура пока неизвестны."
    proof.append({**row,"earlier_review":"../2026-12-28-013030-crowdfunding-70-kickstarter-archive-continuation/regional-review.json",
        "official_store":"https://shop.slyflourish.com/products/fantastic-adventures",
        "official_sample":"https://s3.amazonaws.com/slyflourish_content/fantastic_adventures_sample.pdf"})
if 1362527572 in known:
    row=known[1362527572]
    holds["1362527572"]="Оригинал повторно показывает набор Atlantean Map Pack. Предшествующая проверка карты издателя была сохранена. Для остальных карт и региональной процедуры финансируемой редакции сведений пока недостаточно."
    proof.append({**row,"earlier_review":"../2026-12-28-013030-crowdfunding-70-kickstarter-archive-continuation/regional-review.json",
        "publisher_map":"https://kheperapublishing.com/wp-content/uploads/2018/08/atlantismap.jpg"})
if 2043640024 in known:
    row=known[2043640024]
    holds["2043640024"]="Кампания финансировала образовательную онлайн-подписку на творческие игры. Лот Secret World Map & Guidebook обозначен как планировщик и дневник. Для проверки игровой части и геометрии карты нужен доступ к самому материалу."
    proof.append({**row,"funded_offer":"Creative planning journal and subscription to online story-based activities",
        "locator":"THE SECRET BOOK HERO and THE SECRET TIME TRAVELER reward descriptions",
        "remaining_question":"Game procedures and format of the downloadable map."})
if 227674340 in known:
    row=known[227674340]
    holds["227674340"]="Подтверждена физическая настольная игра по Acquire с целью собрать больше монет. В отдельных лотах также назван старый World Map Conversion Kit. Нужна проверка правил набора и его связи с другими кампаниями автора."
    proof.append({**row,"funded_offer":"Numbered boxed financial board game and a reward bundle with an older conversion kit",
        "remaining_question":"Kit geometry, mechanics and cross-campaign duplication."})
simple={
  218087705:("digital_voxel_game_with_in_game_world_map",
             "Сбор финансирует компьютерную игру на Unity 3D с воксельным миром. В лотах есть доступ к альфа- и бета-версиям и цифровая копия игры. Карта отображает игровую планету."),
  1843775456:("boxed_worker_placement_with_score_track",
             "Автор предлагает издание настольной игры о колонизации и размещении работников. В наградах указаны поле, планшеты, трек и лист подсчёта очков, колода открытий и правила этой игры."),
  1635799384:("lufia_digital_role_playing_sequel",
             "Автор описывает продолжение компьютерной серии Lufia, демонстрационную сборку с экраном боя и дополнительные ресурсы для карты мира этой игры."),
  1374017841:("post_apocalyptic_print_comic_with_reader_map",
             "В разделе The Campaign автор указывает тираж первого номера комикса в Kraken Print. Карта мира сопровождает историю в издании и наградах."),
  598495601:("data_art_display_of_public_cat_photographs",
             "Сбор финансирует художественную визуализацию фотографий кошек на географической карте по координатам из метаданных снимков."),
  1007541516:("illustrated_manga_volume_with_reader_map",
              "Автор предлагает первый том манги в PDF и печатном переплёте. Карта мира указана среди иллюстраций печатного тома вместе с профилями персонажей и дополнительными страницами."),
  1645255214:("digital_stealth_jrpg_with_two_dimensional_levels",
              "Автор описывает миссии в отдельных двухмерных уровнях. Лоты включают цифровую копию для PC и PDF-руководство к ней."),
  1148305814:("bicycle_documentary_photography_and_terrestrial_route_map",
              "Сбор финансирует поездку двух фотографов для документирования жизни молодых людей. В отдельном лоте карта Земли с булавками и нитью используется для нанесения велосипедного маршрута."),
  1265664091:("physical_cork_wall_travel_tracker",
              "Печатная пробковая настенная карта стран. Булавки служат для отметок о реальных поездках, лоты предлагают выбранные размеры карты."),
  515416961:("laser_cut_wooden_geographic_wall_map",
              "Лоты предлагают вырезанную из берёзы географическую карту для стены с гравировкой рек, дорог и границ, а также деревянные подставки."),
  2069594193:("digital_pc_survival_adventure",
              "Кампания предлагала скачиваемую компьютерную игру для PC. Карта мира входит в лоты цифрового проекта."),
  38281494:("eight_bit_computer_rpg_and_printed_world_map",
             "Автор предлагает 8-битную компьютерную RPG для Apple II и эмулятора, в том числе издание на дискетах и иллюстрацию карты мира."),
  1242248381:("tactical_board_game_with_square_sectors",
              "Сбор финансирует кооперативную настольную тактику по Jagged Alliance. В изданных правилах карта сценария собрана из квадратных секторов, которые освобождают в ходе партии."),
  34648586:("computer_action_rpg_overworld",
             "Автор предлагает PC-версию через Steam или прямую загрузку и описывает консольные платформы. Карта мира относится к цифровой RPG."),
  1153257627:("computer_mech_shooter_digital_deliverable",
              "Лот включает цифровую игру для Windows, Mac или Linux. Карта мира и конструкторы карт описаны как части сетевого компьютерного шутера."),
  1462863995:("decorative_graffiti_world_map_print",
               "Предмет сбора — художественные отпечатки нарисованных акрилом карт Земли, обои и футболки с этим изображением."),
  484577748:("physical_wall_art_cubes",
              "Физический набор кубиков для панно. Карта Земли служит примером настенной композиции."),
  1693482631:("two_player_tactical_carrier_nanogame",
              "Автор описывает дуэль двух авианосцев со звеньями истребителей и конечным условием победы. Лоты включают экземпляр игры с полем, жетонами и правилами, в том числе в формате print-and-play."),
  1737416839:("computer_horror_adventure_and_game_map",
              "Автор предлагает цифровую копию хоррор-игры от первого лица через Steam или прямую загрузку. Лот с картой — иллюстрация мира этой компьютерной игры."),
  967279992:("computer_tactical_game_with_overworld_travel",
             "Лоты предлагают ключи Steam. Путешествие и задания по карте мира описаны как внутриигровые действия компьютерной тактики."),
  481954124:("laser_cut_wooden_wall_art",
             "Автор предлагает деревянную настенную карту Земли для интерьера. В описании указаны лазерная резка, размеры и варианты языка."),
  221356528:("smartphone_action_role_playing_game",
              "Автор описывает мобильную RPG для iOS с боями по принципу бильярда. Карта служит для открытия зон внутри приложения, а лоты предлагают внутриигровую валюту."),
  1233148243:("literary_clue_and_historical_illustration",
              "Финансируется иллюстрация к художественно-литературному проекту. Географический слой — часть временной шкалы исторических персонажей и головоломки."),
  291569748:("cooperative_board_game_on_neighborhood_hex_board",
              "Автор описывает конечные сценарии на двустороннем поле с токенами и счётчиком времени. На двух сторонах показаны район пригорода и небольшая рыбацкая деревня.")
}
for native,(rule,reason) in simple.items():
    if native in known:
        row=known[native]
        scope[str(native)]={"title":row["title"],"source":row["source"],"rule":rule,"scope_explanation":reason}
resolved={int(native) for native in scope.keys()|existing.keys()|included.keys()}
record={"new_confirmed_count":len(included),"included_relevant_offer_by_id":included,"already_documented_relevant_offers_by_id":existing,
        "non_target_scope_by_id":scope,"scope_holds_by_id":holds,
        "regional_positive_candidates_pending":[r for native,r in known.items() if native not in resolved],
        "primary_regional_evidence":proof}
(folder/"regional-review.json").write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")
