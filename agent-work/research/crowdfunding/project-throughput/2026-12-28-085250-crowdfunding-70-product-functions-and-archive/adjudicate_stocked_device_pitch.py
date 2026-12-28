"""Use original title and functional pitch for named stock hardware before historical replay."""
from collections import Counter, defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from adjudicate_named_products import RULES, SUPPRESS
from adjudicate_retained_creator_stories import GAME, MIXED, TABLE, norm, words
from inventory_retained_creator_stories import known_inventory
from reconcile import replay
import gzip

CATEGORY = words(r"technology|design|fashion|crafts|food|photography|music")
FUNDED = words(r"introduc\w*|our new|our first|designed to|world.s first|pre[ -]order|"
               r"allows? (?:you|users) to|made (?:to|of|from|for)|"
               r"built (?:to|with|for)|manufactur\w*|lets? you|designed for|"
               r"the (?:first|only|latest|ultimate|best|lightest)|"
               r"combines?|provides?|developed for|(?:portable|compact|cordless|handheld|"
               r"wireless|electrified|smart|professional|custom|rechargeable) [a-z]+")
MIXING = words(r"second campaign|previous campaign|relaunch\w*|kickstart(?:er)? (?:previous|last)|"
               r"accessory line|plus an? (?:app|game)|"
               r"play board games|book and game|add.on game|gaming software")


def examine(row):
    title = norm(row.get("title"))
    pitch = norm(row.get("pitch"))
    if not (CATEGORY.search(norm(row.get("category"))) and len(pitch) >= 55):
        return None
    alternates = " ".join(norm(json.dumps(d,ensure_ascii=False)) for d in row.get("alternate_offer_texts", []))
    all_text = " ".join((title,pitch,norm(row.get("profile_blurb")),alternates))
    if TABLE.search(all_text) or SUPPRESS.search(all_text) or MIXED.search(all_text) or GAME.search(all_text) or MIXING.search(all_text):
        return False
    matches=[]
    for label, subject, operation, _ in RULES:
        if label in ("linear_performance_recording_tier","print_practical_instruction","named_clerical_software_workflow"):
            continue
        first = subject.search(title)
        second = subject.search(pitch)
        technical = operation.search(pitch)
        if not technical or not (first or second):
            continue
        if second and technical.start() < second.end() and second.start() < technical.end():
            technical = next((w for w in operation.finditer(pitch) if w.start() >= second.end() or w.end() <= second.start()),None)
        if not technical:
            continue
        if first:
            # A tightly named primary title and an independent physical feature
            # in the author's pitch can identify the object without verbal repetition.
            if first.start() > 70 or technical.group() in first.group() or not (second or FUNDED.search(pitch)):
                continue
        elif not (second.start() < 65 and FUNDED.search(pitch)):
            continue
        anchor=first or second
        matches.append((label, anchor.group(), second.group() if second else None, technical.group()))
    return matches[0] if len(matches)==1 else None


def main(repo, prev, source, output):
    _, reviewed = replay(repo, prev)
    with gzip.open(output/"legacy-credited-native.json.gz","rt") as s:
        reviewed_ids = {str(n) for n in json.load(s)}
    reviewed_ids.update(str(native) for platform,native in reviewed if platform=="Kickstarter")
    census = known_inventory(repo, prev)
    infos, paths = defaultdict(set), defaultdict(set)
    found, mixed = defaultdict(dict), set()
    for line_number, line in enumerate(source.open(),1):
        row=json.loads(line)
        native = str(row["native_id"])
        date = row.get("launch_utc") or ""
        if native in reviewed_ids or not "2010-01-01"<=date[:10]<"2026-12-04":
            continue
        address = urlsplit(row["canonical_url"])
        if address.hostname not in ("www.kickstarter.com","kickstarter.com") or not address.path.startswith("/projects/"):
            continue
        route = address.path.casefold().rstrip("/")
        infos[native].add((route,date))
        paths[route].add(native)
        detail = examine(row)
        if detail is False:
            mixed.add(native)
        if detail:
            found[native].setdefault(detail[0], (row, line_number, detail))
    counts = Counter()
    accepted = defaultdict(list)
    for native, results in found.items():
        identity = infos[native]
        if len(identity)!=1 or native in mixed or len(results)!=1:
            counts["mixed_or_identity_conflict"]+=1
            continue
        route, launched = next(iter(identity))
        if len(paths[route]) != 1 or native not in census.get(launched[:4],set()):
            counts["named_census_membership_or_route_conflict"]+=1
            continue
        row, line_number, (rule, title, promise, operation) = next(iter(results.values()))
        fields=("platform","native_id","title","launch_utc","canonical_url","category","source_capture",
                "source_line","source_row_in_line","original_row_collection")
        accepted[rule].append({**{k:row.get(k) for k in fields},
                            "rule":"stocked_named_product_fulfilment_"+rule,"verdict":"excluded",
                            "offer_title_witness":title,"creator_pitch_witness":promise,"creator_operation":operation,
                            "frame_row":line_number,"predecessor_frame_ref":
                             "agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json"})
    with (output/"original-stock-pitch-decisions.ndjson").open("w") as stream:
        for records in accepted.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(222)
    with source.open("rb") as stream:
        digest=file_digest(stream,"sha256").hexdigest()
    audit=dict(source_sha256=digest,scoped_unreviewed_native_ids=len(infos),provisional_before_guards=len(found),
               holds=dict(counts),decisions={k:len(v) for k,v in accepted.items()},
               samples={k:rng.sample(v,min(15,len(v))) for k,v in accepted.items()})
    (output/"original-stock-pitch-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
