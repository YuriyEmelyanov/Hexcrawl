"""Preserve only source evidence that survives judgement on mention vs funded object."""
import json,re,sys
from pathlib import Path
w=Path(sys.argv[1])
refine=re.compile(r"\b(?:vol(?:ume)?\.?\s+(?:one|two|three|\d+)|(?:part|phase|chapter|season)\s+(?:one|two|three|\d+)|third book|re.boot|post.apocalyp\w*|film about making a game|just launched the\s*[\"“”]+\s*$|app for (?:gamers|tabletop)|new edition|use our platform|funds for another project)\b",re.I)
strong_publication=re.compile(r"\b(?:for (?:children|kids|teenagers|women|mothers|beginners)|memoir|rhym\w+|picture book|poems|poetry|nonfiction|biography|novel|fiction|photograph\w+|illustrat\w+|pictur\w+|literar\w+|first.person|recounts?|tells?|account|education\w*|manual (?:of|for)|cook\w*|recipes|testimon\w*|journalism|articles|magazine|periodical|reportage|livre illustré|roman policier|roman historique)\b",re.I)
with (w/"category-provisional.ndjson").open() as f, (w/"kickstarter-category-decisions.ndjson").open("w") as a, (w/"kickstarter-category-holds.ndjson").open("w") as h:
    for r in map(json.loads,f):
        t,p=r["title"],r["pitch"]
        if refine.search(t+" "+p) or r["rule"]=="publication" and not strong_publication.search(t+" "+p):
            r.update(status="withheld",reason="A bare format label or a version/promotion mention does not establish a distinct concrete launch scope.")
            print(json.dumps(r,ensure_ascii=False),file=h)
        else:
            print(json.dumps(r,ensure_ascii=False),file=a)
