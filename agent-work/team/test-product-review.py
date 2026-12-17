import json
import runpy
import unittest
from pathlib import Path

here = Path(__file__).parent
verdict = runpy.run_path(str(here / 'check-product-review.py'))['verdict']


class Review(unittest.TestCase):
    def setUp(self):
        r = self.r = json.loads((here / 'product-review-template.json').read_text())
        for key in ('task_id technical_review_ref independent_reviewer blind_task first_attempt_ref '
                    'desktop_ref mobile_ref keyboard_ref comparison_ref head_sha base_sha tree_sha').split():
            r[key] = key
        r.update(observed_by_human=False, total=100)
        audit = r['control_audit']
        audit.update(scope='toolbar',regression_ref='test')
        for state in audit['states'].values():
            state.update(visible=['field'],evidence_ref='frame',decisions={
                'field':dict(need='query',removal_test='no input',evidence_ref='case',verdict='keep')})
        for i, c in enumerate(r['scenarios']):
            c.update(goal=str(i), start_hidden=True, baseline=['enter'], actual=['enter'], evidence_ref='log')
        for o in r['observations']:
            o.update(checks=[True,True], points=o['max'], observation='fact', evidence_ref='log')

    def check(self, expected):
        self.assertEqual(verdict(self.r,'head_sha','base_sha','tree_sha'),expected)

    def test_missing_control(self):
        self.r['control_audit']['states']['idle']['visible'].append('clock')
        self.check('incomplete')

    def test_return_required(self):
        del self.r['control_audit']['states']['returned']
        self.check('incomplete')

    def test_redundant(self):
        control = self.r['control_audit']['states']['idle']['decisions']['field']
        control['verdict'] = 'defer'
        self.check('incomplete')
        self.r['observations'][4].update(checks=[False,True],points=5,loss_reason='early')
        self.r['total'] = 95
        self.check('rework')
        control['verdict'] = 'remove'
        self.check('rework')
        del control['removal_test']
        self.check('incomplete')

    def test_complete(self):
        self.check('exemplar_candidate')
        self.r.update(mode='retrospective',limitations=['fixture'])
        self.check('retrospective')

    def test_required(self):
        for key in ['keyboard_ref','first_attempt_ref','comparison_ref']:
            saved = self.r.pop(key)
            self.check('incomplete')
            self.r[key] = saved
        self.r['scenarios'][0]['start_hidden'] = False
        self.check('incomplete')

    def test_route(self):
        self.r['scenarios'][1]['actual'] += ['open','select']
        self.check('incomplete')
        self.r['observations'][2].update(checks=[True,False],points=8,loss_reason='extra')
        self.r['total'] = 93
        self.check('rework')
        self.r['scenarios'][1]['baseline'] = []
        self.check('incomplete')

    def test_input(self):
        self.r['observations'][7].update(checks=[True,False],points=3,loss_reason='lost input')
        self.r['total'] = 98
        self.check('rework')

    def test_integrity(self):
        self.r['total'] = 99
        self.check('incomplete')
        self.r['total'] = 100
        self.r['observations'][0]['checks'][0] = None
        self.check('incomplete')
        self.r['critical_defects'] = ['leak']
        self.check('blocked')
        self.r['tree_sha'] = 'old'
        self.check('stale')


if __name__ == '__main__':
    unittest.main()
