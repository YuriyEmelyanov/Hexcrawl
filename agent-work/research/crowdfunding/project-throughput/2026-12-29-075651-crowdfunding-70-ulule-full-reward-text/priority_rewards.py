"""Prioritize original detailed rewards when the saved story is shortest."""
import json
from pathlib import Path
root=Path(__file__).parent
before={int(i):reason for i,reason in json.loads((root/'inherited-holds.json').read_text()).items()}
ranks=[]
for line in (root/'captures-snapshot.ndjson').open():
    row=json.loads(line)
    ident=row['native_id']
    offers=sum(bool(reward) for reward in row['reward_titles'])
    if before[ident] not in ('explicit_funded_output_needs_review','tabletop_game_or_mixed') or offers<2 or row.get('http_status')!=200:
        continue
    if not row['finished'] or row.get('failure'):
        continue
    story=row['fields']['description']['paragraphs']
    budget=row['fields']['description_funding']['paragraphs']
    ranks.append((bool(story or budget),min(1000,sum(map(len,story))+sum(map(len,budget))),-offers,ident))
ranks.sort()
result=[entry[-1] for entry in ranks]
(root/'reward-priority-ids.json').write_text(json.dumps(result)+'\n')
print(len(result),'prior open campaigns with multiple identifiable rewards')
