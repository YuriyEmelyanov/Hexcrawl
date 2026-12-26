"""Reconcile native Gamefound archival leads through its public campaign endpoint."""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
root = Path(sys.argv[1])
source = next(root.glob("*archive-b/gamefound-pass-all-withheld.json.gz"))
with gzip.open(source, "rt") as file:
    rows = json.load(file)
selected = [
    row for row in rows
    if row["status"] in {
        "U:unestablished_affirmative_campaign_type",
        "U:no_dated_original_crowdfunding",
        "U:possible_regional_rpg_or_mixed_product",
    } and (row.get("project") or {}).get("projectID") and row["native_route"]
]
def fetch(row):
    native = row["project"]["projectID"]
    route = row["native_route"]
    endpoint = "https://gamefound.com/api/public/projects/getCrowdfundingProject?" + urlencode({"urlName": route.rsplit("/", 1)[-1]})
    result = {"platform": "Gamefound", "native_id": native, "native_route": route, "endpoint": endpoint, "archive_status": row["status"]}
    try:
        req = Request(endpoint, headers={"Accept": "application/json", "User-Agent":"Research browser"})
        with urlopen(req, timeout=12) as response:
            result["http_status"] = response.status
            data = json.loads(response.read(65536))
            api_route = urlsplit(data.get("projectHomeUrl", "")).path.rstrip("/")
            image_parts = urlsplit(data.get("projectImageUrl", "")).path.split("/")
            result["native_identity_match"] = (api_route == route and len(image_parts) > 4 and image_parts[3] == str(native))
            result["api"] = {key: data.get(key) for key in [
                "projectHomeUrl","projectName","projectType","campaignStartDate","campaignEndDate","projectImageUrl","shortDescription","backerCount","fundsGathered","campaignGoal","rewardCount"
            ]}
    except HTTPError as exc:
        result["http_status"] = exc.code
        result["observed_error"] = str(exc)
    except (TimeoutError, URLError, ValueError) as exc:
        result["observed_error"] = str(exc)
    return result
with ThreadPoolExecutor(max_workers=8) as executor:
    for row in executor.map(fetch, selected):
        print(json.dumps(row,ensure_ascii=False),flush=True)
