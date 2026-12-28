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
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-075854-crowdfunding-70-kickstarter-original-story-recovery/summary.json"
bash "$root/finalize-stage.sh" "$root" "$previous" "$launch_previous" "$stage" "$base" "$started" "$now"
python - "$root" <<'PY_REPORT'
import json
from pathlib import Path
import sys
root=Path(sys.argv[1])
path=root/"report.md"
facts=json.loads((root/"archive-scope-audit.json").read_text())
audit=json.loads((root/"explicit-stocked-format-audit.json").read_text())
lines=[
    f"В архивном остатке проверено {facts['queue_size']} адресов. Нативный ID и дата запуска подтверждены у {facts['native_projects_after_fetch']} кампаний. [Сверка архива](archive-cursor.json).",
    f"Исходные заголовки и краткие описания проверены у {audit['distinct_in_scope_considered']:,} ещё открытых запусков в локальной выгрузке. Решение сохранялось при совпадении заявленного формата, детали назначения и нативной записи. [Аудит и примеры](explicit-stocked-format-audit.json).".replace(",", " ",1),
    "Сопоставлены **Death in Space** и переиздание **Teenage Mutant Ninja Turtles & Other Strangeness**. Первичные материалы подтверждают состав изданий. Подтверждение региональной гекс-процедуры для этих кампаний остаётся открытым. [Карточки проверки](map-offer-evidence.json)."
]
report=path.read_text()
marker="Пересчёт четырёх рейтингов"
path.write_text(report.replace(marker,"\n\n".join(lines)+"\n\n"+marker,1))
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
