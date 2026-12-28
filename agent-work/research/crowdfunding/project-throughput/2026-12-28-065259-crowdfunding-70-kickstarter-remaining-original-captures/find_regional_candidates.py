"""Find specifically regional hex claims in primary Kickstarter stories and rewards."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys

folder=Path(sys.argv[1])
triggers = re.compile(
    r"(?i)\b(?:hex[ -]?(?:crawl\w*|maps?|based\s+(?:maps?|exploration|travel))|"
    r"hexagonal\s+(?:regional\s+|world\s+|overworld\s+)?(?:maps?|grids?)|"
    r"(?:\d{1,2}|one|three|six|twelve|twenty.four)[ -](?:mile|kilometer|kilometre)[ -]hex(?:es)?|"
    r"(?:miles?|kilomet(?:res?|ers?))\s+(?:per|to the)\s+hex\b|"
    r"(?:travel|move|journey|explore|advance)\s+(?:from\s+hex\s+to\s+hex|one\s+hex\s+at\s+a\s+time)|"
    r"(?:map\s+of\s+the\s+(?:region|wilderness)|wilderness\s+map)\b[^.!?]{0,40}\bhex(?:es|agonal)?\b|"
    r"(?:overland|wilderness|regional|overworld)\s+hex(?:es|es map|agonal grid)|"
    r"(?:keyed|unkeyed) (?:regional hex(?:es)?|hex(?:es| map)|wilderness locations?)|"
    r"exploration (?:par |sur |d[’'])(?:les? |des? )?hexagon\w*|"
    r"(?:world|regional|overland|wilderness|overworld)\s+(?:hex\s+)?(?:maps?|travel|exploration)|"
    r"(?:generate|create|stock|populate|fill|draw)\s+(?:a |your |\w+\s+)?hex\s+(?:map|grid)|"
    r"(?:explore|travel across|traverse)\s+(?:the |\w+\s+)?(?:map|hex grid)|"
    r"carta?s? hexagonale?s?|cartes? (?:de |en )?hexagon\w*|mapas? hexagonale?s?|"
    r"exploraci[oó]n por hex[aá]gonos|exploration d[’']hexagones|hex.f[uü]r.hex|"
    r"carte (?:de la )?r[eé]gion|mapa regional|hexlandkarte\w*|hexkarten?|"
    r"mapp[ae] (?:esagonal\w*|regionale)|гекскро\w*|гексагональн\w* карт\w*|"
    r"карт\w* (?:из |на )?гекс\w*)\b"
)
regional=re.compile(r"(?i)\b(?:hex[ -]?crawl\w*|regional|overland|world map|overworld|wilderness|travel|crawl|game master|dungeon master|role[ -]?playing|ttrpg|rpg|pathfinder|dungeons & dragons|tabletop|"
                    r"hexagones?|hexagonal\w*|r[eé]gion|exploration|r[oô]le|rol|rollenspiel|ruolo|гекс\w*|ролев\w*)\b")
by_id=defaultdict(list)
for filename in ("pilot-results.ndjson","strict-results.ndjson","retrieved-results.ndjson","parser-recovery-results.ndjson"):
    file=folder/filename
    if not file.exists():
        continue
    for line in file.open():
        if not line.endswith("\n"):
            continue
        row=json.loads(line)
        if "native_id" not in row:
            continue
        fields=(("pitch",row["blurb"]),("creator_story",row["story"]),("rewards"," ".join(row["rewards"])))
        full=row["title"]+" "+" ".join(value for _,value in fields)
        if not regional.search(full):
            continue
        for field,value in fields:
            for match in triggers.finditer(value):
                evidence=" ".join(value[:match.start()].split()[-7:]
                                  + match.group().split() + value[match.end():].split()[:7])
                evidence=re.sub(r"https?://[^\s]+","[included URL omitted]",evidence,flags=re.I)
                if not any(item["witness"]==evidence for item in by_id[row["native_id"]]):
                    by_id[row["native_id"]].append({
                        "native_id":row["native_id"],"title":row["title"],"launch_utc":row["launch_utc"],
                        "original_campaign":row["canonical_url"],"source":row["archive_url"],
                        "field":field,"witness":evidence,"matched":match.group()})
output=[rows[:8] for rows in by_id.values()]
(folder/"regional-candidate-triage.json").write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({"candidate_native_ids":len(output),"capture_source_mentions":sum(map(len,output))}))
