"""Reproduce the exact initial public Kickstarter Wayback catalogue requests."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
from urllib.parse import urlencode
import sys

root=Path(sys.argv[1])
followup=len(sys.argv)>2 and sys.argv[2]=="--followup"
windows=([(2013,2013),(2015,2015),(2017,2017),(2021,2022),(2023,2025)] if followup else
         [(2010,2012),(2013,2014),(2015,2016),(2017,2018),(2019,2020)])
limit=5000 if followup else 6000
timeout=50 if followup else 35
def fetch(window):
    start,end=window
    destination=root/f"ks-cdx-{start}-{end}.json"
    query=urlencode([
        ("url","www.kickstarter.com/projects/*"),("from",start),("to",end),
        ("output","json"),("filter","statuscode:200"),("filter","mimetype:text/html"),
        ("filter",r"original:^https?://(?:www\.)?kickstarter\.com/projects/[^/?#]+/[^/?#]+/?$"),
        ("collapse","urlkey"),("fl","urlkey,timestamp,original,mimetype,statuscode,digest,length"),("limit",limit)])
    locator="https://web.archive.org/cdx/search/cdx?"+query
    result=subprocess.run(["curl","-LsS","--max-time",str(timeout),"-o",str(destination),
                           "-w","%{http_code} %{size_download}",locator],
                          capture_output=True,text=True,check=False)
    return window, result.stdout, result.stderr, result.returncode
with ThreadPoolExecutor(max_workers=5) as pool:
    for observation in pool.map(fetch,windows):
        print(observation,flush=True)
