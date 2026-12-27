#!/usr/bin/env python3
"""Lightweight 3.0 handoff validation. Evidence content and UX require independent testing."""
import json,sys,re
from pathlib import Path
OUT={'PASS','PARTIAL','FAIL','NOT_RUN','UNKNOWN'}; APP={'APPLICABLE','PARTIAL_APPLICABILITY','UNKNOWN','N/A'}
HEXS=re.compile(r'^[0-9a-f]{40}$'); SHA256=re.compile(r'^[0-9a-f]{64}$')
def require(c,m):
 if not c: raise ValueError(m)
def valid_sha(s): return isinstance(s,str) and HEXS.fullmatch(s)
def verify(d,catalog):
 require(d.get('model')=='3.0-operational' and d.get('schema_version')==1,'wrong model/schema')
 require(isinstance(d.get('task_id'),str) and d['task_id'].startswith('HX-BL-'),'task_id')
 require(d.get('scope_ref'),'missing scope')
 stage=d.get('stage');require(stage in ('analysis','candidate','production'),'stage')
 b=d.get('baseline') or {};require(b.get('channel')=='production' and valid_sha(b.get('head')) and b.get('evidence_ref'),'exact production baseline/evidence required')
 t=d.get('candidate');
 if stage!='analysis':
  require(isinstance(t,dict) and t.get('channel')==stage and all(valid_sha(t.get(k)) for k in ('head','base','tree')),'exact target head/base/tree and channel required')
  require(isinstance(t.get('artifact_sha256'),str) and SHA256.fullmatch(t['artifact_sha256']),'artifact hash required')
  require(t.get('evidence_ref'),'target evidence required')
 else: require(t is None,'analysis cannot claim target')
 require(d.get('full_score') is None or d.get('weight_set_ref'),'no uncalibrated full score')
 decision=d.get('decision') or {};kind=decision.get('kind');require(kind in ('measured','qualitative','gate','unknown','score-neutral') and decision.get('basis'),'observed decision/basis required')
 units=decision.get('work_units',[]);uids=set()
 for u in units:
  uid=u.get('work_unit_id');require(uid and uid not in uids,'duplicate/empty work unit');uids.add(uid)
  for k in ('frequency','reference_minutes','application_minutes','target_minutes'):
   x=u.get(k);require(x is None or (type(x) in (int,float) and x>=0 and u.get('measurement_ref')),f'{uid} {k} requires measurement evidence')
  require(u.get('role'),'missing role')
 if kind=='measured':require(any(all(u.get(k) is not None for k in ('frequency','application_minutes','target_minutes')) for u in units),'measured priority lacks measured inputs')
 rows=d.get('cases',[]);require(rows or kind in ('score-neutral','unknown'),'no affected cases');seen=set()
 for r in rows:
  k=(r.get('profile'),r.get('case_id'));require(k[0] and k[1] in catalog and k not in seen,'unknown or duplicate case');seen.add(k)
  require(r.get('applicability') in APP and r.get('before') in OUT and r.get('expected') in OUT and r.get('observation'),'invalid or incomplete case row')
  require(r.get('work_unit_id') in uids or r.get('work_unit_id') is None,'missing work unit')
  after=r.get('after');
  if stage=='analysis':require(after is None,'expected result is not actual evidence')
  else:
   require(after in OUT,'actual after result required');require(r.get('candidate_head')==t['head'],'wrong candidate SHA')
   if after in ('PASS','FAIL','PARTIAL'):require(r.get('evidence_ref'),'no evidence for observed result')
   if after in ('PASS','FAIL'):require(r.get('applicability')=='APPLICABLE','full outcome requires applicability')
 if stage!='analysis':
  gs=d.get('gates',{});require(set(gs)=={'GATE-S','GATE-P','GATE-R','GATE-A'},'missing gate assessments')
  for k,g in gs.items():require(g.get('outcome') in OUT and g.get('observation') and (g['outcome'] not in ('PASS','FAIL','PARTIAL') or g.get('evidence_ref')),f'{k} lacks observation/evidence')
 counts={k:sum(r.get('after')==k for r in rows) for k in sorted(OUT)};return {'structural_validation':'pass','stage':stage,'cases':len(rows),'observed_outcomes':counts,'full_score':d.get('full_score'),'warning':'Structure only; scope, UX and evidence need independent review.'}
if __name__=='__main__':
 try:
  d=json.loads(Path(sys.argv[1]).read_text());catalog={json.loads(x)['case_id'] for x in Path(sys.argv[2]).read_text().splitlines() if x.strip()};print(json.dumps(verify(d,catalog),ensure_ascii=False))
 except Exception as e: print('INVALID:',e,file=sys.stderr);sys.exit(1)
