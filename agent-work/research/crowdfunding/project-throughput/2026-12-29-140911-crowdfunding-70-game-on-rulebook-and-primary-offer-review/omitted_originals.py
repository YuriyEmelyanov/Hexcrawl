"""Reconcile two independently found original launches whose current pages show late pledge."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import re
from urllib.request import Request, urlopen
import base64
import gzip
import json

from lxml import html

root = Path(__file__).parent
before = root.parent / "batch128"
landing = "https://www.gameontabletop.com"
entries = [
    dict(native_id=2481, slug="parias", title="Parias", marker="zones découpées en hexagones",
         expected_start="2024-11-13T17:00:00+00:00", expected_total=535, original_funding_eur=110907, late_pledge_funding_eur=44558,
         scene="Survival RPG core. The guide moves a party across regional hexes, searches for resources and draws exploration events. The base rulebook and hex maps belong to the same campaign.",
         release_status="Rulebook and maps announced. No exact published regional rules excerpt verified in this pass.",
         release_url=None),
    dict(native_id=5691, slug="perils-princesses-vengeance-sucree", title="Périls & Princesses – Vengeance Sucrée",
         marker="un mini-donjon, en hexogones", expected_start="2025-10-06T16:00:00+00:00", expected_total=262, original_funding_eur=12333, late_pledge_funding_eur=5269,
         scene="Mixed standalone core and adventure rewards. Vengeance Sucrée provides a ready-made small outdoor forest hexcrawl with keyed locations and encounters. It is an adventure for Périls & Princesses.",
         release_status="Original English adventure published. The French publisher's sales page still displays a preorder label. Availability of the French campaign and counts by original-only phase are unresolved.",
         release_url="https://www.perilsandprincesses.com/adventures",
         localized_publisher_url="https://www.laloutreroliste.com/store/perils-princesses/499-vengeance-sucree-campagne-pour-perils-princesses.html",
         original_launch_announcement="https://www.laloutreroliste.com/category/jeux-de-role-indes/"),
]

def unpack(path):
    return gzip.decompress(base64.b64decode(path.read_bytes()))

def normalized_text(node):
    return " ".join(node.text_content().split())

def verify(item):
    ident = item["native_id"]
    url = f"{landing}/cf{ident}/{item['slug']}.html"
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=12) as res:
        data = res.read(5_000_000)
        assert res.status == 200 and res.geturl().split("?")[0] == url
    page = html.fromstring(data, parser=html.HTMLParser(encoding="UTF-8"))
    project, = page.xpath('//*[@id="project-page" and @data-id=$i]', i=str(ident))
    phase, = project.xpath(".//*[contains(concat(' ',normalize-space(@class),' '),' project-infos ')]/@class")
    assert phase.split()[-1] == "late-pledge" and project.get("data-state") == "closed"
    time = project.xpath("string(.//*[@id='start-time']/@data-time-utc0)")
    start = datetime(*(int(p) for p in time.split("|")), tzinfo=timezone.utc).isoformat()
    assert start == item["expected_start"] and "2020-01-19" < start < "2026-12-04"
    total = int(project.xpath("normalize-space(string(.//*[@id='project-backers']))").replace(",", "").replace(" ", ""))
    assert total == item["expected_total"]
    story, = project.xpath(".//*[@id='item-project']")
    paragraphs = [normalized_text(p) for p in story.xpath(".//p|.//li")]
    para = next(p for p in paragraphs if item["marker"] in p)
    funding, = project.xpath(".//*[contains(concat(' ',normalize-space(@class),' '),' project-block-infos ')]")
    funding_text = normalized_text(funding)
    money = r"([0-9][0-9 ,.]*?)\s*€"
    parts = re.search("Amount raised\\s*:\\s*" + money + r".*?Late Pledge\s*:\s*" + money, funding_text)
    assert parts and [int(re.sub(r"\D","",x)) for x in parts.groups()] == [
        item["original_funding_eur"], item["late_pledge_funding_eur"]
    ]
    campaign = {key: value for key, value in item.items() if not key.startswith("expected_")}
    return dict(campaign, platform="Game On Tabletop", source_url=url, launch_utc=start,
                verdict="included", original_and_late_pledge_count_displayed=total,
                original_only_gross=None, author_source_sha256=sha256(data).hexdigest(),
                author_locator=f"#item-project paragraph containing {item['marker']}",
                author_witness=para[:520], platform_outcome="funded_original_shown_on_current_late_pledge_page")

old_catalogue = json.loads(unpack(before / "catalogue-native-rows.json.gz.b64"))
old_known = [json.loads(row) for row in unpack(before / "population-additions.ndjson.gz.b64").splitlines()]
old_reviews = json.loads((before / "history-audit.json").read_text())["raw_credit_refs"]
ids = {r["native_id"] for r in entries}
assert len(ids) == len(entries)
assert not ids & {row["native_id"] for row in old_known}
assert not ids & {int(i) for i in old_reviews}
assert not ids & {int(row.get("native_id") or row["id"]) for row in old_catalogue}
with ThreadPoolExecutor(max_workers=2) as pool:
    records = list(pool.map(verify, entries))
(root / "decisions-omitted-originals.ndjson").write_text(
    "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in records)
)
(root / "population-update.json").write_text(json.dumps(dict(
    platform="Game On Tabletop", previous_minimum=608, new_minimum=610, new_known=len(records),
    prior_named_manifest="catalogue-native-rows.json.gz.b64 in preceding Game On catalogue checkpoint",
    launch_date_census_seed="2020-01-19T12:29:28Z",
    proof="Original campaign launch timestamps and original funding are preserved on the same native IDs currently displaying late pledge aggregate. Both began after the 2020 seed and are absent from its named supplements. One count per original, no separate late pledge launch.",
    identity_rows="decisions-omitted-originals.ndjson",
    by_year={"2024":1,"2025":1},
), ensure_ascii=False) + "\n")
