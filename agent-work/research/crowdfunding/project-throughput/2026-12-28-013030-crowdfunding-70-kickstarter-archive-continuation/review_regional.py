"""Preserve original-source explanations and adjudications of topical Kickstarter hits."""
from hashlib import sha256
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
candidates=json.loads((folder/"regional-candidate-triage.json").read_text())
known={r[0]["native_id"]:r[0] for r in candidates}
notes={
    1841317967:("digital_roguelike_creator_platforms_and_bundled_copy",
                "Автор предлагает компьютерную RPG на PC, Android или iOS и ранний доступ. Карта мира входит в компьютерную игру."),
    928728128:("printed_fantasy_story_collection",
               "Предмет сбора — иллюстрированная проза. Автор нарисовал карту, чтобы дети могли следить за событиями сказок. В лотах экземпляры книги."),
    484577748:("physical_wall_art_cubes",
               "Кампания финансирует физические кубики для настенного декора. Макет карты Земли — один из примеров сборки."),
    1144239610:("computer_game_world_map",
                "Автор предлагает цифровую копию приключенческой игры для PC и Mac через Steam. Карта игрового мира предложена в лотах цифрового релиза."),
    256901349:("computer_point_and_click_and_digital_map_asset",
               "Кампания финансирует компьютерный квест point-and-click. В лотах игра для PC/Mac и цифровая иллюстрация карты."),
    1311735236:("printed_allegorical_novel",
                "Сбор на печатное издание аллегорической прозы. Карта мира показывает региональные расходы на доставку."),
    91818928:("physical_print_hanging_accessory",
              "Сбор на крепления для картин и постеров. Старинная географическая карта предложена как вариант декора."),
    456029531:("computer_role_playing_game_world_map",
               "Автор предлагает цифровую копию 2D-компьютерной RPG; карта со спрайтами и передвижением входит в цели расширенного финансирования."),
    1748503183:("digital_rpg_download_and_update_engine",
                "В лотах предлагают цифровую копию игры. В дополнительной цели — движок загрузки новых цифровых материалов. Отдельная дата старта и нативный ID относительно других сборов Final Quest."),
    1338404452:("physical_sand_art_exhibition",
                "Автор создаёт физическое художественное панно из песка в форме карты Земли. В лотах образцы песка и посещение выставки."),
    1661627375:("computer_role_playing_game_world_map",
                "В бою управляют экранными персонажами. Встреча со спрайтом врага на карте запускает бой. Лот предлагает копию игры на выбранной платформе."),
    321606173:("computer_card_strategy_game_digital_delivery",
                "Автор описывает пошаговую дуэль игроков на онлайн-платформе. Лоты включают ключ к закрытой бета-версии и релизную копию."),
    591141833:("charitable_donations_social_platform",
                "Автор собирает средства на социальные профили благотворительных организаций и сервис пожертвований. Отметки на карте показывают расположение организаций."),
    436691174:("computer_role_playing_game_world_map",
               "Предмет сбора — компьютерная RPG. В лотах предлагается цифровая копия игры, в описании показаны экран и коробка игры."),
    257569515:("computer_role_playing_game_world_map",
               "В лотах предлагается скачать игру. Автор отдельно описывает обновления и упоминание спонсоров во встроенном меню."),
    925526118:("computer_role_playing_game_world_map",
               "Самостоятельный сбор на цифровую вторую часть Final Quest. Лоты включают скачивание второй части и, на отдельных уровнях, комплект с оригиналом и ремейком для Android."),
    1694996467:("desktop_game_with_in_game_world_map",
               "Автор описывает одиночную компьютерную игру для PC и Mac; лоты предлагают скачивание или ключ Steam."),
}
holds={
    "325317511":"Кампания обещала 10 самостоятельных приключений 5e и обзорную карту, связывающую локации вокруг Whitesparrow. Открытый образец подтверждает центр приключений и сценарии. Не удалось подтвердить гекс-сетку обзорной карты либо инструкции по региональному гекскроулу.",
    "1020850482":"В описании гекскроул упомянут в истории издательства. Комплект содержит Tegel Manor, Thieves of Fortress Badabaskor, Citadel of Fire и пять журналов. Нужна проверка карт внешней местности Tegel Manor и приложений этих выпусков.",
    "369323539":"Издатель подтверждает выпуск книги Darkplane 2015 и карты Vinramar и космоса. Hundred Dungeons с правилами гекскроула — отдельная публикация того же автора, первое объявление в 2023. Нужна проверка геометрии и опорных процедур именно в профинансированной книге.",
    "1362527572":"Кампания финансировала базовую НРИ и предлагала Atlantean Map Pack. Официальная карта мира показывает рельеф, регионы и маршруты без гексагональной сетки. Для решения по региональному гекскроулу требуется проверка остальных карт и процедуры перехода в правилах соответствующей редакции.",
}
scope={}
for native,(rule,proof) in notes.items():
    if native in known:
        row=known[native]
        scope[str(native)]={"rule":rule,"scope_explanation":proof,
                            "source":row["source"],"title":row["title"]}
proof=[]
if 1362527572 in known:
    image=folder/"atlantis-official-map.jpg"
    row=known[1362527572]
    proof.append({**row,"campaign_confirmed_offer":"Core tabletop game and an Atlantean Map Pack",
                 "official_game":"https://kheperapublishing.com/khepera-publishing-home/atlantis-the-second-age/",
                 "official_publisher_map":"https://kheperapublishing.com/wp-content/uploads/2018/08/atlantismap.jpg",
                 "official_map_sha256":sha256(image.read_bytes()).hexdigest() if image.exists() else None,
                 "geometry_observed":"Named regions, geographic relief and marked routes on the official world map. No hex grid on the inspected file.",
                 "still_open":"Geometry of the other campaign map-pack maps and a documented regional procedure in the funded edition."})
included={}
if 1624038194 in known:
    row=known[1624038194]
    included["1624038194"]={
        "title":row["title"],"source":row["source"],"rule":"creator_offers_pathfinder_regional_map_generation_and_hex_grid",
        "scope_explanation":"Оригинал описывает генерацию и редактирование карты мира, включаемую масштабируемую гексагональную сетку и инструменты наполнения населённых пунктов для Pathfinder. Кампания вне готовой НРИ и готового гекскроула.",
        "gross_kickstarter_backings":83,
        "count_source":"https://www.kickstarter.com/projects/1358791490/worldbox-a-pathfinder-compatible-toolkit",
        "publisher_refund_update":"https://www.kickstarter.com/projects/1358791490/worldbox-a-pathfinder-compatible-toolkit/posts/1823352",
        "delivery_status":"unverified_public_update_titled_refunds_without_visible_body",
        "ranking_treatment":"creation_and_filling_offer_only; 83 counted by Kickstarter at campaign close; no verified fulfilment or reason to add to v7",
    }
    proof.append({**row,**included["1624038194"]})
if 369323539 in known:
    row=known[369323539]
    proof.append({**row,"campaign_confirmed_offer":"5e setting book and world and cosmos maps",
        "publisher":"https://www.darkplane.com/",
        "later_separate_publication":"https://www.darkplane.com/news/2023/12/13/introducing-hundred-dungeons",
        "later_travel_procedure":"https://www.darkplane.com/news/2023/12/19/hundred-dungeons-the-wild",
        "still_open":"Hex geometry or hexcrawl procedure in the funded 2015 edition."})
if 325317511 in known:
    row=known[325317511]
    proof.append({**row,"campaign_confirmed_offer":"Ten short 5e adventures, village map of Whitesparrow and an overland map linking locations.",
        "official_store":"https://shop.slyflourish.com/products/fantastic-adventures",
        "official_sample":"https://s3.amazonaws.com/slyflourish_content/fantastic_adventures_sample.pdf",
        "source_locator":"The village of Whitesparrow; Adventure Summaries; Night of the Stirges.",
        "still_open":"Geometry of the full-edition overland map or a procedural regional hex system."})
existing={}
if 47082948 in known:
    row=known[47082948]
    existing["47082948"]={
        "title":row["title"],"source":row["source"],"rule":"already_documented_regional_hexcrawl_reprint",
        "scope_explanation":"В предложении — готовый региональный гекскроул для MÖRK BORG в PDF и печатном переиздании. Исторический расчёт уже учитывает этот же нативный ID.",
        "native_id":47082948,"gross_backings_previously_documented":385,
        "known_creator_alias":"https://www.kickstarter.com/projects/eichhorn/purgatory-reprint",
        "previous_rating_evidence":"../../final-2026-12-26-v6-gross/inputs.json",
    }
    proof.append({**row,**existing["47082948"]})
if 1020850482 in known:
    row=known[1020850482]
    proof.append({**row,"creator_deliverables":["Tegel Manor","Thieves of Fortress Badabaskor","Citadel of Fire","five Judges Guild Journal issues","Dark Tower separate pledge edition"],
        "still_open":"Regional map scale, hex geometry and a matching procedure in the exact rewarded work. The campaign cites Wilderlands as publisher history."})
record={"new_confirmed_count":len(included),"included_relevant_offer_by_id":included,"already_documented_relevant_offers_by_id":existing,"non_target_scope_by_id":scope,"scope_holds_by_id":holds,
        "regional_positive_candidates_pending":[r[0] for r in candidates if r[0]["native_id"] not in notes and str(r[0]["native_id"]) not in included and str(r[0]["native_id"]) not in existing],
        "primary_regional_evidence":proof}
(folder/"regional-review.json").write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")
