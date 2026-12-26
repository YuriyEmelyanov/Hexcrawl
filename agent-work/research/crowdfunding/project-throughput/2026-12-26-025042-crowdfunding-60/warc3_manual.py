"""Save exact or near-exact project offer locators checked against archived creator pages."""
import json
from pathlib import Path
root=Path(__file__).parent
verdicts={
 442880640:(1,"Funding for opportunities to play Dota 2 with the named player on Steam"),
 1980296916:(4,"Fund server and official release of the online Game Plan Hockey Manager"),
 265211920:(3,"Fixed 424-page visual history of Commodore computer games and graphics"),
 2011763111:(0,"Replacement trigger buttons designed for the PlayStation Vita PCH-1000"),
 2068660301:(3,"Fixed theme and modifier card contest, scored by a judge per round, with first to win five rounds"),
 1286980937:(2,"Computer game with a digital alpha and beta and online score leaderboard"),
}
with (root/'warc3-reviewed.ndjson').open('w') as f:
 for row in map(json.loads,(root/'warc3-preview.ndjson').open()):
  i,date,url,title,pitch,category,loc,queue,idx,digest,story,tiers=row
  if i not in verdicts:continue
  n,reason=verdicts[i]
  evidence=story if n==0 else dict(tiers)[n]
  assert evidence
  f.write(json.dumps(dict(native_id=i,platform='Kickstarter',launch_utc=date,canonical_url=url,title=title,category=category,
     status='exclude_out_of_scope',reason=reason,evidence_excerpt=evidence[:175],
     evidence_locator='creator story' if n==0 else f'reward fragment {n}',
     capture=loc,capture_sha256=digest,plan=queue,plan_offset=idx),ensure_ascii=False,separators=(',',':'))+'\n')
