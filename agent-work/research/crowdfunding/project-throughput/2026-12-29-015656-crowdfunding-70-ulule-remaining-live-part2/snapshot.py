import json
from pathlib import Path
from sys import argv
raw=Path(argv[1]).read_bytes()
if not raw.endswith(b'\n'):
    raw=raw[:raw.rindex(b'\n')+1]
rows=raw.splitlines(keepends=True)
Path(argv[2]).write_bytes(b''.join(rows[1000:]))
