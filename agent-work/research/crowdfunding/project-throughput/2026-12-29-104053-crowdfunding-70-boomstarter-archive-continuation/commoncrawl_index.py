"""Read public Common Crawl ZIPNUM indexes via bounded HTTP ranges."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("out",type=Path)
parser.add_argument("collections",nargs="+")
parser.add_argument("--prefix",default="ru,planeta)/campaigns/")
args=parser.parse_args()
base="https://data.commoncrawl.org/cc-index/collections"
prefix=args.prefix
threshold=prefix+"~"
args.out.mkdir(parents=True,exist_ok=True)

def get(url,start,length):
    req=Request(url,headers={"Range":f"bytes={start}-{start+length-1}","User-Agent":"HexCrawlResearch/1.0"})
    with urlopen(req,timeout=12) as res:
        match=re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)",res.headers.get("Content-Range",""))
        if res.status!=206 or not match or int(match[1])!=start or int(match[2])>=start+length:
            raise OSError("Invalid HTTP Content-Range")
        result=res.read(length+1)
        if len(result)!=int(match[2])-int(match[1])+1:
            raise OSError("Truncated HTTP byte range")
        return result,int(match[3])

def lines(data,offset,total):
    found=[]
    start=offset
    chunks=data.splitlines(keepends=True)
    for i,chunk in enumerate(chunks):
        if (i or offset==0) and (chunk.endswith(b"\n") or offset+len(data)==total):
            raw=chunk.decode("utf-8").rstrip("\r\n")
            f=raw.split("\t")
            if len(f)!=5:
                raise ValueError(f"Invalid cluster index row at byte {start}")
            found.append((start,f[0].split(" ",1)[0],f[1],int(f[2]),int(f[3])))
        start += len(chunk)
    return found

def index_near(index_url,key,total):
    lo,hi=0,total
    while hi-lo>32768:
        mid=(lo+hi)//2
        data,_=get(index_url,mid,min(32768,total-mid))
        visible=lines(data,mid,total)
        first=visible[0]
        if first[1]<key:
            lo=first[0]
        else:
            hi=mid
    search_start=max(lo-32768,0)
    data,_=get(index_url,search_start,min(hi-search_start+65536,total-search_start))
    visible=lines(data,search_start,total)
    before=[i for i,row in enumerate(visible) if row[1]<key]
    assert before
    return visible,before[-1]

def collect(collection):
    path=f"{base}/{collection}/indexes"
    index_url=path+"/cluster.idx"
    status={"collection":collection,"public_index":index_url,"prefix":prefix}
    try:
        _,total=get(index_url,0,512)
        rows,i=index_near(index_url,prefix,total)
        scan=rows[i:]
        if scan[-1][1]<=threshold:
            raise OSError("Matched interval extends beyond the verified index slice")
        fragments=[]
        for index_byte,key,shard,offset,length in scan:
            if key>threshold:
                break
            url=path+"/"+shard
            packed,length_all=get(url,offset,length)
            content=gzip.decompress(packed)
            fragments.append({"preceding_key":key,"cluster_idx_byte":index_byte,"archive_shard_url":url,
                              "shard_byte":offset,"compressed_length":length,"block_sha256":sha256(packed).hexdigest(),
                              "records":0})
            for line in content.splitlines():
                raw=line.decode("utf-8")
                k,stamp,d=raw.split(" ",2)
                if k.startswith(prefix):
                    row=json.loads(d)
                    if row.get("status")=="200":
                        row.update(collection=collection,capture_timestamp=stamp,index_row=k,index_receipt=fragments[-1]["block_sha256"])
                        with (args.out/(collection+".ndjson")).open("a") as out:
                            print(json.dumps(row,ensure_ascii=False),file=out)
                        fragments[-1]["records"]+=1
        status.update(status="complete_index_slice",index_total_bytes=total,fragments=fragments,
                      matched=sum(x["records"] for x in fragments))
    except (OSError,ValueError,AssertionError,IndexError) as err:
        status.update(status="fetch_failed",observed_error=str(err))
    (args.out/(collection+".json")).write_text(json.dumps(status,ensure_ascii=False,indent=2)+"\n")
    print(collection,status.get("matched",status.get("observed_error")),flush=True)

for collection in args.collections:
    (args.out/(collection+".ndjson")).write_text("")
with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(collect,args.collections))
