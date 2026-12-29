"""Write the original evidence for cases without a scope decision."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import re
import runpy
import sys

root = Path(__file__).parent
sys.path.insert(0, str(root))
sys.argv = [str(root/"adjudicate_archive.py"), "--preview"]
with redirect_stdout(io.StringIO()):
    verdicts = runpy.run_path(sys.argv[0])
import json
with (root/"author-text.ndjson").open("w") as out:
    for ident,row in sorted(verdicts["scanned"].items()):
        if ident not in verdicts["seen"] and verdicts["alias_clear"](ident):
            print(json.dumps({k:row[k] for k in ("native_id","title","pitch","story")},ensure_ascii=False),file=out)
