import json,gzip,io,re,hashlib,time
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor,as_completed
from urllib.request import urlopen,Request
from urllib.parse import urlparse,unquote
from urllib.error import HTTPError,URLError
from pathlib import Path
D=Path('hx1920/cc-extra');host='https://data.commoncrawl.org/cc-index/collections/'
prefix=b'com,kickstarter)/projects/'
# Query the published byte-range index rather than pulling each 130+ MB index object in full.
def byteget(url,start,count):
 request=Request(url,headers={'Range':f'bytes={start}-{start+count-1}','Accept-Encoding':'identity'})
 for n in range(2):
  try:
   with urlopen(request,timeout=18) as c:
    r=c.headers.get('Content-Range','');body=c.read(count+1)
    if c.status!=206 or not r.startswith(f'bytes {start}-') or len(body)>count:raise ValueError(f'Range response {c.status} {r} {len(body)}')
   return body,int(r.rsplit('/',1)[1])
  except (HTTPError,URLError,TimeoutError) as e:
   if '429' in str(e) or n:raise
   time.sleep(.8)
def index_rows(buf,begin):
 parts=buf.splitlines(keepends=True);pos=begin
 for i,line in enumerate(parts):
  if (i or not begin) and line.endswith(b'\n'):
   f=line[:-1].split(b'\t')
   if len(f)==5:
    yield pos,f
  pos+=len(line)
def task(crawl):
 base=host+crawl+'/indexes/';base_i=base+'cluster.idx';r={'crawl':crawl,'byte_requests':[]};print(crawl,'start',flush=True)
 try:
  def get(l,n):
   b,size=byteget(base_i,l,n);r['byte_requests'].append([l,len(b)]);return b,size
  b,size=get(0,512);lo=0;hi=size
  while hi-lo>130000:
   mi=(hi+lo)//2;b,_=get(mi,8000);rows=list(index_rows(b,mi));
   if not rows:raise ValueError(f'No cluster sample at {mi}')
   if rows[0][1][0]<prefix:lo=rows[0][0]
   else:hi=rows[0][0]
  start=max(0,lo-8192); b,_=get(start,min(size-start,500000));rows=[f for _,f in index_rows(b,start)];keys=[f[0] for f in rows];ix=max(0,bisect_right(keys,prefix)-1)
  if not (keys[0]<prefix and keys[-1]>prefix):raise ValueError(f'prefix not bracketed by sample {keys[0][:80]} ... {keys[-1][:80]}')
  end=bisect_right(keys,prefix+b'\xff');matches=rows[ix:end];r['blocks']=len(matches)
  r['range_bracket']=[keys[ix].decode(errors='replace'),keys[min(len(keys)-1,end)].decode(errors='replace')]
  results=[]
  for key,file,o,n,group in matches:
   file=file.decode();offset=int(o);n=int(n);blob,_=byteget(base+file,offset,n);gz=gzip.decompress(blob)
   for line in gz.splitlines():
    if not line.startswith(prefix):continue
    chunks=line.split(b' ',2)
    if len(chunks)!=3:continue
    try: q=json.loads(chunks[2]);q['timestamp']=chunks[1].decode();q['key']=chunks[0].decode()
    except (ValueError,UnicodeDecodeError):continue
    # Keep direct project landings and archived project update snapshots only; keep redirects as alternate names.
    route=urlparse(q['url']).path.rstrip('/');q['route']=unquote(route).lower();
    if re.fullmatch(r'/projects/[^/]+/[^/]+(?:/description)?',route,re.I):results.append(q)
  r['captures']=len(results);r['distinct_paths']=len({q['route'] for q in results});r['capture_urls']=results
  print(crawl,'complete',r['blocks'],r['captures'],r['distinct_paths'],flush=True)
 except Exception as e:r['error']=str(e);print(crawl,'error',r['error'],flush=True)
 (D/(crawl+'.json.gz')).write_bytes(gzip.compress(json.dumps(r,ensure_ascii=False).encode(),compresslevel=5))
if __name__=='__main__':
 import sys
 cs=sys.argv[1:] or ['CC-MAIN-2016-44','CC-MAIN-2016-50','CC-MAIN-2017-04'];
 with ThreadPoolExecutor(max_workers=4) as pool:
  for f in as_completed([pool.submit(task,c) for c in cs]):f.result()
