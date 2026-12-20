from urllib.request import urlopen,Request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
import json,re,time,os,zipfile
url='https://api.kaggle.com/v1/datasets/download/domingosun/kickstarter-dataset-629147-projects-may-2025'
out=Path('hx1725/ks-apr2026.zip')
block=8*1024*1024
with urlopen(Request(url,headers={'Range':'bytes=0-2047'}),timeout=30) as r:
    size=int(r.headers['Content-Range'].split('/')[-1]); witness=r.read()
    assert len(witness)==2048 and witness.startswith(b'PK')
def part(ab):
    a,b=ab
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={'Range':f'bytes={a}-{b}'}),timeout=35) as r:
                body=r.read()
                if r.headers.get('Content-Range')!=f'bytes {a}-{b}/{size}' or len(body)!=b-a+1:
                    raise RuntimeError(f'wrong length range: {r.headers.get("Content-Range")} {len(body)}')
                return a,body
        except Exception as e:
            if attempt==2:raise
            time.sleep(2+attempt)
with out.open('wb') as f,ThreadPoolExecutor(max_workers=5) as pool:
    f.truncate(size)
    for task in as_completed([pool.submit(part,(a,min(size-1,a+block-1))) for a in range(0,size,block)]):
        a,b=task.result()
        f.seek(a);f.write(b)
        print('chunk',a,len(b),flush=True)
with zipfile.ZipFile(out) as z:
    print('complete members',[(i.filename,i.file_size,i.CRC) for i in z.infolist()],flush=True)
    metadata=[{'name':i.filename,'bytes':i.file_size,'crc32':i.CRC} for i in z.infolist()]
hh=sha256()
with out.open('rb') as f:
    for s in iter(lambda:f.read(1<<20),b''):hh.update(s)
out.with_suffix('.meta.json').write_text(json.dumps({'source_url':url,'bytes':size,'sha256':hh.hexdigest(),'members':metadata},indent=2))
