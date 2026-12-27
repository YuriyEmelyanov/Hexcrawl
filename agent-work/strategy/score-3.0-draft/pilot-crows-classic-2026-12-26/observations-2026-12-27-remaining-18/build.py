import json,csv,subprocess,collections,shutil
from pathlib import Path
p=Path(__file__).parent
base=Path('/tmp/model3-services/publish/crows-evidence-filled.json')
catalog=Path('/tmp/model3-pilot-crows-classic/source-cases.jsonl')
prior=json.loads(base.read_text())
rows=[r for r in prior['cases'] if r['applicability']=='APPLICABLE' and r['outcome']=='NOT_RUN']; ids={r['case_id'] for r in rows}
assert len(ids)==18, ids
combined=json.loads((p/'outcomes.json').read_text())
assert set(combined)==ids,(ids-set(combined),set(combined)-ids)
for r in prior['cases']:
 ref=r.get('case_evidence_ref')
 if ref and not ref.startswith('../'):
  r['case_evidence_ref']='../observations-2026-12-27-services/'+ref
 if r['case_id'] in combined:
  new=combined[r['case_id']];assert new['outcome'] in ['PASS','PARTIAL','FAIL','NOT_RUN'];r['outcome']=new['outcome'];r['case_evidence_ref']='outcomes.json#'+r['case_id'];r['case_observation']=new['observation']
(p/'crows-evidence-filled.json').write_text(json.dumps(prior,ensure_ascii=False,indent=2)+'\n')
s=subprocess.run(['python','/tmp/model3-calculator/score.py',str(p/'crows-evidence-filled.json'),'--catalog',str(catalog)],capture_output=True,check=True,text=True)
(p/'crows-calculator-result.json').write_text(s.stdout)
result=json.loads(s.stdout);old_counts=json.loads(Path('/tmp/model3-services/publish/crows-calculator-result.json').read_text())['counts_outcome'];classic=json.loads(Path('/tmp/model3-services/publish/classic-calculator-result.json').read_text())['counts_outcome'];new_counts=result['counts_outcome'];combined_counts=dict(collections.Counter(new_counts)+collections.Counter(classic));changes=collections.Counter(r['outcome'] for r in combined.values());summary={'baseline':'5ea59e642ce4fc7711b3925bbbf25d52e218bc6b','editor_sha256':'d44047a0d477b3da9c2395adc41ff9087d3238ac7e50b7f64f60d614bd1f4f8b','crows_before':old_counts,'crows_after':new_counts,'classic_unchanged':classic,'combined':combined_counts,'checked_target_cases':len(combined),'target_outcomes':dict(changes),'remaining_applicable_not_run':[r['case_id'] for r in prior['cases'] if r['applicability']=='APPLICABLE' and r['outcome']=='NOT_RUN'],'overall_score':result['draft_points'],'readiness':result['readiness']};(p/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');print(json.dumps(summary,ensure_ascii=False,indent=2))
with (p/'delta-18.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['case_id','prior','outcome','observation','evidence']);
 for id in sorted(combined):
  r=combined[id];w.writerow([id,'NOT_RUN',r['outcome'],r['observation'],'; '.join(r['evidence'])])
