#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
cfg="$root/stage-config.json"
stage=$(jq -er .directory "$cfg")
previous=$(jq -er .previous "$cfg")
base=$(jq -er .base "$cfg")
started=$(jq -er .started "$cfg")
now=$(date -u +%FT%TZ)
python "$root/describe_archive_layout.py" "$root"
python "$root/screen_archived_reward_products.py" "$root"
python "$root/find_regional_candidates.py" "$root"
python "$root/review_regional.py" "$root"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-060936-crowdfunding-70-kickstarter-original-native-index/summary.json"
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
