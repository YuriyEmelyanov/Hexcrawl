"""Stage published Web Robots downloads as project fields without retaining the bulky response."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
import gzip
import io
import json
import re
import sys

here=Path(__file__).parent
wanted=set(sys.argv[1:])
links=re.findall(r'https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_(\d{4}-\d{2}-\d{2})[^>"\s]+\.json\.gz',Path('census/webrobots.html').read_text())
urls=re.findall(r'https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_\d{4}-\d{2}-\d{2}[^>"\s]+\.json\.gz',Path('census/webrobots.html').read_text())
unique={d:u for d,u in zip(links,urls) if not wanted or d[:7] in wanted}
class DigestReader(io.RawIOBase):
    def __init__(self,r):
        self.r=r
        self.digest=sha256()
        self.n=0
    def readable(self):return True
    def readinto(self,b):
        result=self.r.read(len(b))
        self.digest.update(result)
        self.n+=len(result)
        b[:len(result)]=result
        return len(result)
def stage(it):
    date,url=it
    dest=here/f'web-{date}.json.gz'
    meta=here/f'web-{date}.meta.json'
    if dest.exists() and meta.exists():return json.loads(meta.read_text())
    part=dest.with_name(dest.name+'.part')
    num=0
    try:
        with urlopen(url,timeout=45) as r,gzip.open(part,'wt',compresslevel=5) as w:
            dr=DigestReader(r)
            content_length=int(r.headers.get('Content-Length') or 0)
            with gzip.GzipFile(fileobj=io.BufferedReader(dr)) as z:
                for raw in z:
                    if not raw.strip():continue
                    d=json.loads(raw); d=d.get('data',d)
                    for k in d.get('projects',[d]):
                        if not k.get('id') or not k.get('launched_at'): continue
                        q={key:k.get(key) for key in ('id','launched_at','name','blurb','state','category','urls')}
                        cat=q['category']
                        if isinstance(cat,dict):q['category']=cat.get('slug')
                        q['urls']={'web':{'project':((q['urls'] or {}).get('web') or {}).get('project')}}
                        w.write(json.dumps(q,ensure_ascii=False,separators=(',',':'))+'\n')
                        num+=1
            if (content_length and dr.n!=content_length) or not num:
                raise RuntimeError(f'incomplete: expected {content_length}, actual {dr.n}, rows {num}')
            m={'source_url':url,'source_sha256':dr.digest.hexdigest(),'bytes':dr.n,'source_rows_with_id_and_start':num,'file':dest.name,'staged_date':date}
        part.rename(dest)
        meta.write_text(json.dumps(m,indent=2))
        return m
    except Exception as e:
        part.unlink(missing_ok=True)
        return {'source_url':url,'staged_date':date,'error':str(e)}
with ThreadPoolExecutor(max_workers=5) as pool:
    for m in pool.map(stage,sorted(unique.items(),reverse=True)):
        print(json.dumps(m),flush=True)
