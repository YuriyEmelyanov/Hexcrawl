"""Verify first-party Gamefound launch keys and screen creator pitch text in archived cards."""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen
import gzip
import json
import re
import sys

from lxml import html

root = Path(__file__).parent / "gamefound"
project_prefix = re.compile(r"^/(?:[a-z]{2}/)?projects/([^/]+)/([^/?#]+)/*$", re.I)
possible_rpg = re.compile(
    r"(?i)\b(?:tt?rpg|rpg\w*|role[\s-]*play\w*|dungeons?\s*(?:&|and)\s*dragons?|D\s*&\s*D|"
    r"5e|d20|OSR|rollenspiel|jeux?\s+de\s+r[oô]le|game\s+master|sandbox|"
    r"wilderness|map\w*|hex\w*|overland|world.build\w*|regional|"
    r"campaign\s+(?:setting|book|adventure|sourcebook|rules)|zine\w*|sourcebook|"
    r"terrain\w*|tabletop\s+supplement|adventure\s+(?:path|book|module)|"
    r"exploration\s+(?:system|guide|manual))\b"
)
board = re.compile(r"(?i)\b(?:strategy\s+board\s+game|board\s+game|card\s+(?:and\s+dice\s+)?game|"
                   r"worker\s+placement\s+game|deck[\s-]*building\s+game|trading\s+card\s+game|"
                   r"cooperative\s+deduction\s+game|competitive\s+trivia\s+game)\b")
mechanical = re.compile(r"(?i)\b(?:rounds?|turns?|collect\w*|scor\w*|points|draft\w*|"
                        r"deck\w*|resource\w*|trick.taking|worker.placement|"
                        r"playing cards|card\s+sets?|victory|puzzles?|game\s+for\s+[1-9]|"
                        r"[1-9](?:\s*[-–]\s*[1-9])?\s+players|cooperative|competitive|"
                        r"co.operativ\w*|deduction)\b")
mixed = re.compile(r"(?i)\b(?:deluxe\s+bundle|bonus\s+(?:adventure|book|rules)|"
                   r"(?:adventure|storytelling|narrative)\s+campaign|"
                   r"companion\s+(?:book|adventure)|explor\w*|companion\s+rpg)\b")
accessory = re.compile(r"(?i)\b(?:card\s+(?:sleeves?|binders?|storage boxes?)|"
                       r"board\s*game\s+(?:insert|organizer|storage|transport|shelf)|"
                       r"acrylic\s+display\s+case)\b")
scale_only = re.compile(r"(?i)\b(?:25|28|30|32)\s*mm\b.{0,30}\bsquare\s+grid\b")
regional_or_companion = re.compile(
    r"(?i)\b(?:hex(?:[\s-]?(?:crawl|grid|map|tiles?|es))|regional|overland|world.build\w*|"
    r"map\s+creation|sandbox|sourcebook|campaign\s+(?:scenario|setting|module|rules)|"
    r"role.playing\s+rules|companion\s+(?:book|rules)|ruleset)\b"
)
hobby_supply = re.compile(r"(?i)\b(?:hobby\s+paint|acrylic\s+paint\s+set|miniature\s+paints?)\b")
paint_features = re.compile(r"(?i)\b(?:colou?rs?|pigments?|metallics|sprays|fine\s+brushes)\b")
fields = ("projectID", "projectName", "name", "campaignStart", "campaignEnd", "campaignOutcome",
          "status", "originalType", "type", "phase", "version", "shortDescription")


def canonical(url):
    p = urlsplit(url or "")
    if p.hostname and p.hostname.casefold() not in {"gamefound.com", "www.gamefound.com"}:
        return None
    m = project_prefix.fullmatch(unquote(p.path))
    return "/projects/" + "/".join(m.groups()).casefold() if m else None


def interested_routes():
    return {link for pages in json.loads((root / "tta-routes.json").read_text()).values()
            for link in pages["routes"]}


def archive_jobs():
    by_route = defaultdict(list)
    declared = interested_routes()
    for file in sorted(root.glob("CC-MAIN-*.json.gz")):
        with gzip.open(file, "rt") as s:
            data = json.load(s)
        for r in data.get("capture_urls", []):
            route = canonical(r["url"])
            if route in declared and r.get("status") == "200" and int(r["length"]) < 850000:
                by_route[route].append(r)
    return sorted(((key, sorted(rows, key=lambda x: x["timestamp"], reverse=True))
                   for key, rows in by_route.items()),
                   key=lambda row: sha256(row[0].encode()).hexdigest())


def get_range(q):
    start, length = int(q["offset"]), int(q["length"])
    url = "https://data.commoncrawl.org/" + q["filename"]
    req = Request(url, headers={"Range": f"bytes={start}-{start+length-1}",
                                "Accept-Encoding": "identity"})
    with urlopen(req, timeout=16) as response:
        if response.status != 206 or not response.headers.get("Content-Range", "").startswith(
                f"bytes {start}-{start+length-1}/"):
            raise ValueError(f"Unexpected public archive range HTTP {response.status}")
        compressed = response.read(length+1)
    if len(compressed) != length:
        raise ValueError("Public WARC range length mismatch")
    return gzip.decompress(compressed)


def pick_project(page):
    decoder = json.JSONDecoder()
    values = {}
    for script in page.xpath("//script/text()"):
        if "projectID" not in script or "campaignStart" not in script:
            continue
        for match in re.finditer(r'"project":\s*(\{)', script):
            try:
                value = decoder.raw_decode(script[match.start(1):])[0]
            except ValueError:
                continue
            if type(value.get("projectID")) is int and "campaignStart" in value and "originalType" in value:
                values[value["projectID"]] = {k: value[k] for k in fields if k in value}
    return next(iter(values.values())) if len(values) == 1 else None


def classify(project, detail=""):
    title = project.get("name") or project.get("projectName") or ""
    desc = project.get("shortDescription") or ""
    s = title + " " + desc + " " + detail
    if len(desc.strip()) < 36:
        return "U:description_insufficient", []
    if not regional_or_companion.search(s):
        if (p := hobby_supply.search(desc)) and (feature := paint_features.search(desc)):
            return "W:hobby_paint_only", [p.group(), feature.group()]
        if "modular terrain" in title.casefold() and (scale := scale_only.search(desc)):
            return "W:local_square_grid_terrain", [scale.group()]
    if possible_rpg.search(s) or mixed.search(s):
        return "U:possible_regional_rpg_or_mixed_product", []
    if product := board.search(desc):
        if mechanic := mechanical.search(desc):
            return "W:explicit_board_or_card_format", [product.group(), mechanic.group()]
        if product.start() < 36 and not re.search(r"(?i)\b(?:accessories|inspired by|based on a|like a|enthusiasts)\b", desc):
            return "W:unambiguous_opening_product_format", [product.group()]
    if (a := accessory.search(desc)) and accessory.search(title):
        return "W:explicit_unrelated_accessory", [a.group()]
    return "U:unestablished_affirmative_campaign_type", []


def review(pair):
    key, captures = pair
    outcomes = []
    for q in captures[:3]:
        r = {"native_route": key, "capture": q}
        try:
            raw = get_range(q)
            body = raw.split(b"\r\n\r\n", 2)[-1]
            if body.startswith(b"\x1f\x8b"):
                body = gzip.decompress(body)
            page = html.fromstring(body)
            primary = page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath(
                "string(//meta[@property='og:url']/@content)")
            if primary and canonical(primary) != key:
                r["status"] = "U:canonical_mismatch"
                outcomes.append(r)
                continue
            project = pick_project(page)
            if not project:
                r["status"] = "U:missing_project_metadata"
                outcomes.append(r)
                continue
            r.update(project=project, source_sha256=sha256(raw).hexdigest(),
                     verified_first_party_route=canonical(primary) if primary else key)
            if project["originalType"] != 1:
                r["status"] = "U:linked_non_original_phase"
                outcomes.append(r)
                continue
            if not project["campaignStart"]:
                r["status"] = "U:no_dated_original_crowdfunding"
                outcomes.append(r)
                continue
            launch = datetime.fromisoformat(project["campaignStart"].replace("Z", "+00:00"))
            capture = datetime.strptime(q["timestamp"], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
            cutoff = datetime(2026, 12, 4, tzinfo=timezone.utc)
            if launch.tzinfo is None or launch.year < 2024 or launch >= cutoff or launch > capture:
                r["status"] = "U:outside_dates_or_before_actual_start"
                outcomes.append(r)
                continue
            if not isinstance(project.get("phase"), int) or project["phase"] < 10:
                r["status"] = "U:prelaunch_only"
                outcomes.append(r)
                continue
            r["launch_year"] = launch.astimezone(timezone.utc).year
            r["native_id"] = project["projectID"]
            detail = " ".join(page.xpath(
                '//*[contains(concat(" ", normalize-space(@class), " "), " gfu-project-description ")]'
                '//text()[not(ancestor::script) and not(ancestor::style)]'))
            r["creator_text_detail_length"] = len(detail)
            r["status"], r["evidence_fragments"] = classify(project, detail)
            return r
        except Exception as e:
            r.update(status="U:transport_or_parse_failure", observed_error=str(e))
            outcomes.append(r)
    if outcomes:
        best = next((r for r in outcomes if "project" in r), outcomes[0])
        best["attempts"] = [{k: r[k] for k in ("status", "capture", "observed_error") if k in r}
                            for r in outcomes]
        return best
    return {"native_route": key, "status": "U:no_capture"}


def main(basename, limit):
    files = sorted(root.glob("review-*.jsonl"))
    seen = {json.loads(line)["native_route"] for f in files for line in f.open()}
    jobs = [pair for pair in archive_jobs() if pair[0] not in seen]
    print("available exact route joins", len(jobs), "prior attempted", len(seen), flush=True)
    with (root / f"review-{basename}.jsonl").open("x") as stream, ThreadPoolExecutor(max_workers=5) as pool:
        for index, future in enumerate(as_completed([pool.submit(review, pair) for pair in jobs[:limit]]), 1):
            stream.write(json.dumps(future.result(), ensure_ascii=False) + "\n")
            stream.flush()
            if index % 20 == 0:
                print("attempted", index, flush=True)


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]))
