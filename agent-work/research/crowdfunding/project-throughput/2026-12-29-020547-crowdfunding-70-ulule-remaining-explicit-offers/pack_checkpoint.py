"""Write checked decision shards, the attempt ledger and reproducible deferred IDs."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from collections import Counter

def materialize(workspace):
    p=Path(workspace)
    def write(name,obj):
        (p/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n')
    raw=(p/'captures.ndjson').read_bytes()
    attempts=[json.loads(line) for line in raw.splitlines() if line.strip()]
    with (p/'decisions.ndjson').open() as stream:
        decisions=stream.readlines()
    parsed=[json.loads(x) for x in decisions]
    deferred=json.loads((p/'deferred.json').read_text())
    selected={r['native_id'] for r in parsed}
    held={r['native_id'] for r in deferred}
    assert len(selected)==len(decisions) and len(held)==len(deferred)
    assert not selected&held and selected|held=={r['native_id'] for r in attempts}
    assert [r['native_id'] for r in attempts]==sorted({r['native_id'] for r in attempts})
    for i in range(0,len(decisions),48):
        (p/f'decisions-{i:04}.ndjson').write_text(''.join(decisions[i:i+48]))
    write('deferred-compact.json',[[r['native_id'],r['reason'],r['http_status'],r['evidence_detail']] for r in deferred])
    write('attempted-ids.json',[r['native_id'] for r in attempts])
    audit_path=p/'audit.json'
    audit=json.loads(audit_path.read_text())
    audit.update({'record_sha256':sha256(raw).hexdigest(),
                  'api_statuses':dict(Counter(str(r.get('http_status')) for r in attempts)),
                  'original_endpoint':'https://api.ulule.com/v1/projects/{native_id}',
                  'validation':'Manual scope disposition with exact original source witness, normalized identity join and no prior credit. Thin or uncertain rows held.',
                  'remaining_known_reviewed_id_difference':len(selected),
                  'newly_known_population':0})
    audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workspace',type=Path)
    materialize(parser.parse_args().workspace)
