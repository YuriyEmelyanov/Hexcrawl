"""Проверка формальной полноты. Содержание доказательств проверяет независимый критик."""
import json, sys

def control_audit(audit):
    def filled(value):
        return isinstance(value,str) and bool(value.strip())
    if not isinstance(audit,dict) or not all(filled(audit.get(k)) for k in ('scope','regression_ref')):
        return 'incomplete'
    states = audit.get('states')
    if not isinstance(states,dict) or not {'idle','active','returned'} <= states.keys():
        return 'incomplete'
    redundant = False
    for state in states.values():
        if not isinstance(state,dict) or not filled(state.get('evidence_ref')):
            return 'incomplete'
        seen, decisions = state.get('visible'), state.get('decisions')
        if not isinstance(seen,list) or not all(map(filled,seen)) or len(set(seen)) != len(seen):
            return 'incomplete'
        if not isinstance(decisions,dict) or set(seen) != decisions.keys():
            return 'incomplete'
        for item in decisions.values():
            if not isinstance(item,dict) or item.get('verdict') not in ('keep','remove','defer'):
                return 'incomplete'
            if not all(filled(item.get(k)) for k in ('need','removal_test','evidence_ref')):
                return 'incomplete'
            redundant |= item['verdict'] != 'keep'
    return 'rework' if redundant else 'ok'


def verdict(report, head, base, tree):
    if not all([head, base, tree]) or [report.get(k) for k in ('head_sha','base_sha','tree_sha')] != [head,base,tree]:
        return 'stale'
    if report.get('critical_defects'):
        return 'blocked'
    if report.get('version') != 3 or report.get('mode') not in ('release','retrospective'):
        return 'incomplete'
    retro = report['mode'] == 'retrospective'
    required = ['task_id','technical_review_ref','desktop_ref','mobile_ref','comparison_ref']
    required += ['limitations'] if retro else ['first_attempt_ref','independent_reviewer','blind_task','keyboard_ref']
    if not all(report.get(k) for k in required) or type(report.get('observed_by_human')) is not bool:
        return 'incomplete'
    cases = report.get('scenarios')
    if not isinstance(cases,list) or len(cases)<2:
        return 'incomplete'
    excess = False
    goals = set()
    for c in cases:
        if not isinstance(c,dict) or not c.get('evidence_ref') or c.get('start_hidden') is not True:
            return 'incomplete'
        if not isinstance(c.get('goal'),str) or not c['goal'].strip():
            return 'incomplete'
        goals.add(c['goal'].strip())
        for key in ('actual','baseline'):
            steps = c.get(key)
            if not isinstance(steps,list) or not steps or not all(isinstance(a,str) and a.strip() for a in steps):
                return 'incomplete'
        excess |= len(c['actual']) >= len(c['baseline'])+2
    if len(goals)<2:
        return 'incomplete'
    obs = report.get('observations')
    rubric = [('Игровая потребность', 20), ('Понятность', 15), ('Минимизация действий', 15), ('Наглядность', 10), ('Иерархия и эстетика', 10), ('Интеграция', 10), ('Телефон', 10), ('Нештатные состояния', 5), ('Самобытность', 5)]
    if not isinstance(obs,list) or not all(isinstance(x,dict) for x in obs) or [(x.get('name'),x.get('max')) for x in obs] != rubric:
        return 'incomplete'
    for x in obs:
        checks = x.get('checks')
        if not isinstance(checks,list) or len(checks)!=2 or not all(type(v) is bool for v in checks):
            return 'incomplete'
        if x.get('points') != (sum(checks)*x['max']+1)//2:
            return 'incomplete'
        n = x.get('points')
        if type(n) is not int or not 0 <= n <= x['max'] or not x.get('observation') or not x.get('evidence_ref') or (n < x['max'] and not x.get('loss_reason')):
            return 'incomplete'
    total = sum(x['points'] for x in obs)
    if total != report.get('total') or report.get('critical_defects') != []:
        return 'incomplete'
    if obs[2]['checks'] != [len(c['actual']) <= len(c['baseline']) for c in cases[:2]]:
        return 'incomplete'
    audit = control_audit(report.get('control_audit'))
    if audit == 'incomplete' or (audit == 'rework' and obs[4]['checks'][0]):
        return 'incomplete'
    if total < 70:
        return 'concept'
    if total < 85 or audit == "rework" or excess or not obs[7]['checks'][1]:
        return 'rework'
    if retro:
        return 'retrospective'
    return 'accepted' if total < 95 else 'exemplar_candidate'

if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as fp:
        result = verdict(json.load(fp), *sys.argv[2:])
    print(result)
    sys.exit(0 if result in ('accepted','exemplar_candidate') else 1)
