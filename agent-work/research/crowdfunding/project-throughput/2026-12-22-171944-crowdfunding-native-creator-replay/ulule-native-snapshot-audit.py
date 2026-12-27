import json
from pathlib import Path
from collections import Counter, defaultdict
from datetime import datetime, timezone

root=Path('/workspace/shared')
def pages(pattern):
    for file in root.glob(pattern):
        data=json.loads(file.read_text())
        yield from data if isinstance(data,list) else [data]

lo=datetime(2010,1,1,tzinfo=timezone.utc)
hi=datetime(2026,12,4,tzinfo=timezone.utc)
def date(row):
    try:
        return datetime.fromisoformat(row['date_start'].replace('Z','+00:00')).astimezone(timezone.utc)
    except (ValueError,TypeError,AttributeError,KeyError):
        return None

def eligible(row):
    d=date(row)
    return row.get('id') is not None and d is not None and lo<=d<hi and row.get('finished') is True
global_archive={}
for p in pages('ulule-public-catalogue-2026-12-22-offset*.json'):
    for row in p['projects']:
        if eligible(row):
            global_archive[row['id']]=row
by_tag=defaultdict(list)
for p in pages('ulule-2026-12-22-tag-*-offset-*.json'):
    by_tag[p['requested_tag_id']].append(p)
catalogue={}
parts={}
seen_signatures=defaultdict(set)
for tag, tag_pages in sorted(by_tag.items()):
    tag_pages.sort(key=lambda p:p['meta']['offset'])
    rows=[row for p in tag_pages for row in p['projects']]
    distinct={row['id']:row for row in rows if eligible(row)}
    for row in distinct.values():
        seen_signatures[row['id']].add((row['date_start'],row['slug']))
    catalogue.update(distinct)
    parts[tag]={'category':Counter(r.get('tag') for r in rows).most_common(1)[0][0], 'observed_source_rows':len(rows),'eligible_native_ids':len(distinct),'offsets':[p['meta']['offset'] for p in tag_pages],'next':tag_pages[-1]['meta']['next'],'reported_filtered_count':tag_pages[-1]['meta'].get('total_count'),'new_to_global_eligible_ids':len(set(distinct)-set(global_archive)), 'earliest_eligible_start':min(str(date(r)) for r in distinct.values()),'saved_pages':len(tag_pages)}
uncertain={key for key,v in seen_signatures.items() if len(v)>1 or (key in global_archive and (global_archive[key]['date_start'],global_archive[key]['slug']) not in v)}
novel=(set(catalogue)-set(global_archive))-uncertain
both={**global_archive,**catalogue}
by_year=Counter(date(row).year for key,row in both.items() if key not in uncertain)
new_by_year=Counter(date(catalogue[key]).year for key in novel)
output={'global_eligible_unique':len(global_archive),'categorized_eligible_unique':len(catalogue),'union_eligible_native_ids':len(both)-len(uncertain),'provisional_conflicting_native_keys':sorted(uncertain),'category_native_ids_new_to_global':len(novel),'eligible_new_from_categories_by_utc_launch_year':dict(sorted(new_by_year.items())), 'eligible_archive_union_by_utc_launch_year':dict(sorted(by_year.items())),'partitions':parts,'recent_native_added_outside_prior_global':[{'native_id':key,'launch_utc':catalogue[key]['date_start'],'url':catalogue[key]['absolute_url'],'slug':catalogue[key]['slug']} for key in sorted(novel) if date(catalogue[key]).year>=2025]}
print(json.dumps(output,ensure_ascii=False))
