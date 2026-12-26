"""Preserve doubtful semantics and known alias-like cases outside reviewed totals."""
import json,re,sys
from pathlib import Path
src,hold_path=sys.argv[1:]
explicit={
"Kickstarter":{1701301169,582922433,725599785},
"Ulule":{59299,116014,79454,142736,102531,164702,60206,97758,35574},
}
doubt=re.compile(r"\b(?:roleplaying|role.playing|ludique|tabletop|gameplay|cross.media|augmented reality|virtual reality|escape room|cosplay|fantastique|rôliste)\b",re.I)
with Path(hold_path).open("w") as hold:
    for row in map(json.loads,Path(src).open()):
        if row["native_id"] in explicit[row["platform"]] or doubt.search(row["title"]+" "+row["pitch"]):
            print(json.dumps({**row,"status":"hold_mixed_offer_or_scope_uncertain"},ensure_ascii=False),file=hold)
        else:
            print(json.dumps(row,ensure_ascii=False))
