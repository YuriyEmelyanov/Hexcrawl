"""Recover project-page WARC coordinates from Common Crawl's public sorted CDXJ index.

This uses the public bulk objects and exact HTTP Range offsets advertised by
the collection's cluster index. No attempt is made to create an inventory
of launches from URL or capture dates without a primary native witness.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

PUBLIC = "https://data.commoncrawl.org/cc-index/collections"
LENGTH_RE = re.compile(r"bytes (\d+)-(\d+)/(\d+)")
WINDOW = 16_384


def read_range(url, start, end):
    remaining = 2
    while remaining:
        remaining -= 1
        try:
            request = Request(url, headers={"Range": f"bytes={start}-{end}",
                                           "Accept-Encoding": "identity"})
            with urlopen(request, timeout=16) as response:
                block = response.read(end-start+2)
                result = LENGTH_RE.fullmatch(response.headers.get("Content-Range") or "")
                if response.status != 206 or not result:
                    raise RuntimeError(f"Incorrect public range transport, HTTP {response.status}")
            actual_start, actual_end, total = map(int, result.groups())
            if (actual_start!=start or actual_end!=min(end,total-1)
                or actual_end-actual_start+1!=len(block)):
                raise RuntimeError(f"Response returned bytes {actual_start}-{actual_end}; requested {start}-{end}")
            return block,total
        except (OSError, RuntimeError) as error:
            if not remaining:
                raise
            if isinstance(error,RuntimeError) and "Response returned bytes" in str(error):
                url = f"{url.split('?')[0]}?range={start}-{end}"


def entry(raw):
    parts=raw.decode("utf-8").split("\t")
    if len(parts)!=5:
        raise ValueError(f"Public index record malformed: {parts[0][:80]}")
    key, filename, first, length, number = parts
    return (key.split(" ",1)[0],filename,int(first),int(length),int(number))


def keys_at(url,size, offset, length=WINDOW):
    data,_=read_range(url,offset,min(size-1,offset+length-1))
    lines=data.split(b"\n")
    return [entry(line) for line in lines[bool(offset):None if offset+len(data)==size and lines[-1] else -1] if line]


def find_near(url,size,target):
    lo,hi=0,size-1
    while hi-lo>WINDOW//2:
        mid=(lo+hi)//2
        if key:=keys_at(url,size,mid):
            if key[0][0]<target:
                lo=mid
            else:
                hi=mid
        else:
            hi=mid
    return max(0,lo-WINDOW),min(size-1,hi+2*WINDOW)


def rule(item):
    surt, record = item
    status = record.get("status")
    mime = record.get("mime")
    # Legacy CDXJ entries omit both fields. Keep only the locator here;
    # recover_bulk_captures verifies the original response and HTTP status.
    if status is None and mime is None:
        mime = "legacy_index_media_unreported"
    elif status != "200" or mime not in {"text/html","application/xhtml+xml","warc/revisit"}:
        return None
    if not all(record.get(k) for k in ("filename","offset","length","digest","url","timestamp")):
        return None
    sections=urlsplit(record["url"]).path.strip("/").split("/")
    if len(sections)<3 or not all(sections[:3]) or sections[0]!="projects":
        return None
    suffix="/".join(sections[3:])
    if suffix not in {"","description","rewards"}:
        return None
    root="/".join(sections[:3]).casefold()
    return {**{k:record[k] for k in ("filename","offset","length","digest","url","timestamp")},
            "mime":mime,"route":"/"+root,"suffix":suffix,"surt":surt}


def select_entries(root, domain, prefix):
    cluster = root+"/cluster.idx"
    _,size=read_range(cluster,0,2047)
    lower=domain+prefix
    upper=lower+"\x7f"
    start,_=find_near(cluster,size,lower)
    _,end=find_near(cluster,size,upper)
    if end-start+1>7_000_000:
        raise RuntimeError("The exact range exceeds the per-probe byte budget")
    raw,_=read_range(cluster,start,end)
    lines=raw.split(b"\n")
    rows=[entry(line) for line in lines[bool(start):-1] if line]
    assert rows[0][0]<lower<upper<rows[-1][0], (lower,rows[0][0],rows[-1][0])
    between=[i for i,row in enumerate(rows) if lower<=row[0]<=upper]
    if not between:
        past=max(i for i,row in enumerate(rows) if row[0]<lower)
        return [rows[past]],(start,end,sha256(raw).hexdigest())
    return rows[between[0]-1:between[-1]+1],(start,end,sha256(raw).hexdigest())


def parse_block(root, row, collection, domain):
    _,filename,position,length,number=row
    raw,_=read_range(root+"/"+filename,position,position+length-1)
    rows=[]
    for line in gzip.decompress(raw).splitlines():
        if line.startswith(domain.encode()):
            key,timestamp,record=line.split(b" ",2)
            data=json.loads(record)
            data.setdefault("timestamp",timestamp.decode())
            result=rule((key.decode(),data))
            if result:
                rows.append({**result,"collection":collection,"cdx_member":filename,"cdx_member_row":number,
                             "cdx_member_offset":position,"cdx_member_size":length})
    return rows


def capture(collection, output, domain, prefix):
    base=f"{PUBLIC}/{collection}/indexes"
    audit={"collection":collection,"source":base,"surt_prefix":domain+prefix}
    try:
        prior=output/(collection+"-audit.json")
        audit_old=json.loads(prior.read_text()) if prior.exists() else {}
        if audit_old.get("surt_prefix")==domain+prefix and audit_old.get("index_block_locations"):
            index=audit_old["index_block_locations"]
            exact=audit_old["cluster_exact_read"]
        else:
            index,signature=select_entries(base,domain,prefix)
            exact={"start":signature[0],"end":signature[1],"sha256":signature[2]}
        audit.update(cluster_exact_read=exact,index_blocks=len(index),index_block_locations=index)
        with ThreadPoolExecutor(max_workers=4) as pool:
            result=list(pool.map(lambda row:parse_block(base,row,collection,domain),index))
        flat=[item for part in result for item in part]
        unique={tuple(row[k] for k in ("filename","offset","length")):row for row in flat}
        with (output/(collection+"-captures.ndjson")).open("w") as stream:
            for r in sorted(unique.values(),key=lambda row:(row["route"],row["timestamp"],row["url"])):
                r.pop("surt")
                print(json.dumps(r,ensure_ascii=False),file=stream)
        audit.update(unique_captures=len(unique),unique_routes=len({r["route"] for r in unique.values()}),
                     suffixes=dict(Counter(r["suffix"] for r in unique.values())),
                     indexed_media=dict(Counter(r["mime"] for r in unique.values())))
    except (OSError,RuntimeError,ValueError,AssertionError) as error:
        audit["observed_error"]=f"{type(error).__name__}: {error}"
    (output/(collection+"-audit.json")).write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="index_block_locations"},flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("collections",nargs="+")
    parser.add_argument("--domain",default="com,kickstarter)")
    parser.add_argument("--prefix",default="/projects/")
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda key:capture(key,args.output,args.domain,args.prefix),args.collections))


if __name__=="__main__":
    main()
