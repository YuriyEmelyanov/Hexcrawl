"""Generate individual BackerKit event verdicts from source-checked offers."""
from datetime import datetime
import json
from pathlib import Path
import sys

directory = Path(sys.argv[1])
confirmed = {row["url"]: row for row in json.loads((directory / "pintopia-offer-evidence.json").read_text())}
with (directory / "pintopia-novel.ndjson").open() as source:
    for row in map(json.loads, source):
        url = row["source_url"]
        fact = confirmed[url]
        finished = datetime.strptime(fact["end"], "%b %d, %Y at %I:%M%p UTC")
        year = int(row["event"][-4:])
        assert finished.year == year and finished.day == {2025:13,2026:12}[year]
        print(json.dumps({
            "platform":"BackerKit","native_id":row["native_id"],"canonical_url":url,
            "status":"excluded_explicit_non_target_offer","rule":"Campaign offers "+fact["offer"]+".",
            "scope_locator":fact["locators"],"title":row["primary_title"].removesuffix(" - BackerKit"),
            "catalog_url":row["catalog"],"catalog_locator":row["locator"],
            "launch_window_utc":[{2025:"2025-01-23T00:00:00Z",2026:"2026-01-22T00:00:00Z"}[year],finished.isoformat()+"Z"],
            "gross_sponsorships":row["count"],"amount_raised":row["raised"],"goal":row["goal"],
        }, ensure_ascii=False))
