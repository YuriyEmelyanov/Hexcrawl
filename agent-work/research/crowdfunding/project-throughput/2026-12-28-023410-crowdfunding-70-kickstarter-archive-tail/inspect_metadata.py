"""Read the public archived creator metadata for a named campaign."""
import json
from urllib.request import build_opener, Request
from kickstarter_wayback import SafeArchivedRedirect, archive_url, project_url
from warc_restore import original_metadata
import sys
url=sys.argv[1]
assert archive_url(url)
with build_opener(SafeArchivedRedirect()).open(Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=15) as response:
    assert project_url(archive_url(response.url)[2])==project_url(archive_url(url)[2])
    metadata=original_metadata(response.read(1500001).decode("utf-8","replace"))
    print(json.dumps({key:metadata.get(key) for key in ("id","name","launched_at","deadline","state","backers_count","pledged","currency")}))
