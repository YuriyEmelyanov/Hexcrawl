"""Preserve bounds of relevance for the regional Kickstarter description cohort."""
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

folder=Path(sys.argv[1])
candidates=json.loads((folder/"regional-candidate-triage.json").read_text())
known={hits[0]["native_id"]:hits[0] for hits in candidates}
manual={1275030337,352832682,1162002237,798076819,24991018,1863086024,1410397339,
        648314571,2103689243,968652183,1181486974,714639709,2058837862,94919262,
        1958480370,1638288591,725856887,763688026,1964442497,1516579517,1314588834,
        1558413085,1888520876,1214728481,1337118757,679733356,606011916,1581619506,
        1007160049,2041675242,1808303352,1343621031,1404189412,1663696816,690894695,
        957361751,420721531,1484734172,409000857,59196327,704913184,296511443}
for line in (folder/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    row=json.loads(line)
    native=row.get("native_id")
    if (native in manual or native in {1263995482,1538240146}) and native not in known:
        known[native]={k:row[k] for k in ("native_id","title","launch_utc","canonical_url","source_sha256")}
        known[native]["source"]=row["archive_url"]

scope={}
existing={}
included={}
holds={}
proof=[]
if 950277791 in known:
    row=known[950277791]
    existing["950277791"]={"title":row["title"],"source":row["source"],"native_id":950277791,
        "already_documented_ref":"agent-work/research/crowdfunding/kickstarter-2012-123441.json",
        "campaign":"https://www.kickstarter.com/projects/autarch/dwimmermount",
        "publisher_release":"https://forum.autarch.co/t/dwimmermount-thats-all-he-wrote/3800/22",
        "cartographer_release":"https://batintheattic.blogspot.com/2014/08/dwimmermount-is-released.html",
        "gross_campaign_backings":1023,"editions":["Labyrinth Lord","ACKS"],
        "scope_explanation":"The original Wilderness Philosopher tier offered the outdoor hex map. The published map and two editions belong to the same Kickstarter launch. Keep 1,023 once at campaign level and do not assign it to that tier or each system."}
if 90870929 in known:
    row=known[90870929]
    holds["90870929"]="The native archive and publisher FAQ establish a narrated adventure game with an overview board. Regional hex rules remain unresolved."
    proof.append({"disposition":"held_unconfirmed_regional_hex_rules","title":row["title"],"source":row["source"],"native_id":90870929,
        "campaign":"https://www.kickstarter.com/projects/gamesalute/story-realms",
        "historical_alias":"https://www.kickstarter.com/projects/springboard/story-realms",
        "alias_proof":"https://www.kickstarter.com/projects/springboard/story-realms/posts/387654",
        "publisher_faq":"https://www.kickstarter.com/projects/gamesalute/story-realms/faqs",
        "gross_campaign_backings":887,
        "scope_explanation":"The original pledge tiers and publisher FAQ establish a box of narrated adventures, an illustrated world book and a board. They do not establish hex geometry or regional movement. The archived Story Realms and current Storm Hollow names identify one campaign."})
if 628435005 in known:
    row=known[628435005]
    included["628435005"]={"title":row["title"],"source":row["source"],"native_id":628435005,
        "rule":"already_documented_system_neutral_published_regional_hexcrawl",
        "signal_type":"previously_documented_regional_campaign",
        "offer_type":"system_neutral_published_regional_campaign",
        "already_documented_ref":"agent-work/research/crowdfunding/kickstarter-2017-123441.json",
        "publisher_release":"https://shop.swordfishislands.com/the-dark-of-hot-springs-island/",
        "gross_campaign_backings":390,
        "scope_explanation":"The original successful Kickstarter and the publisher's released GM book identify the already documented ready regional hexcrawl. The single campaign supports a system-neutral product."}
    proof.append({**row,**included["628435005"]})
cavemaster_file=folder/"cavemaster-primary-evidence.json"
if cavemaster_file.exists():
    evidence=json.loads(cavemaster_file.read_text())
    for line in (folder/"retrieved-results.ndjson").open():
        if not line.endswith("\n"):
            continue
        row=json.loads(line)
        if (row.get("native_id"),row.get("archive_url"),row.get("source_sha256")) != (
                604811557,evidence["archive_url"],evidence["source_sha256"]):
            continue
        included["604811557"]={
            "title":row["title"],"source":row["archive_url"],"native_id":604811557,
            "rule":"cavemaster_published_core_regional_hex_map_and_travel",
            "signal_type":"regional_hex_rules","offer_type":"published_core_rulebook_and_introductory_adventure",
            "scenario_context":["ready_regional_adventure","fill_regional_sites","record_regional_travel"],
            "campaign_gross_backings":65,
            "scope_explanation":"В основном своде Cavemaster подтверждены готовая региональная карта, подготовка мест и учёт дневного перемещения по гексам. Во вводном приключении показана процедура движения двух групп по этой карте.",
            "primary_evidence":"cavemaster-primary-evidence.json",
        }
        proof.append({**included["604811557"],"source_sha256":row["source_sha256"],"launch_utc":row["launch_utc"]})
        break
if 1263995482 in known:
    row=known[1263995482]
    existing["1263995482"]={"title":row["title"],"source":row["source"],"native_id":1263995482,
        "already_documented_ref":"agent-work/research/crowdfunding/kickstarter-2011-123441.json",
        "campaign":"https://www.kickstarter.com/projects/autarch/adventurer-conqueror-king",
        "release":"https://forum.autarch.co/t/adventurer-conqueror-king-is-here-in-pdf/1974",
        "open_rules":"https://tkurtbond.github.io/ACKS/acks_srd",
        "gross_campaign_backings":246,"edition":"ACKS 1e",
        "scope_explanation":"The 2011 original campaign and 2012 first-edition release are already documented. Keep this identity and its wilderness hex procedures distinct from the separate ACKS II launch. No new weight is applied."}
if 1538240146 in known:
    row=known[1538240146]
    included["1538240146"]={"title":row["title"],"source":row["source"],"native_id":1538240146,
        "status":"included_verified_original_regional_fill_offer",
        "rule":"short_order_heroes_locations_independent_wilderness_fill_tool",
        "signal_type":"system_neutral_wilderness_location_generation",
        "scenario_context":["fill_places_in_wilderness"],
        "offer_type":"system_neutral_location_trait_deck",
        "campaign":"https://www.kickstarter.com/projects/calicogames/short-order-heroes-locations",
        "scope_explanation":"Original creator offers a 54-card deck and instructs the GM to draw two traits and apply them to a base location type. The campaign explicitly names filling out a fantasy wilderness.",
        "original_offer_locator":"Short Order Heroes: Locations; Draw two location traits; wilderness use; SINGLE and DOUBLE reward tier deck selection.",
        "gross_campaign_backings":None,"pledges_receiving_the_deck":None,"fulfillment":"unverified",
        "eligibility_note":"This verifies the intended wilderness-filling procedure. The offer is system-neutral, there is no verified hex geometry, and the final funding and fulfillment are unverified. Keep all numerical rating inputs unchanged.",
        "separate_base_game_campaign":"https://www.kickstarter.com/projects/calicogames/short-order-heroes",
        "dedup":"The 2013 base and 2014 Locations launch are distinct. The base game's 347 pledges are not assigned to the later deck."}
    proof.append({**row,**included["1538240146"]})
if 34763826 in known:
    row=known[34763826]
    included["34763826"]={"title":row["title"],"source":row["source"],
        "rule":"numenera_funded_regional_hex_annotation_map",
        "scope_explanation":"Отдельный сбор картографа Christopher West включал двустороннюю гекс-карту The Steadfast и The Beyond. На одной стороне обозначены основные области без большинства объектов, на другой оставлены пустые гексы для нанесения открытий.",
        "signal_type":"regional_hex_mapping_accessory","offer_type":"printable_or_printed_hex_map_for_annotation",
        "scenario_context":["manual_fill_and_annotation"],"campaign_gross_backings":829,
        "pledges_receiving_the_hex_component":None,
        "eligibility_note":"Кампания также предлагала отдельную карту города Qi. 829 относится ко всей кампании. Доказательство относится к ручному заполнению и учёту открытий. Применимость числового сигнала к v8 требует проверки действующей модели, условий лотов и выпуска соответствующего бонуса.",
        "campaign":"https://www.kickstarter.com/projects/mapmaker/numenera-poster-maps-of-the-ninth-world",
        "campaign_faq":"https://www.kickstarter.com/projects/mapmaker/numenera-poster-maps-of-the-ninth-world/faqs",
        "same_campaign_story_mirror":"https://www.backerkit.com/projects/5850/redirect_to_platform",
        "campaign_locator":"The World Map; $18,000 unlocked stretch goal; World Hex Map and Blank World Hex Map illustrations",
        "dedup":"BackerKit mirror refers to Kickstarter native ID 34763826. The 2012 Numenera launch and Monte Cook Games’ 2014 Maps of the Ninth World product are separate provenance with no backings added here."}
    proof.append({**row,**included["34763826"]})
if 679733356 in known:
    row=known[679733356]
    included["679733356"]={"title":row["title"],"source":row["source"],
        "rule":"published_calidar_setting_with_meryath_regional_hex_map",
        "scope_explanation":"Выпущенный CAL1 In Stranger Skies сопровождался второй картой-постером Meryath с региональной гекс-сеткой. Картограф Thorfinn Tait показывает её и отличает от топографической карты в книге.",
        "signal_type":"regional_hex_mapping_accessory","offer_type":"gazetteer_with_published_regional_hex_map",
        "scenario_context":["prepare_regional_map_with_source_geography"],
        "campaign_gross_backings":397,"pledges_receiving_the_hex_component":None,
        "campaign":"https://www.kickstarter.com/projects/ambreville/world-of-calidar",
        "same_campaign_story_mirror":"https://www.backerkit.com/projects/8738/redirect_to_platform",
        "cartographer_release_evidence":"https://www.youtube.com/watch?v=Bl_0tY-XoP8",
        "cartographer_interview":"https://pandius.com/Threshold_11.pdf#page=30",
        "campaign_locator":"Admiral reward and Meryath cloth map option; author describes poster packages separately from books.",
        "eligibility_note":"This confirms a specific released regional hex map, with no inferred count of qualifying orders or independent hexcrawl rules."}
    proof.append({**row,**included["679733356"]})
if 163989446 in known:
    row=known[163989446]
    included["163989446"]={"title":row["title"],"source":row["source"],
        "rule":"avalon_solo_adventure_regional_hex_travel",
        "scope_explanation":"В самостоятельном дополнении для соло-игры по D&D 5e описана региональная карта с рельефом и достопримечательностями. За день верхом группа проходит один гекс пересечённой местности, два по открытой местности или четыре по дороге.",
        "signal_type":"hex_travel_rules_supplement","offer_type":"solo_play_supplement_for_dnd5e",
        "scenario_context":["play_on_regional_hex_map"],"campaign_gross_backings":514,
        "campaign":"https://www.kickstarter.com/projects/700532845/avalons-solo-adventure-system",
        "publisher_preview":"https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/252413-sample.pdf#page=8",
        "edition_locator":"Avalon Solo Adventure Preview #1, printed pages 6–8, Map Hexes and Travel Distance",
        "eligibility_note":"The published supplement confirms hex travel rules for the solo mode. Its campaign is separate from the follow-up campaign for adventure books. The rules are not part of the D&D 5e core."}
    proof.append({**row,**included["163989446"]})
if 957361751 in known:
    row=known[957361751]
    included["957361751"]={"title":row["title"],"source":row["source"],
        "rule":"tegel_manor_published_numbered_regional_hex_map",
        "scope_explanation":"В изданном Tegel Manor: Outside Maps подтверждена нумерованная гекс-карта окрестностей деревни. На ней показаны река, дороги, леса и отдельные места. В книге глава The Lands About Tegel Village описывает окрестности, случайные встречи и несколько мест.",
        "signal_type":"regional_hex_mapping_accessory",
        "offer_type":"published_adventure_and_numbered_regional_hex_map",
        "scenario_context":["prepared_wilderness_geography","wilderness_encounter_content"],
        "campaign_gross_backings":1355,"pledges_receiving_the_hex_component":None,
        "campaign":"https://www.kickstarter.com/projects/froggodgames/tegel-manor-returns",
        "same_campaign_mirror":"https://www.backerkit.com/projects/froggodgames/tegel-manor-returns",
        "publisher_adventure":"https://www.froggodgames.com/products/36357",
        "publisher_map":"https://www.froggodgames.com/products/40229",
        "publisher_public_map_preview":"https://www.froggodgames.com/cdn/shop/products/Outside-768x689-1_d17d00f5-d4b6-4507-be49-1ae63f749609.png?v=1666892194&width=1946",
        "publisher_public_map_preview_sha256":"cd391993131efaa177f994c7ee53dfbf7b3f2cbb42ac46d327e6f658b1763bea",
        "printed_book_preview":"https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/289544-sample.pdf",
        "edition_locator":"Tegel Manor (Frog God Games, 2019), introduction and Chapter 2: The Lands About Tegel Village, starting p. 12.",
        "eligibility_note":"The published wilderness map and adventure contents are confirmed. The available preview does not show the Chapter 2 entries in full, so a coordinate-by-coordinate playable key and an independent hex travel procedure are pending.",
        "dedup":"The BackerTracker page mirrors Kickstarter ID 957361751. The publisher separately sells the same Outside Maps and the overall pledge figure is not counted twice."}
    proof.append({**row,**included["957361751"]})
if 778989640 in known:
    row=known[778989640]
    included["778989640"]={"title":row["title"],"source":row["source"],
        "rule":"east_mark_english_red_box_optional_regional_hex_mapping",
        "scope_explanation":"В выпущенной английской Red Box рассказчик готовит карту открытой местности заранее. Для больших областей допускается гекс-сетка или квадратная сетка с масштабом 5, 10 или 25 км на ячейку. На карте отмечают географию и контролируют движение по мере исследования.",
        "signal_type":"regional_hex_rules","offer_type":"published_english_core_rules",
        "scenario_context":["prepare_regional_hex_map","record_regional_travel"],
        "campaign_gross_backings":427,"pledges_receiving_the_hex_component":None,
        "campaign":"https://www.kickstarter.com/projects/davebrown/adventures-in-the-east-mark-the-red-box",
        "published_basic_rule_set":"https://www.nobleknight.com/P/2147557191/Adventures-in-the-East-Mark---Basic-Rule-Set",
        "original_rules_text":"https://pdfcoffee.com/adventures-in-the-east-mark-basic-rule-set-red-box-b-w-pdf-free.html",
        "edition_locator":"Adventures in the East Mark Basic Rule Set (Red Box), Adventuring in the Outdoors and Distance and Movement, printed pp. 74–75.",
        "eligibility_note":"This is a supported map scale and an optional grid geometry. The text is sufficient for map preparation, while a distinct hex-by-hex stocking engine or a complete keyed hexcrawl has not been established here.",
        "dedup":"The English Red Box was the Kickstarter product. The Valion world map mentioned for the Blue Box is a separate planned offer, with no backings added for it."}
    proof.append({**row,**included["778989640"]})
regional_holds={
    59196327:("В лотах Spirit Dragons подтверждены колода и иллюстрированный Field Guide. Страница отдаёт лоты без авторского описания. Игровое назначение колоды и содержание справочника требуют отдельной проверки.",[]),
    606011916:("Дополнение Wilderness к Houses of the Blooded собрало 259 спонсорств. Глава The Wild Places позволяет определить типы областей провинции и добавить ресурсы. Правил регионального перемещения по гексам в проверенной главе не установлено.",
        ["https://www.kickstarter.com/projects/johnwickpresents/houses-of-the-blooded-wilderness",
         "https://www.backerkit.com/projects/johnwickpresents/houses-of-the-blooded-wilderness",
         "https://files.spawningpool.net/docs/Vault2.0.-.TTRPG-Gamebooks/FATE%20%28fudge%29%20%5Bmulti%5D/Houses%20of%20the%20Blooded/Wilderness.pdf#page=16"]),
    1581619506:("Admiral o' the High Seas получил 132 спонсорства. Первоисточник описывает морские приключения и бой кораблей для Pathfinder и D&D 4e. Путешествие по региональной гекс-карте в оплаченной редакции пока не подтверждено.",
        ["https://www.kickstarter.com/projects/enworld/admiral-o-the-high-seas-naval-adventures-pathfinde"]),
    1007160049:("Кампания Orbis Terrarum получила 122 спонсорства, книга выпущена. Из просмотренного издательского фрагмента подтверждена география мира. Картографическая сетка и процедура регионального перемещения остаются открытыми.",
        ["https://www.kickstarter.com/projects/orbisrpg/orbis-terrarum-rpg",
         "https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/133343-sample.pdf"]),
    2041675242:("Galactic Baroque RPG Universe Generator получил 47 спонсорств. Автор показывает таблицы генерации галактик, звёзд и планет. Для включения требуется подтвердить привязку к региональной гекс-сетке.",
        ["https://www.kickstarter.com/projects/lordpelius/galactic-baroque-rpg-universe-generator",
         "https://www.kicktraq.com/projects/lordpelius/galactic-baroque-rpg-universe-generator/"]),
    1808303352:("Выпуск Far Away Land OSR для Swords & Wizardry подтверждён. Свидетельство о гекс-картах в Tome of Awesome относится к более раннему изданию. Нужен региональный лист или процедура именно в финансируемом продукте 2019 года.",
        ["https://www.kickstarter.com/projects/305572273/far-away-land-old-school-role-playing-game",
         "https://www.tenkarstavern.com/2019/07/new-release-far-away-land-osr-rpg-core.html",
         "https://dirkstanley.itch.io/faltoa"]),
    1343621031:("Выпущенное Pirates of Pugmire содержит карту Acid Sea. Автор описывает сроки плавания в днях между именованными точками. Применение региональных гексов к этому дополнению не подтверждено.",
        ["https://www.kickstarter.com/projects/200664283/pirates-of-pugmire-a-realms-of-pugmire-tabletop-rpg",
         "https://theonyxpath.com/claws-effect-the-lands-beyond-realms-of-pugmire/",
         "https://theonyxpath.com/now-available-pirates-of-pugmire-plus-buried-bones-in-print/"]),
    1404189412:("Выпуск Ryuutama и английская процедура путешествий уже учтены в v5. В проверенных правилах есть проверки местности и погоды. Гекс-переход в этой редакции остаётся открытым.",
        ["https://www.kickstarter.com/projects/diamondsutra/ryuutama-natural-fantasy-role-playing-game",
         "https://www.kotohi.com/ryuutama/rt_data/ryuutama_journey_rules.pdf"]),
    1663696816:("Для The Lost Triptych издатель подтверждает выпущенную кампанию B/X и D&D 5e, а в BackerKit есть отдельный Map Book. Формат региональных карт и привязка маршрутов к гексам пока неизвестны.",
        ["https://www.kickstarter.com/projects/pacesettergames/the-lost-triptych-a-5e-and-b-x-rpg-campaign",
         "https://pacesettergames.com/products/the-lost-triptych-b-x",
         "https://the-lost-triptych.backerkit.com/hosted_preorders"]),
    690894695:("Dangerous Destinations от Nord Games генерирует места приключений. Требуется явное подтверждение того, что финансируемая редакция даёт процедуру создания или наполнения именно региональных гексов.",
        ["https://www.kickstarter.com/projects/nordgames/dangerous-destinations",
         "https://nordgamesllc.com/collections/dangerous-destinations"]),
    420721531:("Архив MAIN GAUCHE содержит лот с трекером событий путешествия. Найденный издательский анонс переработанных Wilderness Travel относится к отдельному Zweihander Starter Kit. Для текущей кампании механика региональных гексов остаётся открытой.",
        ["https://zweihander-rpg-starter-kit.backerkit.com/hosted_preorders/project_updates"]),
    1484734172:("Farsight — самостоятельная научно-фантастическая НРИ с 1 421 валовым спонсорством. Кампания обещает исследование, а работа с региональной гекс-картой по правилам оплаченной редакции пока не подтверждена.",
        ["https://www.kickstarter.com/projects/lightfishgames/farsight-5e-evolved-explorative-sci-fi-rpg"]),
    310731843:("В архивной кампании 7th Sea: Second Edition названы карты мира и регионов. Назначение карты как иллюстрации сеттинга установлено, игровая процедура, привязанная к региональным гексам, пока неизвестна.",
        ["https://www.kickstarter.com/projects/johnwickpresents/7th-sea-second-edition"]),
    1686122228:("Оригинальный сбор Ponyfinder для Pathfinder получил 545 спонсорств. Архивный лот предлагает поместить запись на карту Everglow. Издатель подтверждает выпущенный сеттинг. Геометрия именно исходной карты и гекс-процедура пока неизвестны.",
        ["https://www.kickstarter.com/projects/silvergamesllc/ponies-for-pathfinder-setting-handbook",
         "https://silvergamesllc.itch.io/ponyfinder-campaign-setting"]),
    791208866:("Архив отменённой кампании на печатные страницы дневника отдельно упоминает региональные карты. Издатель продаёт также гекс-листы Campaign Atlas. Совпадение этих листов с региональными страницами данного сбора остаётся открытым.",
        ["https://www.kickstarter.com/projects/therooktheraven/discbound-on-demand",
         "https://shop.therookandtheraven.com/product/campaign-atlas-add-on"]),
    2124512693:("Подтверждён модуль о локальной гробнице для D&D 5e и Swords & Wizardry. В материалах сбора упомянута карта мира в дополнительной цели. Нужна проверка геометрии и игровых правил этого бонуса.",
        ["https://www.kickstarter.com/projects/science-wizard/crypt-of-the-science-wizard-5e-sandw-rpg"]),
    22332279:("Подтверждён сеттинг D&D 5e с картой мира Jared Blando на обложке. Гекс-сетка или правила регионального перемещения пока не подтверждены.",
        ["https://www.kickstarter.com/projects/931820058/world-of-revilo-campaign-setting-and-bestiary-for-5e-dnd"]),
    898027743:("У Into the Wyrd and Wild 1 542 спонсорства. Автор подтверждает генерацию лесного подземелья на гексах. Проверка регионального масштаба и роли этой сетки в выпущенных правилах остаётся открытой.",
        ["https://www.kickstarter.com/projects/appalachia-gothic/into-the-wyrd-and-wild",
         "https://thewyrdandwild.wordpress.com/about/",
         "https://gmshoe.wordpress.com/2019/02/21/qa-charles-ferguson-avery-into-the-wyrd-and-wild/"]),
    1791860804:("By Aecer's Light! для Burning Wheel и Dungeon World получило 171 спонсорство. Подтверждена отправка региональных карт, автор описывает нанесение открытий и опасностей. Гекс-сетку или привязанную к гексам процедуру нужно сверить по карте и правилам.",
        ["https://www.kickstarter.com/projects/madjay/by-aecers-light",
         "https://by-aecers-light.backerkit.com/hosted_preorders/project_updates"]),
    1855771011:("Scavenger — выпущенный сеттинг D&D 5e с 1 062 спонсорствами. Издатель подтверждает отдельную карту мира в лоте. Гекс-сетка этой карты и региональная процедура пока не подтверждены.",
        ["https://www.kickstarter.com/projects/scavenger/scavenger-0","https://shardstone.net/scavenger/"]),
    759519218:("Подтверждена настольная игра с заявленным исследованием дикой местности. Геометрия игровой карты и применение к региональным гексам требуют проверки.",
        ["https://www.kickstarter.com/projects/623770451/elysium-adventures"]),
    386059098:("Набор предлагает 40 карточек наполнения путешествий между населёнными пунктами. Требуется прямое подтверждение использования именно для региональных гексов.",
        ["https://www.kickstarter.com/projects/shanenopolis/pixel-loot-overland-travel"]),
    1908212726:("Выпуск самостоятельной НРИ Fate Core подтверждён автором. Плакат с картой мира фигурирует в лотах, а официальный Gazetteer представляет сеттинг. Для вердикта нужны геометрия полной карты и правила перехода между районами.",
        ["https://crowmagics.com/ehdrigohr","https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/103213-sample.pdf"]),
    278798336:("Дополнение d20 получило 36 спонсорств. Автор описывает карту архипелагов, а FAQ обещает файлы карт для VTT. Геометрия листов и порядок регионального путешествия требуют проверки по изданию.",
        ["https://www.kickstarter.com/projects/40878955/the-isles-of-the-sun-campaign-setting-d20","https://www.kickstarter.com/projects/40878955/the-isles-of-the-sun-campaign-setting-d20/faqs"]),
    752501821:("Первый сбор BlackStar Studios на Pathfinder получил 120 спонсорств. Географическая карта Sæmyyr в лоте подтверждена картографом, опубликованный оригинал использует линии широты и долготы. Сведения о региональной гекс-процедуре остаются открытыми.",
        ["https://www.kickstarter.com/projects/shadowlands/shadowlands-adventure-game-campaign-setting",
         "https://www.fantasticmaps.com/2012/02/shadowlands-revealed-at-last/",
         "https://www.fantasticmaps.com/wp-content/uploads/2012/04/saemyyrfinalwebpreview.jpg"]),
    1799788210:("Kickstarter показывает 143 спонсорства самостоятельной Early Dark. Оригинальный сбор описывает складную карту мира в книге, издатель подтверждает выпуск. Геометрию карты и процедуру перемещения нужно сверить по книге.",
        ["https://www.kickstarter.com/projects/anthroposgames/early-dark-tabletop-role-playing-game",
         "https://www.anthroposgames.com/games"]),
    794065026:("Пособие по отрисовке карт для НРИ содержит урок 22 о региональной карте. Создание или редактирование именно гекс-карты в открытой программе уроков пока не подтверждено.",
        ["https://www.kickstarter.com/projects/615795674/25-quick-and-dirty-map-tutorials-guide-book"]),
    1299851304:("Сбор на Pathfinder-сеттинг получил 206 спонсорств. Michael Tumey подтверждает карты архипелага и восточной части Yonshu. Процедура игры на региональной гекс-сетке оплачивавшегося издания остаётся открытой.",
        ["https://www.kickstarter.com/projects/937759598/kaidan-campaign-setting-pfrpg",
         "https://michaeltumey.artstation.com/projects/1nLe2G","https://michaeltumey.artstation.com/projects/Bma8n8"]),
    1975559531:("Автор подтверждает самостоятельную настольную НРИ с опубликованным сеттингом. Спонсорам предлагалось разместить свой объект на карте мира. Требуется отдельное подтверждение гекс-сетки или процедуры.",
        ["https://www.kickstarter.com/projects/33001475/realm-of-strife-a-tabletop-rpg-of-limitless-strate",
         "https://www.patreon.com/cw/RealmofStrife"]),
    1863086024:("Автор предлагает интерактивную анимацию для iPad и отдельный видеоматериал. Проверка полного набора интерактивных функций остаётся открытой.",
        ["https://www.kickstarter.com/projects/740131501/angal-tentara-and-the-root-of-all-evil"]),
    1410397339:("Автор предлагает интерактивный цифровой рассказ о квартале Bronzeville. Ранее найденный лот с художественным принтом не определяет формат основного результата.",
        ["https://www.kickstarter.com/projects/95105404/bronzeville-etudes-and-riffs"]),
    648314571:("Исходный Kickstarter выпускал расширенную трилогию для Pathfinder. Карта Tim Hibbetts опубликована как работа сообщества в более позднем материале AAW, а геометрия карты и правила оригинального профинансированного тома требуют проверки.",
        ["https://www.kickstarter.com/projects/adventureaweek/rise-of-the-drow-pathfinder-adventure-trilogy-0",
         "https://store.paizo.com/rise-of-the-drow-pdf/","https://adventureaweek.com/rotd-community-showcase-1/"]),
    2103689243:("Сбор на возобновление издания подводного сеттинга Pathfinder получил 75 спонсорств. Подтверждена книга сеттинга, для проверки геометрии и региональной процедуры нужен первичный фрагмент правил или карты.",
        ["https://www.kickstarter.com/projects/alluria/cerulean-seas"]),
    690270773:("В Beyond the Skies 327 спонсорств. Карта Meryath предлагалась отдельно из остатков тиража CAL1. Для основных материалов этого сбора собственную пригодную региональную гекс-процедуру пока не установили. Спонсорства двух сборов за одну карту не суммируются.",
        ["https://www.kickstarter.com/projects/ambreville/calidar-beyond-the-skies",
         "https://bruce-heard.blogspot.com/2015/","https://bruce-heard.blogspot.com/2015/01/CC1.html"]),
    1676453697:("У Thistle Hold – Wrath of the Warden 518 спонсорств. В оригинальном сборе названа бонусная карта мира. Free League связывает модель гекс-исследования с отдельным дополнением Mother of Darkness. Для точного вердикта по бонусу 2016 года нужна его собственная карта и процедура.",
        ["https://www.kickstarter.com/projects/449518387/symbaroum-thistle-hold-wrath-of-the-warden",
         "https://freeleaguepublishing.com/shop/symbaroum/ambria-and-davokar-map/",
         "https://freeleaguepublishing.com/shop/symbaroum/davokar-symbar-hexagon-map/"]),
    1236271716:("НРИ о динозаврах использует жетоны действий и повествовательные сцены. Упоминание Fungithrill отсылает к другой работе участника. Для проверки самого зина нужен региональный игровой материал.",
        ["https://www.kickstarter.com/projects/312178122/dino-wranglers-zine-quest"]),
}
for native,(reason,refs) in regional_holds.items():
    if native in known:
        row=known[native]
        holds[str(native)]=reason
        proof.append({**row,"remaining_question":reason,"primary_sources":refs})
if 980834458 in known:
    row=known[980834458]
    scope["980834458"]={"title":row["title"],"source":row["source"],
        "rule":"local_dungeon_floor_with_hex_maps",
        "scope_explanation":"Оригинальный сбор The Folio #23 описывает карты четвёртого этажа Kasbah Dungeon. Гекс-сетка относится к плану одного этажа подземелья.",
        "campaign":"https://www.kickstarter.com/projects/563681582/folio-23-the-machines-madness"}
    proof.append({**row,**scope["980834458"]})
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
  409000857:("printed_bookmarks_and_art_for_fiction_project",
             "В лотах есть печатные закладки, PDF закладок и иллюстрации. Автор связывает их с будущим художественным проектом о роботах."),
  704913184:("lucid_dreaming_headband_hardware",
             "Автор предлагает налобное устройство со световыми и звуковыми сигналами во время сна. Инструкция и приложение служат настройке этого устройства."),
  296511443:("wireless_camera_flash_hardware",
             "В лотах отдельно названо устройство iblazr 2. Автор описывает беспроводную фотовспышку и синхронизацию с приложением камеры."),
  1516433852:("computer_role_playing_game_and_digital_world_map",
              "Архив содержит издание игры Owlcat для компьютера, внутриигровые награды и цифровую иллюстрацию карты мира. Тематическая привязка к Pathfinder не меняет формат данного сбора."),
  718072124:("educational_world_wall_map_for_real_geography",
              "В архиве автор предлагает настенные карты континентов с подписями и фактами о реальной географии. Лоты относятся к физическому формату и размерам."),
  1834526569:("computer_tactical_roleplaying_and_in_game_world_map",
              "Архив автора описывает компьютерную тактическую игру. Трёхмерная карта служит внутриигровым интерфейсом для выбора сражений."),
  917810227:("digital_brawler_with_digital_overworld",
              "Архив автора описывает компьютерную игру с боем и перемещением по цифровой карте. Лоты предлагают доступ к версиям игры."),
  2023223339:("children_coding_robot_curriculum",
              "Архив автора описывает программируемого детского робота, физические блоки команд, книжку с заданиями и вспомогательное поле. World Map входит в комплект занятий по программированию."),
  496510888:("online_atlas_of_endangered_writing_systems",
              "Архив автора описывает сайт об исчезающих алфавитах. Карта Земли связывает места с примерами письменности и служит навигацией по образовательному каталогу."),
  935825956:("wooden_geographical_wall_map",
             "Архив автора описывает настенную карту Земли для интерьера, три породы дерева и варианты размера. Лоты предлагают изготовленный деревянный комплект."),
  351229639:("downloadable_city_management_strategy_game","Лоты обещают цифровую стратегию через Steam или без DRM. Карта отображает города внутри игры."),
  429152164:("personal_calendar_and_real_world_travel_log","Предмет сбора — печатный и цифровой планировщик. Карта помогает отмечать поездки по реальным странам."),
  1203811487:("competitive_digital_trading_card_game_with_physical_cards","Сбор финансирует карточную игру с физическими NFC-картами для PC, Mac и Switch. Карта мира Heptia выступает отдельным печатным лотом, а основное действие проходит в сетевых поединках."),
  184073349:("downloadable_first_person_building_game_with_world_poster",
             "Сбор финансирует компьютерную игру-песочницу. В лотах названы цифровые копии и бета-доступ, а постер изображает её игровой мир."),
  759519218:("in_person_outdoor_fantasy_retreat_registration",
             "Сбор финансирует очные походные мероприятия. Награды дают регистрацию на выезд, на котором участники исследуют реальную местность."),
  99555775:("decorative_antique_style_terrestrial_map",
             "Предмет сбора — настенная карта реальной Земли, оформленная в антикварном стиле. Лоты включают отпечатки на холсте и бумаге."),
  1469804218:("charger_cable_accessory_with_physical_reward","Автор финансирует устройство JAKKET для фиксации кабеля к зарядному адаптеру. Лоты предусматривают отправку физического изделия."),
  342490105:("android_branching_gamebook_with_digital_cards","Создатели описывают игру-книгу для Android с цифровыми карточными столкновениями. Карта мира также предлагается как загружаемая иллюстрация."),
  839368038:("unreal_engine_first_person_game_with_beta_builds","Оригинальная страница описывает компьютерную игру на Unreal Engine и выдачу альфа- и бета-сборок. Карта мира используется внутри игры."),
  1438536987:("printed_children_books_about_real_world_cultures","Выпускается серия детских книг с заданиями и инструментами знакомства с реальными культурами. Карта служит образовательным дополнением."),
  968652183:("ceramic_novelty_gravy_boat","Автор финансирует тираж керамического соусника в форме кошки в Mudshark Studios."),
  1181486974:("downloadable_tex_murphy_pc_or_mac_adventure","Лот предоставляет загрузку компьютерного приключения Project Fedora для PC или Mac."),
  714639709:("fitted_physical_iphone_keyboard_case","Сбор посвящён производству физической клавиатуры Spike в защитном чехле для iPhone."),
  2058837862:("real_food_trailer_equipment_and_cupcake_rewards","Авторы собирают на оборудование кондитерского фургона Roxy. Награды включают выпечку."),
  94919262:("foam_smartphone_support_hardware","Сбор финансирует производство мягкой подставки Podprop для смартфона."),
  1958480370:("printed_correspondence_of_judith_sargent_murray","Автор издаёт том исторической переписки Judith Sargent Murray. Лоты включают экземпляр книги."),
  1638288591:("domestic_multi_room_audio_cable_distribution","Кампания финансирует набор кабелей Stereophone для распределения звука по комнатам. Лоты перечисляют поставляемые кабели."),
  725856887:("performing_arts_institute_with_promotional_virtual_tour","Сбор посвящён институту и программам длительного перформанса. Цифровая награда Pippin Barr представляет виртуальную экскурсию по зданию."),
  763688026:("operating_food_shop_relocation_and_equipment","Авторы собирают на переезд действующей закусочной и покупку оборудования. Награды включают сэндвичи."),
  1964442497:("internet_broadcast_music_and_entertainment_channel","Финансируется интернет-канал DEEN.TV, который автор описывает как круглосуточную трансляцию музыки и развлекательных программ."),
  1516579517:("printed_teaching_flashcards_for_palmistry","Финансируется тираж учебных карточек для изучения хиромантии. В наградах заявлены колоды и справочные листы."),
  1314588834:("desktop_software_bonding_internet_connections","Лот предлагает лицензию Connectify Switchboard с месячным объёмом трафика. Программу используют для объединения сетевых соединений."),
  1558413085:("digital_penguin_mini_games_for_android_and_ios","Автор описывает опубликованную бета-версию мини-игр в Google Play и цель переноса приложения на iOS."),
  1888520876:("printed_buttons_for_event_education","Сбор финансирует печать значков для просветительской акции на Burning Man. В лотах названы выдаваемые значки."),
  1214728481:("printed_humorous_consumer_letters","Автор издаёт собрание шуточных писем потребителя компаниям с ответами. Kickstarter связывает награды с выпуском этой книги."),
  1337118757:("art_posters_of_real_world_markets","Сбор финансирует серию иллюстраций реальных рынков. В лотах предлагаются офсетные постеры и раскраски."),
  798076819:("creator_project_for_a_metalworking_furnace",
             "Сбор финансирует разработку физической печи для литейной мастерской. Автор отводит прямое сравнение с чехлами для телефонов, а лоты предлагают материалы о первой плавке."),
  24991018:("burning_man_sculptural_effigy",
            "Автор строит скульптурную инсталляцию в форме фургона для выставки Circle of Regional Effigies. Лоты включают сувениры этой инсталляции."),
  1141113213:("hosted_digital_strategy_diplomacy_game",
             "Запуск финансирует разработку сетевой версии игры. Автор предлагает премиум-аккаунты и указывает расходы на серверы. Карта отображает территории в самой игре."),
  1109774521:("digital_card_strategy_with_steam_keys",
             "Windows-игра распространяется через Steam. В лотах заявлены цифровые ключи и доступ к бета-версии. Карта мира входит в предполагаемый цифровой режим турнира."),
  519542870:("downloadable_multiplayer_video_game_with_in_game_gps_map",
             "Автор предлагает электронную многопользовательскую игру и её распространение через Steam. Карта используется для навигации и перемещений внутри этой игры."),
  790368798:("fantasy_prose_novel_with_companion_map",
             "Сбор финансирует второй роман An Intimate History of the Greater Kingdom, с электронной книгой и иллюстрацией мира в лотах."),
  2029096988:("mobile_turn_based_artillery_strategy",
             "Предмет сбора — двухмерная компьютерная стратегия с уровнями по штатам. Лоты включают версии для iOS и Android."),
  1354698915:("digital_shared_world_real_time_strategy",
             "Сбор финансирует сетевую компьютерную стратегию в общем трёхмерном мире. Карта отображает территорию внутри игры, а приложение для телефонов служит дополнением к ней."),
  1591850155:("browser_monster_game_with_in_game_currency",
             "Автор предлагает браузерную игру с пошаговыми схватками. Лоты содержат валюту её магазина, а карта используется при выполнении заданий в браузере."),
  1520819132:("real_world_aquatic_equipment_and_incident_map",
             "Предмет сбора — устройство для применения на воде. Карта на странице представляет сведения о реальных инцидентах."),
  201427532:("location_based_online_video_game_with_closed_beta",
            "Лот даёт доступ к закрытому бета-тесту сетевой игры Techpocalypse и предметам внутри неё. Географические данные используются для её цифровых игровых локаций."),
  709664836:("computer_role_playing_adventure_with_digital_rewards",
             "Автор финансирует компьютерную игру с одиночным и совместным режимами, игровым интерфейсом и цифровыми лотами. Карта острова доступна вместе с другими цифровыми материалами."),
  1844809843:("prose_fantasy_anthology_and_reader_map",
             "Сбор финансирует сборник рассказов, начатый как литературный проект NaNoWriMo. Карта мира входит в лоты как иллюстрация к рассказам."),
  1076229520:("published_open_source_hardware_for_environmental_monitoring",
             "Сбор финансирует аппаратные наборы для регистрации показателей окружающей среды. Веб-карта показывает данные реальных датчиков."),
  1047420767:("two_dimensional_computer_action_adventure_demo",
             "Автор указывает загружаемую демонстрацию и лоты цифровой игры. Карта отображает доступные зоны в этой компьютерной игре."),
  733893689:("printed_terrestrial_travel_destination_map",
             "Печатная карта посещения реальных мест на Земле с собственными отметками, булавками и нитью."),
  1719413189:("single_player_computer_rpg_with_drm_free_copy",
             "Страница описывает трёхмерную однопользовательскую игру от третьего лица. Лоты включают экземпляр без DRM, карта мира является частью компьютерной игры."),
  1302619062:("sewn_computer_sleeves_and_geographic_wall_decoration",
             "Кампания финансирует серийный пошив чехлов для ноутбуков и планшетов. Настенная карта представляет собой декоративную текстильную аппликацию."),
  1415676448:("documentary_photographic_prints_about_cheese_geography",
             "Сбор финансирует фотографии сыров и географические постеры, на которых образцы обозначают страны производства. Лоты включают печатные карты для интерьера."),
  122026794:("serialized_fantasy_romance_reading_edition",
             "Автор собирает на редактуру, корректуру и обложку первого выпуска шестичастного романа. Путешествие описано в синопсисе книги."),
  895221173:("voxel_real_time_strategy_for_computers_and_phones",
             "Автор финансирует компьютерную стратегию для PC, Mac, Linux, Android и iOS и предоставляет цифровую демонстрацию. Карта мира относится к этапам игры."),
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
event_path=folder/"mad-lands-event-evidence.json"
if event_path.exists():
    event=json.loads(event_path.read_text())
    for line in (folder/"retrieved-results.ndjson").open():
        if not line.endswith("\n"):
            continue
        row=json.loads(line)
        if (row.get("native_id"),row.get("archive_url"),row.get("source_sha256")) != (
                event["native_id"],event["source_archive"],event["source_sha256"]):
            continue
        included[str(event["native_id"])]={
            "title":row["title"],"source":row["archive_url"],
            "rule":"third_party_played_regional_hexcrawl_event",
            "scope_explanation":event["scope_explanation"],
            "signal_type":"played_regional_hexcrawl_program",
            "offer_type":event["event_type"],"campaign_gross_backings":event["campaign_gross_backings"],
            "scenario_context":["played_regional_exploration"],"eligibility_note":event["accounting"],
            "evidence":"mad-lands-event-evidence.json"}
        proof.append({**included[str(event["native_id"])],"native_id":event["native_id"],
                      "source_sha256":event["source_sha256"],"launch_utc":event["launch_utc"]})
        break
sourced_holds=folder/"primary-scope-holds.json"
if sourced_holds.exists():
    for candidate in json.loads(sourced_holds.read_text())["holds"]:
        key=str(candidate["native_id"])
        if key in included or key in existing or key in scope:
            continue
        holds[key]=candidate["unresolved"]
override_path=folder/"verified-offer-overrides.json"
if override_path.exists():
    overrides=json.loads(override_path.read_text())
    for line in (folder/"retrieved-results.ndjson").open():
        if not line.endswith("\n"):
            continue
        row=json.loads(line)
        key=str(row.get("native_id"))
        if key not in overrides or key in holds or key in included or key in existing:
            continue
        rule, explanation=overrides[key]
        scope[key]={"title":row["title"],"source":row["archive_url"],"rule":rule,
                    "scope_explanation":explanation}
map_evidence_path=folder/"map-offer-evidence.json"
if map_evidence_path.exists():
    evidence=json.loads(map_evidence_path.read_text())
    seen_rows=set()
    for line in (folder/"retrieved-results.ndjson").open():
        if line.endswith("\n"):
            r=json.loads(line)
            if str(r.get("native_id")) in evidence:
                seen_rows.add((str(r["native_id"]),r["archive_url"],r["source_sha256"]))
    for key, entry in evidence.items():
        assert (key,entry["archive_url"],entry["source_sha256"]) in seen_rows
        proof.append(entry)
        if entry["status"]=="previously_documented_regional_map_pack":
            existing[key]=entry
        elif entry["status"]=="verified_exact_native_launch_for_prior_regional_hex_rules_candidate":
            included[key]={**entry,"source":entry["archive_url"],"rule":"verified_released_regional_hex_travel_and_terrain_specific_encounters"}
            holds.pop(key,None)
        elif key not in included and key not in existing:
            holds[key]=entry["status"]
resolved={int(native) for native in scope.keys()|existing.keys()|included.keys()|holds.keys()}
record={"new_confirmed_count":len(included),"included_relevant_offer_by_id":included,"already_documented_relevant_offers_by_id":existing,
        "non_target_scope_by_id":scope,"scope_holds_by_id":holds,
        "regional_positive_candidates_pending":[r for native,r in known.items() if native not in resolved],
        "primary_regional_evidence":proof}
(folder/"regional-review.json").write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")
