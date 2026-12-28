"""Reproduce the Bitter Reach reward-tier counts from the exact archived original."""
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

from lxml import html

from recover_bulk_captures import original_project, read_range, safe_route


def read_original_project(source, expected_id):
    start, size = int(source["offset"]), int(source["length"])
    archive_bytes, _ = read_range(source["source_url"], start, start + size - 1)
    headers, response = gzip.decompress(archive_bytes).split(b"\r\n\r\n", 1)
    warc = {}
    for header in headers.splitlines()[1:]:
        key, value = header.decode().split(":", 1)
        warc[key.lower()] = value.strip()
    assert warc["warc-record-id"] == source["warc_record_id"]
    assert safe_route(warc["warc-target-uri"].strip("<>")) == safe_route(source["canonical_url"])
    _, _, document = response[:int(warc["content-length"])].partition(b"\r\n\r\n")
    if document.startswith(b"\x1f\x8b"):
        document = gzip.decompress(document)
    assert sha256(document).hexdigest() == source["source_sha256"]
    project, witness = original_project(document, html.fromstring(document))
    if "native_id_and_date_witness" in source:
        assert witness == source["native_id_and_date_witness"]
    assert project["id"] == expected_id
    launch = datetime.fromtimestamp(project["launched_at"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    assert launch == source["launch_utc"]
    captured = datetime.strptime(source["timestamp"], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
    assert captured.timestamp() > project["deadline"]
    return project


def verify(evidence_path):
    evidence = json.loads(evidence_path.read_text())
    source = {
        **evidence["archived_metadata_locator"],
        "canonical_url": evidence["canonical_url"], "launch_utc": evidence["launch_utc"],
    }
    project = read_original_project(source, evidence["native_id"])
    assert project["state"] == evidence["final_campaign_state"] == "successful"
    assert project["backers_count"] == evidence["gross_campaign_sponsorships"]
    assert project["pledged"] == evidence["pledged_SEK"] and project["currency"] == "SEK"
    archived_tiers = {reward["id"]: reward for reward in project["rewards"] if reward["id"]}
    used_tiers = set()
    sums = {}
    for name, group in evidence["conditional_counts_by_pledge_reward"].items():
        pledges = []
        for tier in group["tiers"]:
            tier_id = tier["id"]
            assert tier_id not in used_tiers
            reward = archived_tiers[tier_id]
            assert reward["title"] == tier["title"]
            assert reward["backers_count"] == tier["backers"]
            used_tiers.add(tier_id)
            pledges.append(reward["backers_count"])
        sums[name] = sum(pledges)
        assert sums[name] == group["count"]
    assert used_tiers == set(archived_tiers)
    known = sum(sums.values())
    physical = (sums["print_bitter_reach_book_plus_unlocked_physical_rewards"]
                + sums["retailer_bitter_reach_books_plus_unlocked_physical_rewards"])
    with_book = physical + sums["digital_bitter_reach_book"]
    assert known == evidence["gross_pledges_with_identified_tier"]
    assert physical == evidence["gross_pledges_with_named_physical_book_and_unlocked_physical_rewards"]
    assert with_book == evidence["gross_pledges_with_named_bitter_reach_book_reward"]
    assert project["backers_count"] - known == evidence["gross_pledges_with_unknown_or_unattributed_tier"]
    return {"native_id": project["id"], "capture": source["timestamp"], "gross": project["backers_count"],
            "with_book": with_book, "physical": physical, "unattributed": project["backers_count"] - known}


def verify_followups(evidence_path):
    evidence = json.loads(evidence_path.read_text())
    summary = {}
    for native_id, case in evidence.items():
        project = read_original_project(case["archive"], int(native_id))
        assert project["state"] == case["outcome"] == "successful"
        assert project["backers_count"] == case["gross_campaign_sponsorships"]
        assert project["pledged"] == case["funding_amount"] and project["currency"] == case["currency"]
        observed_tiers = {reward["id"]: reward for reward in project["rewards"] if reward["id"]}
        known = 0
        assert set(observed_tiers) == {row["id"] for row in case["reward_tiers"]}
        for tier in case["reward_tiers"]:
            assert all(value == observed_tiers[tier["id"]][name] for name, value in tier.items())
            known += tier["backers_count"]
        pledged = sum(observed_tiers[n]["backers_count"] for n in case["explicit_product_tiers"])
        assert pledged == case["min_pledges"]
        assert known == case["known_bucket_total"]
        assert project["backers_count"] - known == case["unattributed_gross"]
        if "regional_stretch_goal_amount" in case:
            assert project["pledged"] < case["regional_stretch_goal_amount"]
            assert case["regional_stretch_goal_state"] == "not_reached"
        summary[native_id] = {"gross": project["backers_count"], "with_explicit_product": pledged}
    return summary


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1]))))
    if len(sys.argv) > 2:
        print(json.dumps(verify_followups(Path(sys.argv[2]))))
