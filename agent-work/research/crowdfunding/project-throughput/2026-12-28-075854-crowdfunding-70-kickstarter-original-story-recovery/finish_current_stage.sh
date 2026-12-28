#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
cfg="$root/stage-config.json"
stage=$(jq -er .directory "$cfg")
previous=$(jq -er .previous "$cfg")
base=$(jq -er .base "$cfg")
started=$(jq -er .started "$cfg")
now=$(date -u +%FT%TZ)
python - "$root" <<'PY_GUARD'
import json
from pathlib import Path
import sys
path=Path(sys.argv[1])
queue={(record["original_url"],record["capture"]) for record in map(json.loads,(path/"archive-queue.ndjson").open())}
attempts=[]
for line in (path/"retrieved-results.ndjson").open():
    assert line.endswith("\n"), "Trailing incomplete source read"
    record=json.loads(line)
    attempts.append((record["original_url"],record["capture"]))
assert len(set(attempts))==len(attempts)
assert set(attempts) <= queue
PY_GUARD
python "$root/describe_archive_layout.py" "$root"
python "$root/screen_archived_reward_products.py" "$root"
python "$root/find_regional_candidates.py" "$root"
python "$root/review_regional.py" "$root"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-065259-crowdfunding-70-kickstarter-remaining-original-captures/summary.json"
bash "$root/finalize-stage.sh" "$root" "$previous" "$launch_previous" "$stage" "$base" "$started" "$now"
python - "$root" <<'PY_REPORT'
import json
from pathlib import Path
import sys
root=Path(sys.argv[1])
regional=json.loads((root/"regional-review.json").read_text())
path=root/"report.md"
lines=[]
if "950277791" in regional["already_documented_relevant_offers_by_id"]:
    lines.append("Для **Dwimmermount** архив подтвердил лот Wilderness Philosopher с региональной гекс-картой. Кампания уже есть в исследовании. 1 023 спонсорства относятся к единому запуску для Labyrinth Lord и ACKS. Число получателей карты по лоту неизвестно.")
if "90870929" in regional["scope_holds_by_id"]:
    lines.append("**Story Realms** и **Storm Hollow** — один запуск. В исходных лотах есть обзорная карта и сценарии, применение региональной гекс-сетки остаётся открытым.")
if (root/"map-offer-evidence.json").exists():
    lines.append("Издатель **Savage Sisters** подтверждает издание игры с поочерёдным ведением рассказов. У **Tabletop RPG Battlemaps** подтверждены цифровые и печатные лоты карт. Региональный масштаб и правила переходов в доступных источниках остаются открытыми. [Проверка применимости](map-offer-evidence.json).")
if (root/"map-offer-evidence.json").exists():
    maps=json.loads((root/"map-offer-evidence.json").read_text())
    if "1291268531" in maps:
        lines.append("**Under the Seas of Vodari** для 5e — отдельный сбор с 1 380 валовыми спонсорствами. Сверены редирект исходного адреса, выпущенный постер и комплект карт городов и сцен. На доступном предпросмотре постера видны лучи компаса и декоративные контуры. Пригодность для регионального гекскроула остаётся открытой. [Сбор и карты издателя](map-offer-evidence.json).")
    if "492747462" in maps:
        lines.append("Для **Ruin Masters** привязан точный ID кампании с 979 валовыми спонсорствами к уже описанному региональному режиму. В выпущенных правилах есть перемещение по гексам Калдарокса и разные таблицы встреч для дороги и леса. Связанная карточка Gamefound не добавляет отдельные спонсорства. [Кампания и правила](map-offer-evidence.json).")
    if "834306904" in maps:
        lines.append("У **Solasta** оригинальные лоты отдельно подтверждают настольный Campaign Rulebook и карту мира в составе смешанной кампании. Modiphius подтверждает более позднее переработанное издание. 5 995 спонсорств относятся ко всему сбору. Размер настольной части и геометрия её карты остаются открытыми. [Лоты и издания](map-offer-evidence.json).")
if lines:
    report=path.read_text()
    marker="Пересчёт четырёх рейтингов"
    covered=" ".join(lines)+" [Сверка с источниками](regional-review.json).\n\n"
    path.write_text(report.replace(marker,covered+marker,1))
PY_REPORT
python "$root/verify_source_bundle.py" "$root" > "$root/source-bundle-audit.json"
jq -s '.[0]+.[1]' "$root/finish-config-template.json" "$cfg" > "$root/finish-config.json"
for optional in population-update.json stocked-offer-input.json original-description-reconstruction.json next-source-comparison.json; do
    if [[ -f "$root/$optional" ]]; then
        jq --arg file "$optional" '.files += [$file]' "$root/finish-config.json" > "$root/finish-config.updated.json"
        mv "$root/finish-config.updated.json" "$root/finish-config.json"
    fi
done
cat "$root/verified-launch.json"
