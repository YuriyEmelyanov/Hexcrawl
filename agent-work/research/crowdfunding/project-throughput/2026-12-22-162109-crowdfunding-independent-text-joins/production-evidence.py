"""Find creator-stated production formats and corroborating details in open launches."""
import csv
import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from datetime import datetime, timezone

root=Path(__file__).parent
work=root.parent
sys.path.insert(0,str(work/"0819-planeta"))
from review_feb2026_native_snapshot import HOLD,RPG,original_rows
from review_csv import MIXED_BUNDLE
from review_creator_offer_v5 import HOLD_PROJECT
from review_creator_offer_v6 import GUARDS
from review_join import normalize
from review_new_native_snapshots import load_registry
from open_archive_evidence import open_archive

rules=[
("fixed_print_comic",("comics","publishing/","art/"),
 r"\b(?:comic book|graphic novel|webcomic|manga(?: volume)?|illustrated comic|graphic memoir|comic anthology|bandes? dessinées?|bande dessinée|Novela Gráfica)\b",
 r"\b(?:full[- ]colou?r|black[- ]and[- ]white|\d+[- ]page[s]?|issue\s*#?\s*\d+|volume\s*#?\s*\d+|trade paperback|comic series|chapters? [0-9]|printed (?:comic|edition)|cover art|written and illustrated|tells the story of|signed cop(?:y|ies)|variant cover|inked|lettered|comic strips?|fictional story|pages of)\b"),
("authored_picture_or_reference_book",("publishing/","art/","photography/","food/"),
 r"\b(?:children[’']?s (?:picture )?book|picture book|photo book|photobook|family cookbook|poetry collection|collection of poems|book of poems|book of photographs|photography book|illustrated memoir|recipe book|cookbook)\b",
 r"\b(?:illustrat\w*|[0-9]{2,3} pages|recipes?|photograph\w*|poems?|children aged|bedtime (?:story|stories)|read aloud|print run|hardcover|paperback|follows (?:a |an |the )|tells? the story|based on my|literacy|full[- ]colou?r|learn(?:ing)? to read)\b"),
("recorded_music_release",("music/","music"),
 r"\b(?:studio album|full[- ]length album|new album|first album|second album|debut album|solo album|vinyl album|double album|first EP|debut EP|new EP|[0-9]+[- ]track (?:album|record|EP)|music video)\b",
 r"\b(?:original songs?|record(?:ed|ing) (?:in|at|our|my|the)|recording studio|studio time|studio costs|mix(?:ing|ed)|master(?:ing|ed)|our band|musicians?|music video|via (?:vinyl|CD|streaming)|on (?:vinyl|CD|cassette)|instrumental|[0-9]+ (?:original )?(?:songs|tracks)|vocal|orchestra|sound engineer|acoustic|singer[- ]songwriter)\b"),
("documented_film_or_stage_production",("film & video","theater","dance"),
 r"\b(?:feature[- ](?:length[- ])?film|short film|independent film|documentary film|documentary short|narrative film|short documentary|stage play|stage production|dance performance|puppet show|cortometraje|court[- ]métrage|Kurzfilm)\b",
 r"\b(?:\d+[- ]minute|filmmaker|cast and crew|production team|post[- ]production|film festival|shooting|cinematograph\w*|directed by|written by|starring|set in|follows? (?:a|an|the|our|my) |story (?:of|about)|a film about|theatrical|screen(?:ing|play)|stage lighting|rehearsal|película|tournage|Dreharbeiten)\b"),
("ordinary_product_named_and_specified",("design/","technology/","crafts/","fashion/","art/","food/"),
 r"\b(?:enamel pins?|keychains?|wrist ?watch|handbags?|wallets?|dog collars?|headphones?|earbuds?|desk lamp|phone stand|charging station|power bank|bicycle pump|door lock|pour[- ]over coffee|tote bags?|wall clock|bracelets?|necklaces?|coffee grinder|camera tripod|laptop sleeve|cooking pan|cutting board|bike lights?|mechanical keyboards?|tea infuser|pencil cases?)\b",
 r"\b(?:engraved|anodi[sz]ed|machined|stainless steel|solid brass|adjustable straps?|handmade|handcrafted|UV printed|laser[- ]cut|recycled cotton|USB[- ]C|\d+\s*(?:mAh|watts|lumens)|Bluetooth|wrist strap|genuine leather|sapphire glass|ceramic movement|soft enamel|hard enamel|rubber backing|zipped|water[- ]resistant|\d+\s*mm|food[- ]safe|insulated)\b"),
("named_selected_noninteractive_format",("journalism/","publishing/","photography/","food/","art/"),
 r"\b(?:cookbook|podcast series|monthly magazine|print magazine|literary journal|photo exhibition|photography exhibition|portrait exhibition|museum exhibition|art exhibition|food truck|coffee shop|community bakery|coffee roastery|local bakery|farmers? market)\b",
 r"\b(?:interviews?|recipes?|episodes?|readers?|monthly issues?|full[- ]color|print edition|gallery|portraits?|food (?:service|menu)|roast(?:ed|ing) beans|bread|pastries|brick[- ]and[- ]mortar|opening (?:our|a|the|a new))\b"),
]
rules=[(n,c,re.compile(a,re.I),re.compile(b,re.I)) for n,c,a,b in rules]
hold=re.compile(r"\b(?:games?|character sheets?|interactive|role[- ]playing|sourcebook|bonus content|starting adventure|hexes?|hex[- ]|map files?|miniatures?|companion guide|cross[- ]media|separate add[- ]on|zine|mapmaking|table ?top|terrain|player handouts?)\b",re.I)
def rule(title,pitch,category):
    if len(pitch)<29 or not category:return None
    joined=title+" "+pitch
    if any(x.search(joined) for x in (HOLD,RPG,HOLD_PROJECT,MIXED_BUNDLE,hold,*GUARDS)):return None
    for name,prefix,expr,spec in rules:
        if not category.startswith(prefix):continue
        found=expr.search(pitch)
        if found and (detail:=spec.search(pitch[:found.start()]+" "+pitch[found.end():])):
            return "E:creator_explicit_"+name, f"The creator identifies the funded offer as {found.group()!r} and specifies {detail.group()!r}."
    return None

def main():
    known,_=load_registry([root/x for x in ("verified-1323-baseline-ids.json","../1123/final-run-ids-2847.json","../1123/new-ks-known.json","../0819-planeta/0924-csv-exclude-ids.json","../0924-bulk/active-run-closed.json")])
    known.update(x["native_id"] for x in json.load(open(root/"queue-1518-finaldraft.json")) if x["platform"]=="Kickstarter")
    hits={};audit={};counts=Counter()
    for cohort,r in open_archive():
        k,title,ts,pitch,cat,slug,outcome,early,native,*_=r
        if k in known:continue
        counts["joined_historical"]+=1
        z=rule(title,pitch,cat)
        if not z:continue
        ts=datetime.fromtimestamp(ts,timezone.utc); yr=ts.year
        if not (2010<=yr<=2018):continue
        source=("https://github.com/gdesmaziers/KickStarterPrediction/blob/526bbf93f40aaf0f85a557c1ed9ce124934219c9/data/kickstarter.csv" if cohort=="train" else "https://github.com/sarchak/MachineLearningNotebooks/blob/c93a837fd04a1ae25d2b4462367fcf7f0bacd065/dataset/kickstarter/test.csv")
        hits[k]=dict(platform="Kickstarter",native_id=k,title=title,launch_year=yr,launch_utc=ts.isoformat().replace("+00:00","Z"),source_url=f"{source}#L{early}",native_evidence_url=f"https://github.com/ayoubabozer/kickstarter/blob/d3008dbeab1ab9e62b84d8e7089bb51b0b14d202/ks-projects-201801.csv#L{native}",archived_category=cat,outcome_as_reported=outcome,status=z[0],basis=z[1])
        audit[k]=pitch
    result=dict(rows=list(hits.values()),audit=audit,counts=counts)
    (root/"1621-historical-production.json").write_text(json.dumps(result,ensure_ascii=False))
    open_ids=set()
    for f in (root/"feb-complete-queue").glob("pending-*.json.gz"):
        open_ids.update(x[0] for x in json.load(gzip.open(f,"rt")) if x[-1]=="unresolved_requires_clearer_product_evidence")
    for f in ("after_february_snapshot","historical_overlap"):
        open_ids.update(x[0] for x in json.load(open(root/"dec2026-snapshot"/(f+".json")))["pending"] if x[-1]=="independent_funded_product_unresolved")
    open_ids -= known|hits.keys()
    raw_meta=json.load(open(root/"feb-complete-queue/summary.json"))["verified_shards"]
    dec_source="https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2026-12-14T09_30_40_630Z.zip"
    versions=defaultdict(list)
    for group,inputs in (("february",[root/n for n in raw_meta]),("december",sorted((root/"dec2026-snapshot").glob("Kickstarter*.csv")))):
        for k,title,dt,cat,outcome,url,pitch,src,line in original_rows({},inputs,counts):
            if k in open_ids:versions[k].append((title,dt,cat,outcome,url,pitch,src,line,group))
    hits={};audit={}
    for k,data in versions.items():
        if len({(normalize(t),dt,u) for t,dt,c,o,u,p,s,l,g in data})!=1:continue
        rr=[(rule(t,p,c),v) for v in data for t,dt,c,o,u,p,s,l,g in [v]]
        if any((not z) and any(x.search(v[0]+" "+v[5]) for x in (hold,RPG,HOLD,HOLD_PROJECT,MIXED_BUNDLE,*GUARDS)) for z,v in rr):continue
        for z,v in rr:
            if not z:continue
            t,dt,c,o,u,p,s,l,g=v
            row=dict(platform="Kickstarter",native_id=k,title=t,launch_year=dt.year,launch_utc=dt.isoformat().replace("+00:00","Z"),canonical_url=u,source_url=dec_source if g=="december" else f"{s}#L{l}",source_locator={"physical_csv_line":l,"archive_member":s.rsplit("/",1)[-1]},archived_category=c,outcome_as_reported=o,status=z[0],basis=z[1])
            hits[k]=row;audit[k]=p
            break
    (root/"1621-native-production.json").write_text(json.dumps(dict(rows=list(hits.values()),audit=audit,counts=dict(counts,joined_native=len(versions))),ensure_ascii=False))
    print(len(result["rows"]),len(hits),counts)
if __name__=="__main__":
    csv.field_size_limit(3<<20)
    main()
