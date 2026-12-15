"""Reviewed exceptions to archived A/B tests. One independent record per fact."""
import json
from pathlib import Path
from hashlib import sha256

def apply(rows, root, release):
    by_id={r['fact']:r for r in rows}
    for path in sorted((root/'reviews').glob('*.json')):
        d=json.loads(path.read_text())
        r=by_id.pop(d['fact'])
        if d['release']!=release or d['status'] not in ('pass','fail','unknown'):
            raise ValueError(path)
        for key in ('expected','observed','reviewer','source','assertion'):
            if not d[key].strip(): raise ValueError((path,key))
        source=(root/d['source']).resolve()
        if (not source.is_relative_to(root.resolve()) or source==path.resolve()
            or source.name in ('result.md','snapshot.json','checks.md')
            or sha256(source.read_bytes()).hexdigest()!=d['sha256']
            or d['assertion'] not in source.read_text().splitlines()):
            raise ValueError(path)
        for key in ('test','tests','lines'):r.pop(key,None)
        r.update(value={'pass':1,'fail':0,'unknown':None}[d['status']],
                 evidence=str(path.relative_to(root)),reason=d['observed'])
