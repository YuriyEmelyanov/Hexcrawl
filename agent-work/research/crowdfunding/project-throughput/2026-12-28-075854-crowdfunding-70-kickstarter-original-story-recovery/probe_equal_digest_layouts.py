"""Check whether the old archive HTML holds story content outside the supported renderers."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import sys
from urllib.error import URLError
from urllib.request import build_opener, Request

from lxml import html
from kickstarter_wayback import SafeArchivedRedirect, class_elements, clean, original_metadata

work=Path(sys.argv[1])
rows=[]
for line in (work/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    record=json.loads(line)
    if record.get("error")=="original_html_has_no_recoverable_description":
        rows.append(record)
sample=random.Random(67).sample(rows,min(6,len(rows)))
def probe(row):
    info={k:row[k] for k in ("original_url","archive_url","capture","frame_native_id","expected_capture_sha256")}
    try:
        req=Request(row["archive_url"],headers={"User-Agent":"Mozilla/5.0 (compatible; research archive source verification)"})
        with build_opener(SafeArchivedRedirect()).open(req,timeout=12) as res:
            body=res.read()
        if sha256(body).hexdigest()!=row["expected_capture_sha256"]:
            return {**info,"result":"saved_body_digest_mismatch"}
        tree=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        try:
            meta=original_metadata(body.decode("utf-8","replace")) or {}
        except (ValueError,TypeError):
            meta={}
        key_names=[name for name in meta if re.search(r"story|description|campaign",name,re.I)]
        lengths={name:len(meta[name]) for name in key_names if isinstance(meta[name],str)}
        markers={}
        for css in ("full-description","js-full-description","project-description","project-story","rte",
                    "js-project-description","story-content","story-section","rte__content"):
            lengths_this=[len(clean(node.text_content())) for node in class_elements(tree,css)]
            if lengths_this:
                markers[css]=max(lengths_this)
        ids=[item.get("id") for item in tree.xpath('//*[@id]') if re.search(r'story|description|about|risk',item.get("id",""),re.I)]
        return {**info,"result":"exact_body_digest","known_title_present":bool(tree.xpath("//title")),
                "native_meta_story_field_lengths":lengths,"potential_markup_text_lengths":markers,"section_ids":ids[:30]}
    except (OSError,URLError,ValueError) as error:
        return {**info,"result":"read_error","observed_error":str(error)}
with ThreadPoolExecutor(max_workers=6) as pool:
    findings=list(pool.map(probe,sample))
(work/"original-layout-recovery-probe.json").write_text(json.dumps({
    "candidate_rows":len(rows),"sample_method":"Fixed random seed; pages returned a matching body but no matching story parser field.",
    "sample_size":len(findings),"findings":findings},ensure_ascii=False,indent=2)+"\n")
print({entry["frame_native_id"]:entry["result"] for entry in findings})
