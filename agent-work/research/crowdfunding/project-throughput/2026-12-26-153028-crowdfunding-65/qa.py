"""Conservative holds for conflicting, mixed, partial or ambiguous creator offers."""
import json,re,sys
holds={"Kickstarter":{1366006202,976919243,1325108903,414644612,1496188306,1524035623,1096865123,1207704173},
       "Ulule":{50291,185326,135915}}
scope=re.compile(r"\b(?:role.play|tabletop|world.building|fantasy|ludique|escape room|cosplay|cross.media|augmented reality|virtual reality|sponsor our team|not streetwear)\b",re.I)
with open(sys.argv[2],"w") as out:
    for row in map(json.loads,open(sys.argv[1])):
        text=row["title"]+" "+row["pitch"]
        if row["native_id"] in holds[row["platform"]] or scope.search(text):
            print(json.dumps({**row,"status":"hold_mixed_offer_or_scope_uncertain"},ensure_ascii=False),file=out)
        else:
            print(json.dumps(row,ensure_ascii=False))
