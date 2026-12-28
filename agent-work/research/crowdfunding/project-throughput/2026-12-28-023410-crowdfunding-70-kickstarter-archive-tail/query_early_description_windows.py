"""Look for distinct public archive variants in the early period."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlencode

root=Path(sys.argv[1])
root.mkdir(parents=True,exist_ok=True)
windows=(("201301","201306"),("201307","201312"),("201401","201406"),("201407","201412"),
         ("201501","201506"),("201507","201512"),("201601","201606"),("201607","201612"))
query_base=[("url","www.kickstarter.com/projects/*"),("output","json"),
            ("filter","statuscode:200"),("filter","mimetype:text/html"),
            ("filter",r"original:^https?://(?:www\.)?kickstarter\.com/projects/[^/?#]+/[^/?#]+/description/?$"),
            ("collapse","urlkey"),("fl","urlkey,timestamp,original,mimetype,statuscode,digest,length"),("limit",3000)]

def fetch(window):
    start,end=window
    path=root/f"ks-description-cdx-{start}-{end}.json"
    query=urlencode(query_base+[("from",start),("to",end)])
    result=subprocess.run(["curl","-LsS","--max-time","60","-o",str(path),"-w","%{http_code} %{size_download}",
                           "https://web.archive.org/cdx/search/cdx?"+query],capture_output=True,text=True,check=False)
    return (path.name,result.stdout,result.stderr,result.returncode)

with ThreadPoolExecutor(max_workers=4) as pool:
    for observation in pool.map(fetch,windows):
        print(observation,flush=True)
