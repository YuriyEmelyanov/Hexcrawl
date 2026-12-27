"""Validate the frozen evidence before building or checking the combined score."""
from pathlib import Path
import sys,subprocess,json,hashlib
from decimal import Decimal
from score import CAP,score

ROOT=Path(__file__).resolve().parent

def run(name,*args):
    subprocess.run([sys.executable,'-B',name,*args],cwd=ROOT,check=True,stdout=subprocess.PIPE)

def inputs():
    ref=ROOT/'../../research/top20-l1'
    paths=[ref/g['ref'] for g in json.loads((ref/'index.json').read_text())['games']]
    paths+=[ROOT/f'../../score/rules/S0{i}-C0{j}.md' for i in [1,3] for j in range(1,6) if (i,j)!=(3,3)]
    for b in 'ABCD':
        for p in (ROOT/b).iterdir():
            if p.suffix in ('.txt','.ndjson','.tap','.json','.tsv','.jpg') and p.name not in ('snapshot.json','field-summary.json','hero20.json'):
                paths.append(p)
    return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(paths)}

def preflight():
    if not __debug__:raise RuntimeError('Python optimization disabled for verification')
    lock=json.loads((ROOT/'sources.lock.json').read_text())
    actual=inputs()
    if lock['files']!=actual:
        raise ValueError([p for p in actual.keys()|lock['files'].keys() if actual.get(p)!=lock['files'].get(p)])
    # Additional fields are compatible. Archived assertions must still hold.
    cards=json.loads((ROOT/'D/hero20.json').read_text())
    for game,card in cards.items():
        card['fields']=sorted(set(card['fields']) & {'description','id','name','revision'})
    if cards!=lock['heroes']:raise ValueError('Hero observations')
    for b in 'ABCD':
        run(b+'/measure.py','--check')
        data=json.loads((ROOT/b/'snapshot.json').read_text(),parse_float=Decimal)
        if data['release']!=lock['release']:raise ValueError(b)
        for r in data['observations']:
            if r['value'] is None:continue
            for source in r['evidence'].split(', '):
                p=(ROOT/b/source.partition('#')[0]).resolve()
                if not p.is_relative_to(ROOT) or not p.is_file() or not p.stat().st_size:
                    raise ValueError((r['fact'],source))
    return lock['release']

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Use Python without -O')
    run('score.py','--test')
    for name in ['C/test_field.py','E/test_e.py','test_pilot.py']:run(name)
    run('E/measure.py','--check')
    data=json.loads((ROOT/'snapshot.json').read_text(),parse_float=Decimal)
    rows=data['observations']
    if any(sum(r['weight'] for r in rows if r['id']==k)!=1 for k in CAP):
        raise ValueError('Incomplete coverage')
    print(len(rows),score(rows)['total'])
