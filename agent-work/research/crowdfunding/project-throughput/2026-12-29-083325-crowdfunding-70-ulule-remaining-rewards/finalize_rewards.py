"""Preserve verified reward-based decisions, transport receipts and the open cursor."""
import base64
from collections import Counter,defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
from screen import norm,route

root=Path(__file__).parent
def read(path):
    return json.loads(path.read_text())
def lines(path):
    return [json.loads(row) for row in path.read_bytes().split(b'\n')[:-1] if row]
def write(name,data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
def compressed(name,body):
    (root/name).write_bytes(base64.b64encode(gzip.compress(body,mtime=0))+b'\n')

inventory={r['native_id']:r for r in read(root/'inventory.json')}
inherited={int(i):reason for i,reason in read(root/'inherited-holds.json').items()}
credit_union=set(read(root.parent/'batch73/population-credit-raw.json'))|set(read(root/'prior-cohort-credits.json'))
assert len(credit_union)==53582 and not credit_union&inventory.keys()
all_originals={r['native_id']:r for r in lines(root/'reward-captures.ndjson')}
initial_credits={r['native_id']:r for r in lines(root/'decisions.ndjson')}
result=initial_credits.copy()
open_reasons=inherited.copy()
open_reasons.update(dict(read(root/'fresh-hold-reasons.json')))
assert inventory.keys()==open_reasons.keys()
population=list(map(json.loads,gzip.open(root.parent/'batch73/population-rebuilt.ndjson.gz','rt')))
routes=defaultdict(set)
titles_pitches=defaultdict(set)
for row in population:
    native=row['native_id']
    routes[route(row['canonical_url'])].add(native)
    pitch=norm(row['pitch'])
    if len(pitch)>=28:
        titles_pitches[norm(row['title']),pitch].add(native)
aliases=set().union(*(ids for ids in (*routes.values(),*titles_pitches.values()) if len(ids)>1))
for ident in aliases&result.keys():
    del result[ident]
    open_reasons[ident]='shared_archive_route_or_title_pitch_alias'
for ident,row in result.items():
    expected=all_originals[ident]
    assert ident in inventory and ident not in credit_union
    assert row['source_sha256']==expected['body_sha256']
    assert expected['source_url']==row['source_url']
    assert row['author_statement']['excerpt'] and row['scope_evidence'] and row['original_reward_details']
    assert "2010-01-01"<=row['launch_utc'][:10]<"2026-12-04"
    assert row['verdict'] in {'included','excluded'}
    row['native_api_status']=expected['status']
    row['platform_outcome']='cancelled' if expected['is_cancelled'] else 'funded' if expected['goal_raised'] else 'below_goal'
    for quote in row['original_reward_details']:
        offer=expected['reward_details'][quote['reward_position']-1]
        assert quote['reward_id']==offer['id'] and quote['excerpt'] in offer['paragraphs'][quote['paragraph_1based']-1]
    del open_reasons[ident]
assert set(result).isdisjoint(open_reasons) and inventory.keys()==set(result)|open_reasons.keys()
assert len(set(route(row['canonical_url']) for row in result.values()))==len(result)

for path in (*root.glob('decisions-[0-9]*.ndjson'),*root.glob('reward-receipt-*.ndjson.gz.b64')):
    path.unlink()
def ndjson(rows):
    return ''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows).encode()
def manifest(name,sources):
    refs=[]
    for offset in range(0,len(sources),430 if name=='reward-receipt' else 48):
        shard=sources[offset:offset+(430 if name=='reward-receipt' else 48)]
        raw=ndjson(shard)
        suffix='.ndjson.gz.b64' if name=='reward-receipt' else '.ndjson'
        filename=f'{name}-{offset:04d}'+suffix
        if name=='reward-receipt':
            compressed(filename,raw)
        else:
            (root/filename).write_bytes(raw)
        refs.append({'file':filename,'rows':len(shard),'sha256':sha256(raw).hexdigest()})
    return refs
receipts=[]
for row in all_originals.values():
    receipt={key:row[key] for key in ('native_id','source_url','http_status','body_sha256','failure','retry_after','finished','status','goal_raised','is_cancelled') if key in row}
    receipt['rewards_with_text']=sum(bool(offer.get('paragraphs')) for offer in row.get('reward_details',[]))
    receipts.append(receipt)
record_refs=manifest('decisions',list(result.values()))
capture_refs=manifest('reward-receipt',receipts)
priority=read(root/'reward-priority-ids.json')
unrequested=[i for i in priority if i not in all_originals]
write('credited-ids.json',sorted(result))
write('next-reward-ids.json',unrequested)
compressed('open-status.json.gz.b64',json.dumps(sorted(open_reasons.items()),ensure_ascii=False,separators=(',',':')).encode())
write('capture-exceptions.json',[r for r in receipts if r.get('failure')])
write('verification.json',dict(previous_exact_native_ids=len(credit_union),reviewed=len(result),
    overlap_with_prior_credit=0,duplicate_alias_removed=len(initial_credits)-len(result),
    files=record_refs,source_receipts=capture_refs))
write('merge-audit.json',dict(eligible_frontier=len(inventory),priority_queue=len(priority),
    reviewed=len(result),unresolved=len(open_reasons),originals_attempted=len(receipts),
    original_with_reward_text=sum(r['rewards_with_text']>0 for r in receipts),
    original_reward_descriptions_extracted=sum(r['rewards_with_text'] for r in receipts),
    originals_returned=sum(r.get('http_status')==200 for r in receipts),
    unattempted_priority=len(unrequested),removed_aliases=sorted(initial_credits.keys()-result.keys()),
    by_verdict=dict(Counter(r['verdict'] for r in result.values())),
    by_rule=dict(Counter(r['rule'] for r in result.values())),
    by_status=dict(Counter(r['platform_outcome'] for r in result.values())),
    transport=read(root/'reward-transport.json')))
