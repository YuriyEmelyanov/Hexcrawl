from collections import Counter
import json
from pathlib import Path

root = Path(__file__).parent
seen = set()
out = {}
for group, labels in (('previous', ['third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth','thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst','twentysecond','twentythird','twentyfourth','twentyfifth','twentysixth','twentyseventh','twentyeighth','twentyninth','thirtieth','thirtyfirst','thirtysecond','thirtythird','thirtyfourth','thirtyfifth','thirtysixth','thirtyseventh','thirtyeighth']), ('current',['thirtyninth'])):
    by_platform = Counter()
    parts = 0
    for label in labels:
        folder = root / ('readback-' + label)
        for ref in (folder / 'refs.tsv').read_text().splitlines():
            index,path,size,platform,*rest = ref.split('\t')
            rows = [json.loads(line) for line in (folder / (index + '.ndjson')).read_text().splitlines()]
            assert not size or len(rows) == int(size), (label,path,len(rows),size)
            for record in rows:
                native_id = record[0] if isinstance(record,list) else record['native_id']
                key = (platform,str(native_id))
                assert native_id and key not in seen, (label,path,key)
                seen.add(key)
            by_platform[platform] += len(rows)
            parts += 1
    out[group] = dict(count=sum(by_platform.values()), parts=parts, by_platform=dict(by_platform))
print(json.dumps(out))
