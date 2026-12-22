"""Rank held campaign rows by original text availability and regional-map evidence cues."""
import collections
import gzip
import json
from pathlib import Path
import re

root = Path(__file__).parent
regional = re.compile(
    r"\b(?:hex(?:es|crawl\w*|[ -]crawl\w*|[ -]maps?)|"
    r"hexagonal (?:map|grid)|regional map|wilderness (?:travel|exploration)|"
    r"overland (?:travel|map)|gazetteer|hexploration|world[ -]building)\b", re.I
)

def main():
    early = json.loads((root / "r4-warc-replay.json").read_text())["rest"]
    earlier_closed = set(map(int,json.loads((root / "r4-independent-closed-keys.json").read_text())))
    later_pending = set(json.loads((root / "r4-followup-pending-indices.json").read_text()))
    later_resolved = {62,229,490,633,856,982,1046,1089,1103,1222,2961,4582,5520,5562,
                      5579,5652,5661,5774,5815,5816,5874,5889,5915,6063,6086}
    early_by_id = {int(row["native_id"]):row for row in early if int(row["native_id"]) not in earlier_closed}
    output = {}
    files = sorted(root.glob("r3-warc-*.jsonl"), reverse=True) + [root / "r4-new-warc.jsonl"]
    for path in files:
        is_early = path.name.startswith("r3-")
        for line in path.open():
            row = json.loads(line)
            key = int(row["native_id"])
            if key in output:
                continue
            if is_early and key not in early_by_id:
                continue
            if not is_early and row["index"] not in later_pending - later_resolved:
                continue
            if not row.get("title") or not row.get("launch_utc"):
                continue
            story, pitch = row.get("story",""),row.get("blurb","")
            match = regional.search(row["title"]+" "+pitch+" "+story)
            output[key] = {"native_id":key,"scope":"Kickstarter","source_queue":"early" if is_early else "followup",
                           "position":row["index"],"launch_year":row["launch_year"],
                           "title":row["title"],"native_route":row.get("canonical_url"),
                           "source_locator":row.get("source_locator"),"source_url":row.get("source_url"),
                           "story_chars":len(story),"pitch_chars":len(pitch),
                           "regional_seed":match.group() if match else None}
    queue = sorted(output.values(),key=lambda r:(r["story_chars"]<=400,
                   r["launch_year"]>2018,not r["regional_seed"],r["launch_year"],r["native_id"]))
    sizes = {"queue_native_unique":len(queue),
             "original_story_over_400":sum(r["story_chars"]>400 for r in queue),
             "early_story_over_400":sum(r["story_chars"]>400 and r["launch_year"]<=2018 for r in queue),
             "regional_seed_count":sum(bool(r["regional_seed"]) for r in queue),
             "by_year":dict(sorted(collections.Counter(r["launch_year"] for r in queue).items()))}
    with (root/"kickstarter-unresolved-origin-priority.json.gz").open("wb") as file:
        with gzip.GzipFile(fileobj=file,mode="wb",mtime=0) as zipped:
            zipped.write(json.dumps({"sizes":sizes,"rows":queue},ensure_ascii=False).encode())
    (root/"r4-next-measure.json").write_text(json.dumps(sizes))
    print(json.dumps(sizes))

if __name__ == "__main__":
    main()
