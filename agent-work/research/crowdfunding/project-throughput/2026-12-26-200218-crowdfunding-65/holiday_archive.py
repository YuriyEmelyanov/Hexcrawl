"""Generate dated-disjoint BackerKit launch and review records from the native roster sample."""
import csv
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
event="https://www.backerkit.com/c/events/holiday-market-2026"
event_from="2026-11-18T18:00:00Z"
base="https://www.backerkit.com"
with (folder/"holiday-native.tsv").open() as source, (folder/"holiday-decisions.ndjson").open("w") as decisions:
    archive=[]
    for path,title,backers,end,status,rule in csv.reader(source,delimiter="\t"):
        native="/c/projects/"+path
        row=dict(platform="BackerKit",native_id=native,canonical_url=base+native,title=title,
                 id_kind="canonical native creator/project route",launch_utc_interval=[event_from,"2026-12-01T"+end+":00Z"],
                 status=status,rule=rule,event=event)
        if backers:
            row["gross_base_pledges"]=int(backers)
        if path.startswith(("25th-century-games/","twogether-studios/")):
            row["scope_source"]=base+native+"/add_ons_index"
        archive.append(row)
        if status!="hold":
            print(json.dumps(row,ensure_ascii=False),file=decisions)
    assert len({r["native_id"] for r in archive})==len(archive)
    out={"platform":"BackerKit","native_routes":archive,"new_known":len(archive),"previous_known":768653,
         "known":768653+len(archive),"previous_platform_known":551,"platform_known":551+len(archive),
         "scope":"Distinct native launch cards in the Thanksgiving–December window, separate from the January–February 2026 Pintopia minimum and the already counted Crumbling Keep native route. Project dates and campaign facts are taken from each public project card and confirmed operator event dates. Do not add the entire 217-project event to this proof."}
    (folder/"holiday-population.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
