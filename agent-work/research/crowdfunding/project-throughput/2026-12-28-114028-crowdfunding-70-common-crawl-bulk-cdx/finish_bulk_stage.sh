#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-111130-crowdfunding-70-archive-variants-and-operations/summary.json"

python "$root/package_public_archive.py" "$root" "batch70/repo/$previous" 0 2450 > "$root/packaging-audit.json"
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/kickstarter-bulk-decisions.ndjson" "$root/manual-original-exclusions.ndjson" > "$root/replay-audit.json"

now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 525775
python - "$root" <<'REPORT'
import json
from pathlib import Path
import sys
p=Path(sys.argv[1])
c=json.loads((p/"public-warc-cursor.json").read_text())
a=json.loads((p/"bulk-screen-audit.json").read_text())
def n(number):
    return f"{number:,}".replace(","," ")
(p/"story-report.txt").write_text(
 f"Прямой индекс Common Crawl дал {n(c['combined_original_index']['unique_archive_routes'])} разных адресов Kickstarter. "
 f"Из {n(c['source_queue_positions_attempted']['fetched_archived_records'])} прочитанных архивных записей "
 f"{n(a['transport'].get('native_verified',0))} прошли проверку нативной кампании на новых архивных координатах. "
 f"Решения подтверждены по полным текстам и наградам. [Индекс](public-index-comparison.json) · [Решения](bulk-screen-audit.json).\n\n"
 "**Pirates & Dragons RPG** (114 спонсорств). В оригинальных наградах найден отдельный постер карты Dragon Isles. "
 "Геометрия карты и процедура плавания ещё требуют проверки. **Venture: Starship Deckplans** предлагает планы двух кораблей в масштабе миниатюр. "
 "[Первичные свидетельства](regional-review.json).\n\n"
 f"После сверки сохранено {n(c['remaining_unopened_distinct_routes'])} ещё не запрошенных архивных адресов. "
 f"Для {n(c['remaining_with_exact_joined_native_hint'])} из них уже есть точная сверка с нативным ID. "
 f"Ближайшая очередь содержит {n(c['next_queue_count'])} адресов. [Курсор](public-warc-cursor.json).\n")
REPORT
python "$root/render_report.py" "$root" "batch70/repo/$launch_previous"
mkdir -p "batch70/repo/$dir"
cp "$root/summary.json" "$root/"*.ndjson.gz "batch70/repo/$dir/"
python "$root/verify_iteration.py" batch70/repo "$launch_previous" "$dir/summary.json" > "$root/verified-launch.json"
python - "$root" "$now" <<'PY2'
import json
from pathlib import Path
import sys
p,stamp=Path(sys.argv[1]),sys.argv[2]
read=lambda name:json.loads((p/name).read_text())
cfg=read("stage-config.json")
verified=read("verified-launch.json")
d=cfg["directory"]
end={
 "status":"stage_completed_coverage_below_target","run_id":cfg["id"],"started_at":cfg["started"],"recorded_at":stamp,
 "stage":"Public Common Crawl bulk project captures","last_successful_step":"Committed original WARC decisions after native route replay.",
 "failed_operation":"Alternate public CDXJ collections (public-index-comparison.json)",
 "observed_error":"URLError: <urlopen error timed out>",
 "stop_reason":"Primary archive interval complete, other eligible corpus positions remain.",
 "cause_status":"unknown","saved_results":[d+"/summary.json",d+"/report.md",d+"/public-warc-cursor.json"],
 "resume":read("material-checks.json")["next"],"needs_owner_action":False,"coverage_check":verified
}
(p/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
cfg["label"]="crowdfunding public Common Crawl original creator pages"
cfg["files"]=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","bulk-screen-audit.json","packaging-audit.json",
 "native-queue-audit.json","exact-archive-overlap.json","primary-stock-route-audit.json",
 "public-index-comparison.json","public-warc-cursor.json","regional-review.json","manual-bulk-holds.json"
]+sorted(path.name for path in p.glob("*.py"))+["finish_bulk_stage.sh"]
if (p/"population-update.json").exists():
    cfg["files"].append("population-update.json")
assert all((p/x).stat().st_size for x in cfg["files"])
(p/"finish-config.json").write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+"\n")
PY2
cat "$root/verified-launch.json"
