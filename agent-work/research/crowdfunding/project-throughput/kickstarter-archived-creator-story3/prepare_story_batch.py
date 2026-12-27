"""Package an archived Kickstarter story batch and keep skipped native IDs explicit."""
import gzip
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

root = Path(__file__).parent
prefix = sys.argv[1]
plan = json.loads((root/f'{prefix}-plan.json').read_text())
raw_path = root/f'{prefix}-results.jsonl'
frozen = root/f'{prefix}-results.freeze'
if frozen.exists():
    raw_path = frozen
accepted = []
for line in raw_path.read_text().splitlines():
    try:
        accepted.append(json.loads(line))
    except json.JSONDecodeError:
        break
assert len(accepted)==len({row['native_id'] for row in accepted})
plan_ids = {row[0] for row in plan['jobs']}
assert len(plan_ids)==plan['selected_jobs']
done_ids = {row['native_id'] for row in accepted}
assert done_ids <= plan_ids
lang = set()
with gzip.open(root/'language-ledger.tsv.gz','rt') as source:
    next(source)
    for line in source:
        _, ident, *_ = line.split('\t')
        lang.add(int(ident))
quality = {'W:L:suit-deck':'U:card_products_require_companion_use_review'}
for row in accepted:
    status = row['status']
    change = quality.get(status)
    if row['native_id'] in lang:
        change = 'U:already_reviewed_in_language_batch'
    if change:
        row.update(automated_rule=status,status=change)
by_year = defaultdict(Counter)
for row in accepted:
    by_year[row['launch_year']][row['status']] += 1
totals = Counter(row['status'] for row in accepted)
result = {
    'attempted':len(accepted),
    'reviewed':sum(v for k,v in totals.items() if k.startswith('W:')),
    'selected':len(plan_ids),
    'unattempted_in_selected':len(plan_ids-done_ids),
    'unattempted_selected_ids':sorted(plan_ids-done_ids),
    'matched_pool':plan['matched_pending_ids_with_direct_or_native_creator_alias'],
    'counts_by_year_and_rule':by_year,
    'statuses':totals,
}
(root/f'{prefix}-final.json').write_text(json.dumps(accepted,ensure_ascii=False))
(root/f'{prefix}-summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
for data,name in [(plan,'plan'),(accepted,'final')]:
    compressed=gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)
    (root/f'{prefix}-{name}.json.gz').write_bytes(compressed)
print(f"{prefix}: scanned {result['attempted']}, reviewed {result['reviewed']}, still unattempted {result['unattempted_in_selected']}")
