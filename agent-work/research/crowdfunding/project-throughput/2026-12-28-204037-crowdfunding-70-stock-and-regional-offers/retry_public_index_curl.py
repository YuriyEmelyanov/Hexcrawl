"""Retry exact public CDXJ index ranges with independently verified curl transport."""
import re
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path

import commoncrawl_index_ranges as index


def read_range(url, start, end):
    with TemporaryDirectory() as working:
        destination = Path(working) / "range.bin"
        response = subprocess.run(
            ["curl", "-fsSL", "--max-time", "14", "--range", f"{start}-{end}",
             "-H", "Accept-Encoding: identity", "-D", "-", "-o", str(destination), url],
            capture_output=True, check=False,
        )
        if response.returncode:
            raise OSError(response.stderr.decode("utf-8", errors="replace").strip())
        headers = response.stdout.decode("latin-1")
        statuses = re.findall(r"^HTTP/[\d.]+\s+(\d+)", headers, re.M | re.I)
        spans = re.findall(r"^content-range:\s*(bytes [^\r\n]+)", headers, re.M | re.I)
        if not statuses or statuses[-1] != "206" or not spans:
            raise OSError("curl did not return HTTP 206 with a Content-Range")
        result = index.LENGTH_RE.fullmatch(spans[-1])
        if not result:
            raise OSError("curl returned an invalid Content-Range")
        actual_start, actual_end, total = map(int, result.groups())
        body = destination.read_bytes()
        if (actual_start, actual_end, len(body)) != (start, min(end, total - 1), actual_end - actual_start + 1):
            raise OSError("curl returned unexpected bytes for the requested public index range")
        return body, total


if __name__ == "__main__":
    index.read_range = read_range
    index.main()
