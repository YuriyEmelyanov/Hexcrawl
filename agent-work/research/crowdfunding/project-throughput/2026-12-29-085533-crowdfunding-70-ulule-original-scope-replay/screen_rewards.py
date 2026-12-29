"""Join first-party reward detail to a previously open native launch."""
import argparse
from collections import Counter
import csv
from datetime import datetime
import json
from pathlib import Path
from reward_anchors import EXTRA, MORE_HOLDS, UNDISCLOSED_FORMAT, decide
from reward_campaign_formats import decide_signed_format
from reward_repeated_formats import decide_repeated_format
from reward_funded_objects import decide_funded_object
from reward_heading_formats import decide_heading
from screen import ALIAS, cut, day, name, norm, route

root=Path(__file__).parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview-limit",type=int)
args=parser.parse_args()
read=lambda filename:json.loads((root/filename).read_text())
inventory = {r['native_id']:r for r in read('inventory.json')}
assert len(inventory) == len(set(read('open-native-ids.json')))
inherit = {int(i):reason for i,reason in read('inherited-holds.json').items()}
allowed=set(read('reward-priority-ids.json'))
manual={}
p=root/'reward-manual.tsv'
if p.exists():
    for i,offer,paragraph,rule,reason in csv.reader(p.open(),delimiter='\t'):
        assert int(i) not in manual
        manual[int(i)]=(int(offer),int(paragraph),rule,reason)
raw = (root/'reward-captures.ndjson').read_bytes()
frames = [json.loads(line) for line in raw.split(b'\n')[:-1] if line]
by_id={row['native_id']:row for row in frames}
assert len(by_id)==len(frames) and by_id.keys()<=allowed
alias_path=root/'alias-holds.json'
alias_holds={int(i):ids for i,ids in json.loads(alias_path.read_text()).items()} if alias_path.exists() else {}

preview=[]
decisions=[]
holds=inherit.copy()
attempt_state={}
for ident, entry in by_id.items():
    expected=inventory[ident]
    if ident in alias_holds:
        attempt_state[ident]='potential_alias_with_'+'_'.join(map(str,alias_holds[ident]))
        continue
    facts=(entry.get('launch_utc'),entry.get('canonical_url'),entry.get('title'))
    if entry.get('http_status')!=200 or entry.get('failure'):
        attempt_state[ident]='original_reward_source_unavailable'
        continue
    if not all(facts) or not entry.get('finished') or route(facts[1])!=route(expected['canonical_url']) or name(facts[2])!=name(expected['title']) or day(facts[0])!=day(expected['launch_utc']):
        attempt_state[ident]='identity_or_finish_changed'
        continue
    offers=entry.get('reward_details') or []
    paragraphs=[section for offer in offers for section in offer['paragraphs']]
    if not paragraphs:
        attempt_state[ident]='no_full_reward_descriptions'
        continue
    combined=norm(' '.join([entry['title'],entry['pitch'],*paragraphs]))
    if ALIAS.search(combined):
        attempt_state[ident]='reward_text_refers_to_possible_relaunch'
        continue
    if ident in manual:
        i,k,kind,reason=manual[ident]
        if kind=='hold':
            attempt_state[ident]=reason
            continue
        reward=offers[i-1]
        assert reward['position']==i
        original=reward['paragraphs'][k-1]
        witnesses=[(i,reward['id'],k,original,None,None,reward['titles'])]
        lead=None
    else:
        suggestion=decide(entry,norm)
        if not suggestion and not any(p.search(combined) for p in (EXTRA, MORE_HOLDS, UNDISCLOSED_FORMAT)):
            suggestion=decide_signed_format(entry,norm) or decide_repeated_format(entry,norm) or decide_funded_object(entry,norm) or decide_heading(entry,norm)
        if suggestion:
            kind,lead,witnesses=suggestion
            reason=kind
        else:
            attempt_state[ident]='original_reward_scope_unresolved'
            for offer in offers[:5]:
                text=' '.join(offer['paragraphs'][:4])
                if text.strip():
                    preview.append((ident,entry['title'],entry['pitch'],offer['position'],*[(pos,part) for pos,part in enumerate(offer['paragraphs'][:4],1)]))
                    break
            continue
    matches=[]
    for i,reward_id,k,original,anchor,corroboration,labels in witnesses:
        matches.append(dict(reward_position=i,reward_id=reward_id,paragraph_1based=k,reward_titles=labels,
                            excerpt=cut(original,anchor or corroboration or ""),matched_primary=anchor,
                            matched_corroboration=corroboration))
    author={'field':'title_pitch','paragraph_1based':None,'excerpt':entry['title']+' '+entry['pitch']}
    if lead and lead[0]>0:
        details=entry['fields']['description']
        j, anchor = lead
        if j>len(details['paragraphs']):
            j-=len(details['paragraphs'])
            details=entry['fields']['description_funding']
        author={'field':details['source_field'],'paragraph_1based':j,'excerpt':cut(details['paragraphs'][j-1],anchor.group())}
    decisions.append(dict(platform='Ulule',native_id=ident,canonical_url=facts[1],launch_utc=facts[0],title=entry['title'],
                      source_url=entry['source_url'],source_sha256=entry['body_sha256'], scope_evidence=reason, rule=kind,
                      verdict='included' if kind=='ready_regional_hexcrawl' else 'excluded',decision_kind='original_reward_full_text',
                      author_statement=author,original_reward_details=matches[:4],
                      queue_position=expected['queue_position'],archive=expected.get('archive') or expected.get('source_url'),
                      archive_offset=expected.get('offset',expected.get('source_offset'))))
    attempt_state[ident]='reviewed'
    del holds[ident]

if args.preview_limit is not None:
    for row in preview[:args.preview_limit]:
        print(*(' '.join(str(v).split()) for v in row),sep='\t')
else:
    def write_json(path,value):
        (root/path).write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n')
    assert set(holds).isdisjoint(r['native_id'] for r in decisions)
    # Keep every original entry in the transport archive but write only decided and
    # attempted rows to the evidence layer. The finalizer retains all other open IDs.
    (root/'decisions.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in decisions))
    write_json('fresh-hold-reasons.json',[(i,attempt_state.get(i,holds[i])) for i in by_id if i in holds])
    write_json('reward-transport.json',dict(attempted=len(frames),reviewed=len(decisions),held=len(holds),
      attempted_by_status=dict(Counter(attempt_state.values())),not_attempted_priority_count=len(allowed-by_id.keys()),
      rule_counts=dict(Counter(r['rule'] for r in decisions))))
    write_json('reward-attempted-ids.json',sorted(by_id))
