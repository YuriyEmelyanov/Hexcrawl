"""Find independent funded-offer and use-case evidence in original campaign text."""
from collections import Counter
import json
from pathlib import Path
import sys

import reconcile
from production_evidence import RISK, normalized, rx
from declared_offers import MIXED

# Every expression identifies an offered object instead of a generic genre or category.
FUNCTIONS = {
    "fitted_wearable": (
        r"compression socks?|running socks?|jogging shorts?|sports bras?|underwear|undergarments?|"
        r"swim ?trunks?|bikinis?|swimwear|insole[s]?|sandals?|joggers?|wrist straps?|cycling jerseys?",
        r"cotton|bamboo|fabric|fitting|sweat|moisture|foot|feet|running|shoe[s]?|swim\w*|strap[s]?|"
        r"absorb\w*|tension|nylon|seam\w*|sizes?|adjust\w*|pads?|water|compress\w*"),
    "pet_care_equipment": (
        r"dog leases?|dog leashes?|pet leashes?|dog beds?|cat litter boxes?|cat scratchers?|cat trees?|"
        r"cat litter|pet carriers?|pet salon|dog harness\w*|tortoise shell protect\w*|pet feeders?",
        r"fur|cat[s]?|dog[s]?|bird[s]?|tortoise[s]?|groom\w*|fold\w*|claw[s]?|collar[s]?|"
        r"leash\w*|wash\w*|carry\w*|paws?|anima\w*|scoop\w*|scratc\w*"),
    "fitted_vehicle_part": (
        r"(?:temporary|replacement|spare) (?:side )?windows? for cars?|windshield wiper[s]?|"
        r"car seat covers?|motorcycle seat[s]?|bicycle pedals?|bicycle lights?|brake levers?|bottle cage[s]?",
        r"windshield|windscreen|frame[s]?|car[s]?|bike[s]?|mount\w*|fitting|replacement|"
        r"pedal\w*|pedalling|cycle|cycling|plug[s]?|drive\w*|brake[s]?|seat[s]?|seating"),
    "grooming_or_cleaning_product": (
        r"beard oils?|beard balms?|shave soaps?|hair vacuums?|diapers?|nappies|toothpaste tablets?|"
        r"shaving brushes?|shampoo bars?|deodorants?|laundry sheets?|stain removers?",
        r"skin|hair|beard|oil[s]?|wax|wipe[s]?|clean\w*|tooth|teeth|bamb\w*|cloth|waste|"
        r"recycl\w*|bio\w*|soak\w*|wash\w*|rinse|leak\w*|natur\w*|scent\w*|provid\w*"),
    "instrument_or_maintenance_hardware": (
        r"laser measure[s]?|caliper[s]?|knurling straps?|titanium pry ?bars?|wire strippers?|"
        r"torque wrenches?|tire inflators?|blood pressure monitors?|kitchen scales?|speed testing systems?",
        r"mesur\w*|measur\w*|laser|titanium|alloy|inflate\w*|battery|tool[s]?|"
        r"load[s]?|tension|grip|align\w*|accur\w*|pocket|adjust\w*|timer|timing|track"),
    "software_for_named_real_use": (
        r"(?:mobile|phone|ios|android) apps?|online marketplaces?|browser extensions?",
        r"plant swapping|tax calculations?|payroll|budget tracking|packing lists?|"
        r"language translation|calorie tracking|car parking|restaurant reservations?|"
        r"video productions?|point of sale|home inventory|"
        r"customer relationship|scripture readings?|"
        r"locat\w* (?:chargers?|parking spaces?)|charg\w* electric vehicles?|"
        r"public transit timings?|online invoicing|invoic\w* clients?|sign language"),
    "fixed_exhibition_or_performance": (
        r"puppet festival[s]?|art installation[s]?|photo(?:graphy|graphic) exhibition[s]?|"
        r"comedy festivals?|music festival[s]?|fringe performances?|dance festival[s]?|"
        r"dance film[s]?|animated solo shorts?|music video[s]? documentary",
        r"screen\w*|record\w*|dance\w*|staging|films?|museums?|installation\w*|gallery|"
        r"tour\w*|photo\w*|show\w*|perform\w*|ticket[s]?|concert\w*|comedy"),
    "named_recorded_noninteractive_format": (
        r"webisodes?|(?:limited|serialized) podcast[s]?|audiobooks?|talk show[s]?|"
        r"radio documentary|weekly podcast[s]?|podcast interviews?",
        r"interview\w*|guest[s]?|listen\w*|hear\w*|audio|episode[s]?|"
        r"documenting|record\w*|releas\w*|drammat\w*|steam\w*|"
        r"narrat\w*|documentar\w*|\d+ (?:minute|min)"),
    "fixed_home_fixture": (
        r"shower curtains?|letter ?boxes?|patio heaters?|bean ?bags?|candle holders?|"
        r"scented candles?|coasters?|incense burners?|bamboo blinds?|curtain rods?|"
        r"door handles?|cabinet knobs?|kitchen faucet[s]?",
        r"light\w*|home[s]?|wall[s]?|room[s]?|glass|heat\w*|desks?|"
        r"pack[s]?|fabric|furniture|sizes?|colour[s]?|color[s]?|wood\w*|"
        r"restrain\w*|ceramic[s]?|wet|dry|metal|smell|scent|"
        r"drawers?|window[s]?|kit[s]?|candle[s]?|water|natural"),
}
RULES={name:tuple(map(rx,forms)) for name,forms in FUNCTIONS.items()}
NON_TARGET_MIX = rx(
    r"gaming|table games?|expansion pack[s]?|print and play|"
    r"rpgmaker|adventure[s]? across|rules? for|"
    r"worldbuilding|hex crawl|tabletop|"
    r"book and game|game and book|choose your own|"
    r"story games?|playmat|game board[s]?|board games?|puzzle games?"
)
SOFT = rx(r"such as|(?:just )?like|e\.g\.|for example|inspired by|(?:could|might) be")

def choose(row):
    title=normalized(row["title"])
    pitch=normalized(row["pitch"])
    if len(pitch.split())<6:
        return None,False
    variants=[normalized(value) for value in row.get("alternate_offer_texts") or [] if isinstance(value,str)]
    combined=" | ".join([title,pitch,*variants])
    if RISK.search(combined) or MIXED.search(combined) or NON_TARGET_MIX.search(combined):
        return None,True
    found=[]
    for rule,(offer,function) in RULES.items():
        in_title=offer.search(title)
        in_pitch=offer.search(pitch)
        if not (in_title or (in_pitch and not SOFT.search(pitch[max(0,in_pitch.start()-47):in_pitch.start()]))):
            continue
        body=pitch if in_pitch is None else pitch[:in_pitch.start()]+" "+pitch[in_pitch.end():]
        corroboration=function.search(body)
        if corroboration is None:
            continue
        found.append({"rule":"original_exact_function_"+rule,
                      "offer_witness":(in_title or in_pitch).group(),
                      "function_witness":corroboration.group()})
    return (found[0] if len(found)==1 else None),False

def main(repo, checkpoint, source, output):
    _, reviewed = reconcile.replay(repo,checkpoint)
    candidates={}
    protected=set()
    stats=Counter()
    for i,line in enumerate(source.open(),1):
        row=json.loads(line)
        key,url=reconcile.record_identity(row,source)
        stats["stocked_rows"]+=1
        if key in reviewed:
            stats["previously_reviewed_rows"]+=1
            continue
        evidence,risk=choose(row)
        if risk:
            protected.add(key)
            continue
        if evidence:
            old=candidates.get(key)
            if old and reconcile.route(key,old["canonical_url"])!=reconcile.route(key,url):
                protected.add(key)
            if not old or len(old["pitch"])<len(row["pitch"]):
                candidates[key]={**row,**evidence,"derived_source_row":i,
                                 "status":"excluded_explicit_non_target_offer"}
    stats["unreviewed_risk_native_ids"]=len(protected)
    stats["pending_matches_with_guard_conflict"]=len(candidates.keys() & protected)
    with (output/"original-function-candidates.ndjson").open("w") as out:
        for key,row in candidates.items():
            if key not in protected:
                stats[row["rule"]]+=1
                print(json.dumps(row,ensure_ascii=False),file=out)
    (output/"original-function-audit.json").write_text(json.dumps(stats,indent=2)+"\n")

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:]))
