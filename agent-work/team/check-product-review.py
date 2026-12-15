"""Проверка формальной полноты. Содержание доказательств проверяет независимый критик."""
import json, sys

def verdict(report, head, base, tree):
    if not all([head, base, tree]) or [report.get(k) for k in ('head_sha','base_sha','tree_sha')] != [head,base,tree]:
        return 'stale'
    if report.get('critical_defects'):
        return 'blocked'
    if not all(report.get(k) for k in ('task_id','technical_review_ref','first_attempt_ref','independent_reviewer','blind_task','desktop_ref','mobile_ref','scenarios')):
        return 'incomplete'
    obs = report.get('observations',[])
    if [x.get('max') for x in obs] != [20,15,15,10,10,10,10,5,5] or len({x.get('name') for x in obs}) != 9:
        return 'incomplete'
    for x in obs:
        n = x.get('points')
        if type(n) is not int or not 0 <= n <= x['max'] or not x.get('observation') or not x.get('evidence_ref') or (n < x['max'] and not x.get('loss_reason')):
            return 'incomplete'
    total = sum(x['points'] for x in obs)
    if total != report.get('total') or report.get('critical_defects') != []:
        return 'incomplete'
    return 'concept' if total < 70 else 'rework' if total < 85 else 'accepted' if total < 95 else 'exemplar_candidate'

if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as fp:
        result = verdict(json.load(fp), *sys.argv[2:])
    print(result)
    sys.exit(0 if result in ('accepted','exemplar_candidate') else 1)
