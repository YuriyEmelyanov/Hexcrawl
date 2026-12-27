#!/usr/bin/env python3
"""Draft Model 3.0 calculator; no official score or estimated missing values."""
import argparse
import json
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path

D = Decimal
APPLICABILITY = {'APPLICABLE', 'PARTIAL_APPLICABILITY', 'UNKNOWN', 'NOT_APPLICABLE_EXPLICIT'}
OUTCOMES = {'PASS', 'FAIL', 'PARTIAL', 'NOT_RUN', 'UNKNOWN'}


def dec(value, field):
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError(f'{field}: boolean is not a measurement')
    try:
        n = D(str(value))
    except InvalidOperation as error:
        raise ValueError(f'{field}: number required') from error
    if not n.is_finite() or n < 0:
        raise ValueError(f'{field}: finite nonnegative number required')
    return n


def dump_num(n):
    return None if n is None else float(n)


def analyze(data, expected_case_ids=None):
    if not data.get('profile_id') or not data.get('reference_version') or not data.get('frequency_unit'):
        raise ValueError('profile_id, reference_version and frequency_unit required')
    if not isinstance(data.get('scope_approved'), bool):
        raise ValueError('scope_approved must be an explicit boolean')
    rows = data.get('cases')
    if not isinstance(rows, list) or not rows:
        raise ValueError('nonempty cases required')
    found = set()
    count_app, count_result = Counter(), Counter()
    workload, remaining, time_delta = defaultdict(lambda: D(0)), [], []
    missing_weights, missing_applicability, unresolved_outcomes, excluded = [], [], [], []
    for r in rows:
        cid = r.get('case_id')
        if not cid or cid in found:
            raise ValueError(f'missing or duplicate case_id {cid}')
        found.add(cid)
        a, o = r.get('applicability'), r.get('outcome')
        if a not in APPLICABILITY or o not in OUTCOMES:
            raise ValueError(f'{cid}: invalid applicability/outcome')
        count_app[a] += 1
        if a == 'NOT_APPLICABLE_EXPLICIT':
            if not r.get('applicability_ref') or not r.get('exclusion_approved'):
                raise ValueError(f'{cid}: N/A requires documented source and explicit scope approval')
            if o in {'PASS', 'FAIL', 'PARTIAL'}:
                raise ValueError(f'{cid}: N/A cannot carry a case outcome')
            excluded.append(cid)
            continue
        count_result[o] += 1
        if o in {'PASS', 'FAIL'} and not r.get('case_evidence_ref'):
            raise ValueError(f'{cid}: full PASS/FAIL requires case evidence')
        if a != 'APPLICABLE':
            if o in {'PASS', 'FAIL'}:
                raise ValueError(f'{cid}: unresolved applicability cannot have full PASS/FAIL')
            missing_applicability.append(cid)
            continue
        if not r.get('applicability_ref'):
            raise ValueError(f'{cid}: applicability source required')
        f = dec(r.get('frequency'), f'{cid} frequency')
        m = dec(r.get('reference_minutes'), f'{cid} reference_minutes')
        app = dec(r.get('application_minutes'), f'{cid} application_minutes')
        target = dec(r.get('target_minutes'), f'{cid} target_minutes')
        if f is not None and not r.get('frequency_ref'):
            raise ValueError(f'{cid}: frequency requires source and numerator/denominator')
        if m is not None and not r.get('reference_minutes_ref'):
            raise ValueError(f'{cid}: normative baseline requires evidence')
        if app is not None and not r.get('application_minutes_ref'):
            raise ValueError(f'{cid}: application minutes require matched human evidence, not script time')
        if target is not None and not r.get('target_minutes_ref'):
            raise ValueError(f'{cid}: target requires justified comparable prototype/reference')
        if f is None or m is None:
            missing_weights.append(cid)
        else:
            workload[o] += f * m
        if o not in {'PASS', 'FAIL'}:
            unresolved_outcomes.append(cid)
        if m is not None and app is not None:
            time_delta.append({'case_id': cid, 'saved_minutes_per_occurrence': float(m-app)})
        if f is not None and app is not None and target is not None:
            # Keep per-outcome values; causes can overlap, so DO NOT add them automatically.
            remaining.append({'case_id': cid, 'cause_id': r.get('cause_id'), 'remaining_person_minutes_per_frequency_unit': float(f*max(D(0),app-target))})
    if expected_case_ids is not None and found != set(expected_case_ids):
        raise ValueError(f'catalog mismatch: missing={sorted(set(expected_case_ids)-found)}, extra={sorted(found-set(expected_case_ids))}')
    weights_ready = (data['scope_approved'] and expected_case_ids is not None and not missing_weights and not missing_applicability and sum(workload.values())>0)
    subtotal = sum(workload.values())
    points = None
    if weights_ready:
        p = {o:D(1000)*workload[o]/subtotal for o in OUTCOMES}
        unknown_total = p['PARTIAL'] + p['NOT_RUN'] + p['UNKNOWN']
        points = {'confirmed_pass_points': float(p['PASS']), 'confirmed_fail_weight': float(p['FAIL']), 'partial_weight_not_credited': float(p['PARTIAL']), 'unknown_weight_not_credited': float(p['NOT_RUN']+p['UNKNOWN']), 'conditional_bounds_not_estimate': [float(p['PASS']),float(p['PASS']+unknown_total)], 'assessed_weight_percent': float((p['PASS']+p['FAIL'])/10), 'full_score': None if unresolved_outcomes else float(p['PASS'])}
    gate_outcome = {}
    for g in data.get('gates', []):
        gid = g.get('gate_id')
        if not gid or gid in gate_outcome or not isinstance(g.get('required'),bool) or g.get('outcome') not in OUTCOMES:
            raise ValueError(f'invalid or duplicate gate {gid}')
        if g['outcome'] in {'PASS','FAIL'} and not g.get('evidence_ref'):
            raise ValueError(f'{gid}: gate evidence required')
        gate_outcome[gid] = g
    required = [g for g in gate_outcome.values() if g['required']]
    if any(g['outcome']=='FAIL' for g in required):
        readiness='BLOCKED'
    elif not data.get('gate_scope_approved') or not required or not all(g['outcome']=='PASS' for g in required):
        readiness='NOT_ESTABLISHED'
    else:
        readiness='GATES_PASSED_IN_DECLARED_SCOPE'
    return {'status':'DRAFT_METHOD_NOT_OFFICIAL', 'profile_id':data['profile_id'], 'reference_version':data['reference_version'], 'frequency_unit':data['frequency_unit'], 'cases':len(rows), 'catalog_match_verified':expected_case_ids is not None, 'counts_applicability':dict(count_app), 'counts_outcome':dict(count_result), 'excluded_case_ids':excluded, 'unresolved_applicability':missing_applicability, 'missing_reference_measurements':missing_weights, 'unresolved_outcomes':unresolved_outcomes, 'measured_applicable_subset_reference_workload_by_outcome':{k:float(v) for k,v in workload.items()}, 'weights_ready_for_conditional_draft':weights_ready, 'draft_points':points, 'readiness':readiness, 'gate_outcomes':gate_outcome, 'time_delta_case_rows':time_delta, 'remaining_workload_case_rows_do_not_sum_overlapping_causes':remaining}


def main():
    p=argparse.ArgumentParser(__doc__);p.add_argument('input',type=Path);p.add_argument('--catalog',type=Path,help='Canonical scenario JSONL required to produce normalized draft points');a=p.parse_args()
    expected=None
    if a.catalog:
        expected=[json.loads(line)['case_id'] for line in a.catalog.read_text().splitlines() if line.strip()]
        if len(set(expected))!=len(expected): raise ValueError('duplicate canonical case_id')
    print(json.dumps(analyze(json.loads(a.input.read_text()),expected),indent=2,ensure_ascii=False))

if __name__=='__main__':main()
