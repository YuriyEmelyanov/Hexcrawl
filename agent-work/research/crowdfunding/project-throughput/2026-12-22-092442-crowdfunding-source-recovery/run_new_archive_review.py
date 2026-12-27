"""Select original archive rows still undecided after the previous run."""
import importlib
import sys
import json
import gzip
from collections import Counter
from pathlib import Path
import review_join

p = Path(__file__).parent
rule = importlib.import_module(sys.argv[1])
review_join.exclusion = rule.exclusion
known = set(json.loads((p/'open-pass-final-reviewed.json').read_text()))
legacy = review_join.read_json(p.parent/'dedup-source/x4.json')
native = "https://github.com/ayoubabozer/kickstarter/blob/d3008dbeab1ab9e62b84d8e7089bb51b0b14d202/ks-projects-201801.csv"
for label,span,pitch in (
    ("train","early","https://github.com/gdesmaziers/KickStarterPrediction/blob/526bbf93f40aaf0f85a557c1ed9ce124934219c9/data/kickstarter.csv"),
    ("test","mid","https://github.com/sarchak/MachineLearningNotebooks/blob/c93a837fd04a1ae25d2b4462367fcf7f0bacd065/dataset/kickstarter/test.csv"),
):
    pending = {r[0] for r in json.load(gzip.open(p/f"kickstarter-{span}-competition-native-joined.json.gz","rt"))["rows"]}
    rows = [r for f in p.glob(f"mouille-joined-{label}-*.json") for r in review_join.read_json(f) if r[0] in pending and r[0] not in known]
    verdicts,rest,counts = review_join.review_joined(rows,known,legacy,pitch,native)
    known.update(v["native_id"] for v in verdicts)
    (p/f"{sys.argv[1]}-{label}.json").write_text(json.dumps(verdicts, ensure_ascii=False))
    reduced={r[0]:r[3] for r in rows}
    print(label,len(rest),counts,Counter(v["status"] for v in verdicts))
    for v in verdicts[:10]: print(v["native_id"],v["title"],v["basis"],reduced[v["native_id"]][:170])
