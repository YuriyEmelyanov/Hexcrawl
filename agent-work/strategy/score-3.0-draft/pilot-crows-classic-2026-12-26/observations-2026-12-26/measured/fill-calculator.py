import json,csv,pathlib,hashlib,collections
P=pathlib.Path(__file__).parent
T=pathlib.Path('/tmp/model3-calculator')
CAT=pathlib.Path('/tmp/model3-pilot-crows-classic/source-cases.jsonl')
SH='d44047a0d477b3da9c2395adc41ff9087d3238ac7e50b7f64f60d614bd1f4f8b'
C='7150e2211935e52858359b657768ed925c68aa48'
M='5ea59e642ce4fc7711b3925bbbf25d52e218bc6b'
rows={r['case_id']:r for r in map(json.loads,CAT.open())}
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
reports={}
for n in ('classic','roles','camp'):
 p=P/(n+'-report.json');r=json.loads(p.read_text());assert r['runtime_commit']==C and r['merged_commit']==M and r['asset_sha256']==SH
 assert r['status']=='SCRIPTED_WORKFLOW_COMPLETE' and not r['errors'] and not r['measurement']['drain_warnings'];reports[n]=r
 assert r['harness_sha256']==digest(P/'model3-pilot-measured.mjs');assert r['telemetry_sha256']==digest(P/'native-session-measurement.mjs')
 for x in r['case_results']:assert x['case_id'] in rows and x['outcome'] in ('PASS','PARTIAL','FAIL')
for cl,names in [('CLASSIC',['classic']),('CROWS',['roles','camp'])]:
 data=json.loads((T/(cl.lower()+'-input-template.json')).read_text());index={r['case_id']:r for r in data['cases']};assert set(index)==set(rows)
 # Preserve original applicability/exclusion/gate scope and all unknown frequency/human time fields.
 data['controlled_pilot_metadata']={'runtime_commit':C,'merged_commit':M,'asset_sha256':SH,'environment':'localhost exact dist, controlled peer/relay; explicit fixed dice where recorded; not production/native WAN/human play','scripted_measurement_not_human_effort':True,'frequency_and_human_workload':'UNKNOWN_UNMEASURED','source_case_catalog_sha':'5b6ef215e522538a8981343309b81295545f6501'}
 for n in names:
  r=reports[n];filename=n+'-report.json';refhash=digest(P/filename)
  for case in r['case_results']:
   cid=case['case_id'];row=index[cid];assert row['applicability']=='APPLICABLE';assert row['outcome']=='NOT_RUN';row['outcome']=case['outcome'];row['case_evidence_ref']=f'{filename}#case_results/{cid}'
   # Shared steps retain ID. Do not duplicate/sum their time for multiple case IDs.
   steps=[{k:s[k] for k in ('id','label','phase_kind','scripted_wall_seconds','events','script_operations','status')} for s in r['measurement']['steps'] if cid in s['case_ids']]
   row['controlled_ui_evidence']={'report':filename,'report_sha256':refhash,'case_result':case,'shared_phase_observations':steps,'counts_are_actual_trusted_browser_events':True,'scripted_wall_seconds_not_human':True,'human_effort_seconds':None,'external_bookkeeping_actual_seconds':None,'external_bookkeeping_actual_actions':None}
 for row in data['cases']:
  assert all(row[k] is None for k in ('frequency','frequency_ref','reference_minutes','reference_minutes_ref','application_minutes','application_minutes_ref','target_minutes','target_minutes_ref'))
 assert not data['scope_approved'] and not data['gate_scope_approved'] and all(g['outcome']=='NOT_RUN' for g in data['gates'])
 (P/(cl.lower()+'-input-filled.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 print(cl,collections.Counter(r['outcome'] for r in data['cases']))
# Flat phase ledger for portable analysis (one row per actual actor per phase; no doublecounting case IDs).
with (P/'scripted-phase-ledger.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['scenario','profile','phase_id','phase_kind','case_ids','label','actor','trusted_mouse_clicks','trusted_touch_taps','trusted_keyboard_or_unknown_clicks','trusted_keydowns','trusted_keydown_repeats','synthetic_input','synthetic_change','scripted_wall_seconds_shared_phase','human_effort_seconds','external_bookkeeping_actions','external_bookkeeping_seconds'])
 for name,r in reports.items():
  for s in r['measurement']['steps']:
   for actor,events in s['events'].items():
    n=lambda k:events.get(k,0)
    w.writerow([name,r['profile'],s['id'],s['phase_kind'],';'.join(s['case_ids']),s['label'],actor,n('trusted_click_mouse'),n('trusted_click_touch'),n('trusted_click_keyboard_or_unknown'),n('trusted_keydown'),n('trusted_keydown_repeat'),n('synthetic_input'),n('synthetic_change'),s['scripted_wall_seconds'],'','',''])
print('All 171 IDs retained/profile; full case evidence refs added only for measured results. All frequency and human reference/application/target minute values null; gates NOT_RUN.')
