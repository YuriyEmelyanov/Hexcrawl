"""Find creator text requiring manual verification of hex map or tabletop scope."""
import json
from pathlib import Path
import re
import sys
from ulule_explicit_funding import clean

GEOMETRY = re.compile(
    r"\b(?:hex[ -]?(?:crawl\w*|map\w*|grids?|tiles?)|"
    r"hexagonal (?:tiles?|grid|map|board)|"
    r"(?:carte|grille|cases?|plateau|tuiles?) [^.]{0,20}hexagon\w*|"
    r"hexagones? (?:de |du )?(?:terrain|voyage|r[eé]gion)|"
    r"point[ -]?crawl\w*|carte (?:de la r[eé]gion|du monde)|r[eè]gles de voyage)\b",
    re.I,
)


def main():
    source, output = map(Path, sys.argv[1:3])
    cases = []
    with source.open() as stream:
        for line in stream:
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                if not line.endswith("\n"):
                    break
                raise
            if row.get("status") != "retrieved":
                continue
            fields = {}
            for key in ("campaign_description", "campaign_uses"):
                text = clean(row.get(key))
                matches = list(GEOMETRY.finditer(text))
                if matches:
                    fields[key] = [text[max(0, m.start()-60):m.end()+110] for m in matches[:5]]
            if fields:
                fields["native_id"] = row["native_id"]
                fields["title"] = row["title"]
                fields["canonical_url"] = row["canonical_url"]
                fields["scope_source"] = row["source_url"]
                fields["source_snapshot_hash"] = row["body_hash"]
                cases.append(fields)
    output.write_text(json.dumps(cases, ensure_ascii=False, indent=2)+"\n")


if __name__ == "__main__":
    main()
