import csv,json,collections
from pathlib import Path
src=Path('/tmp/model3-services/publish'); base=Path('/tmp/model3-pilot-crows-classic');out=Path('/tmp/model3-consolidated')
cat={x['case_id']:x for x in map(json.loads,(base/'source-cases.jsonl').read_text().splitlines())}
app={x['case_id']:x for x in map(json.loads,(base/'applicability.jsonl').read_text().splitlines())}
data={p:json.loads((src/f'{p}-evidence-filled.json').read_text()) for p in ('crows','classic')}
known={'W02.2':'Actual manual building level only; no construction transaction','W06.3':'Paid inn PASS; generic smithy request remains unpaid','R05.1':'Actual inn payment only; general item trade and service receipt not completed','R05.3':'General institution requests not evidence of received product; verify recipe/selected item','C05.1':'Manual attack result and exact target apply PASS; no automatic linkage','C05.2':'Manual state change only; defense chain and target result not established','W05.1':'Manual level and cycle changes demonstrated; link/history of specific building event not established','W05.3':'Cycle tracked, not arbitrary event rollback','P03.3':'Some controlled actor ownership verified, transaction for hire not full','C06.3':'No full battle reward linked receipt tested','R04.4':'No full loot source, transfer once and rejection tested'}
crows_next={'G01.1':'Test exact ID plus five-mile unit, reject incorrect scale, route consumption same ID; source axis not specified','G03.4':'Compose overlapping environment zones and prove actual resource rule; prior edit/round-trip only','G06.3':'Test fixed lair/landmark and stable encounter identity (reroll must not replace site)','W01.3':'Test thematic feature chosen from source, save result and origin (manual where needed)','W03.1':'Structured faction presence/control not yet verified; manual note is not three independent entities','W03.2':'Separate territory/control from geometry; no structured outcome established','W03.3':'Manual conflict and selected encounter link; no structured outcome established','W04.1':'Test selected rumor release and hidden coordinate; generic chat/POI privacy not enough','W06.1':'Test same NPC identity and selective public contact, not just village name','W06.4':'Test explicit narrative decision and persistent relation; no automatic reputation invented','C04.4':'Test free mode/ordering with no spend or implicit mechanical turn; source command alone not UI proof','R04.4':'Test accepted source-linked loot transfer and replay rejection; candidate dungeon may supply new context'}
rows=[];counts={}
for p,d in data.items():
    counts[p]={}
    for r in d['cases']:
        cid=r['case_id'];a=r['applicability'];o=r['outcome'];e=app[cid]['profiles'][p.upper()]
        refs=r.get('component_evidence_refs',[]);scope=e['applicability_scope']
        status='verified_full' if o=='PASS' else 'partial_outcome' if o=='PARTIAL' else 'not_run'
        if o=='PASS':
            decision='retain_pass_on_exact_PR582';note=r.get('case_observation','')
        elif a=='UNKNOWN':
            decision='resolve_applicability_or_explicit_exclusion';note=scope
        elif a=='PARTIAL_APPLICABILITY':
            decision='narrow_variant_and_source_then_test';note=scope
        elif cid.startswith('D') and p=='crows':
            decision='recheck_after_PR583_live';note='Dungeon clock exists in PR582; v36 unpublished has linked dungeon but this case must be verified independently on delivered version. No product FAIL assumed.'
        elif p=='classic' and cid in ['H02.2','H02.4','H06.4','H03.2','H03.3']:
            decision='verify_neutral_classic_route_transfer';note='PR583 candidate has neutral map movement, archive and route privacy; no credit until published and tested.'
        elif p=='crows' and cid in known:
            decision='observed_specific_gap_or_incomplete_outcome';note=known[cid]
        elif p=='crows' and cid in crows_next:
            decision='targeted_A_or_M_procedure_test';note=crows_next[cid]
        elif o=='PARTIAL':
            decision='complete_missing_negative_or_integration';note=r.get('case_observation','')
        elif refs:
            decision='test_full_workflow_from_component';note='Existing exact source CI component locator; not full scenario evidence.'
        else:
            decision='inspect_scope_and_test_if_supported';note='No verified full UI outcome; does not establish missing product functionality.'
        rows.append(dict(profile=p.upper(),case_id=cid,title=cat[cid]['title'],applicability=a,outcome=o,disposition=decision,component_refs=len(refs),scope=scope,observation=note,case_evidence_ref=r.get('case_evidence_ref') or ''))
        counts[p].setdefault(cid[0],collections.Counter())[o]+=1
assert len(rows)==342 and len({(r['profile'],r['case_id']) for r in rows})==342
with (out/'case-disposition.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
for p,d in data.items():
    a=collections.Counter(r['applicability'] for r in d['cases']);c=collections.Counter(r['outcome'] for r in d['cases'])
    unrun=collections.Counter(r['applicability'] for r in d['cases'] if r['outcome']=='NOT_RUN');n=collections.Counter(r['disposition'] for r in rows if r['profile']==p.upper() and r['outcome']!='PASS')
    print(p,a,c,unrun,n)
with (out/'coverage-summary.json').open('w') as f:
    json.dump({'source_commit':'5ea59e642ce4fc7711b3925bbbf25d52e218bc6b','evidence_commit':'259d6d6264d759fc3783a5c811f1b2f0317c0525','counts_by_domain':counts,'gates':{p:d['gates'] for p,d in data.items()},'score':None,'weights_status':'not_calibrated','readiness':'NOT_ESTABLISHED'},f,ensure_ascii=False,indent=2)
