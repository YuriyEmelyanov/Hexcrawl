"""Find archived original Planeta campaign body locators using public CDXJ ranges."""
from urllib.parse import urlsplit
import commoncrawl_index_ranges as index


def campaign(item):
    surt, record = item
    if record.get("status") != "200" or record.get("mime") not in {"text/html", "application/xhtml+xml"}:
        return None
    if not all(record.get(key) for key in ("filename", "offset", "length", "digest", "url", "timestamp")):
        return None
    url = urlsplit(record["url"])
    parts = url.path.strip("/").split("/")
    if url.hostname not in {"planeta.ru", "www.planeta.ru"} or len(parts) != 2 or parts[0] != "campaigns":
        return None
    slug = parts[-1]
    if not slug or "%" in slug or slug == "index.html":
        return None
    return {**{key: record[key] for key in ("filename", "offset", "length", "digest", "url", "timestamp", "mime")},
            "route": "/campaigns/" + slug.lower(), "suffix": "", "surt": surt}


if __name__ == "__main__":
    index.rule = campaign
    index.main()
