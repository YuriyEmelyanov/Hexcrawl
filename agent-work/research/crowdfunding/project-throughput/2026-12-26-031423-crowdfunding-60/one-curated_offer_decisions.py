"""Reproduce the curated decisions from the pinned audit sample and recorded reasons."""
from pathlib import Path
import json
root=Path(__file__).parent
records=list(map(json.loads,(root/'curated-offer-early-input.ndjson').open()))
decisions=json.loads((root/'curated-offer-early-verdicts.json').read_text())
with (root/'curated-offer-early-reviewed.ndjson').open('w') as f:
 for index,decision in decisions.items():
  i,date,source,row,url,day,title,cat,pitch,anchor,anchor_row=records[int(index)-1]
  assert int(index)<=len(records) and date<'2019' and decision
  output=[i,date,source,row,url,day,title,cat,'manual archived creator offer review',decision,anchor,anchor_row]
  f.write(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
print(f"{len(decisions)} decisions; {len(records)-len(decisions)} held")
