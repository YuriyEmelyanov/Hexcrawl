import copy, unittest
from score import analyze


def row(cid, outcome='PASS', f=2, ref=3):
    return {'case_id':cid,'applicability':'APPLICABLE','applicability_ref':'synthetic known scope','outcome':outcome,'case_evidence_ref':'synthetic test','frequency':f,'frequency_ref':'synthetic count/denominator','reference_minutes':ref,'reference_minutes_ref':'synthetic paired baseline'}

def data(rows):
    return {'profile_id':'SYNTHETIC_ONLY','reference_version':'synthetic-v1','frequency_unit':'per synthetic session','scope_approved':True,'gate_scope_approved':True,'cases':rows,'gates':[{'gate_id':'GATE-S','required':True,'outcome':'PASS','evidence_ref':'synthetic gate'}]}

class ScoreTests(unittest.TestCase):
    def test_complete_computable_but_draft(self):
        r=analyze(data([row('a'),row('b','FAIL',1,3)]),{'a','b'})
        self.assertAlmostEqual(r['draft_points']['full_score'],1000*2/3)
        self.assertEqual('DRAFT_METHOD_NOT_OFFICIAL',r['status'])
    def test_unknown_not_failure_or_zero(self):
        r=analyze(data([row('a'),row('b','UNKNOWN',1,3)]),{'a','b'})
        self.assertIsNone(r['draft_points']['full_score']);self.assertAlmostEqual(r['draft_points']['confirmed_pass_points'],1000*2/3);self.assertEqual(r['draft_points']['conditional_bounds_not_estimate'][1],1000)
    def test_missing_frequency_blocks_normalization(self):
        r=analyze(data([row('a'),row('b','NOT_RUN',None,3)]),{'a','b'})
        self.assertIsNone(r['draft_points']);self.assertEqual(r['missing_reference_measurements'],['b'])
    def test_unknown_applicability_not_na(self):
        b=row('b','NOT_RUN');b['applicability']='UNKNOWN';r=analyze(data([row('a'),b]),{'a','b'})
        self.assertIsNone(r['draft_points']);self.assertEqual(['b'],r['unresolved_applicability'])
    def test_partial_never_half_credit(self):
        r=analyze(data([row('a'),row('b','PARTIAL')]),{'a','b'});self.assertEqual(500,r['draft_points']['partial_weight_not_credited']);self.assertIsNone(r['draft_points']['full_score'])
    def test_na_requires_approval(self):
        b=row('b','NOT_RUN');b['applicability']='NOT_APPLICABLE_EXPLICIT'
        with self.assertRaises(ValueError):analyze(data([row('a'),b]),{'a','b'})
        b['exclusion_approved']=True;self.assertEqual(1000,analyze(data([row('a'),b]),{'a','b'})['draft_points']['full_score'])
    def test_gate_fail_noncompensatory(self):
        d=data([row('a')]);d['gates'][0]['outcome']='FAIL';r=analyze(d,{'a'});self.assertEqual('BLOCKED',r['readiness']);self.assertEqual(1000,r['draft_points']['full_score'])
    def test_gate_unknown(self):
        d=data([row('a')]);d['gates'][0]['outcome']='NOT_RUN';self.assertEqual('NOT_ESTABLISHED',analyze(d,{'a'})['readiness'])
    def test_no_catalog_no_score(self):
        self.assertIsNone(analyze(data([row('a')]))['draft_points'])
    def test_duplicate_and_missing_rejected(self):
        with self.assertRaises(ValueError):analyze(data([row('a'),row('a')]),{'a'})
        with self.assertRaises(ValueError):analyze(data([row('a')]),{'a','b'})
    def test_no_measurement_without_source(self):
        a=row('a');a['frequency_ref']=None
        with self.assertRaises(ValueError):analyze(data([a]),{'a'})
    def test_negative_rejected(self):
        with self.assertRaises(ValueError):analyze(data([row('a',f=-1)]),{'a'})
    def test_improvement_not_change_reference_weight(self):
        a=row('a');a.update(application_minutes=2,application_minutes_ref='synthetic paired manual/app observation',target_minutes=1,target_minutes_ref='synthetic target',cause_id='1');b=copy.deepcopy(a);b['application_minutes']=1
        x=analyze(data([a,row('b')]),{'a','b'});y=analyze(data([b,row('b')]),{'a','b'})
        self.assertEqual(x['draft_points'],y['draft_points']);self.assertEqual(x['remaining_workload_case_rows_do_not_sum_overlapping_causes'][0]['remaining_person_minutes_per_frequency_unit'],2);self.assertEqual(y['remaining_workload_case_rows_do_not_sum_overlapping_causes'][0]['remaining_person_minutes_per_frequency_unit'],0)
    def test_zero_reference_is_not_a_measured_score(self):
        r=analyze(data([row('a',ref=0)]),{'a'});self.assertFalse(r['weights_ready_for_conditional_draft']);self.assertIsNone(r['draft_points'])

if __name__=='__main__':unittest.main()
