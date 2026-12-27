"""Use original campaign creator comments as additional primary text with native author match."""
import html
import json
import re
import sqlite3
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path

from pending import pending_ids
from deliverable_pairs import exclude_inflight, regional, mixed
from explicit_pitch import screen as creator_pitch
from explicit_media import screen as named_medium
from explicit_catalog import screen as named_object
from review import KS, tidy

root=Path(__file__).parent
purpose=re.compile(
 r"(?i)\b(?:our|my|this|the)\s+(?:(?:first|new|upcoming|latest|next|debut|finished|independent|"
 r"original|short|feature[ -]length|hardcover|paperback|limited[ -]edition|first[ -]ever)\s+){0,4}"
 r"(?:recording|album|vinyl|documentary|film|music\s+video|web[ -]?series|comic\s+book|graphic\s+novel|"
 r"children[’\x27]s\s+book|photography\s+book|headphones?|watch|"
 r"fountain\s+pen|headphone\s+amp|bluetooth\s+speaker|leather\s+bag|sneakers?|"
 r"cookbook|hot\s+sauce|food\s+truck|cupcake|chef\s+knife|yarn|watercolour\s+set)\b")
reference=re.compile(
 r"(?i)\b(?:thanks\s+(?:so\s+much\s+)?for\s+(?:your\s+)?(?:support|backing|pledging)|"
 r"we\s+are\s+(?:in\s+the\s+process\s+of\s+|currently\s+)?(?:working|printing|recording|shooting|manufacturing)|"
 r"(?:our|my|this|the)\s+(?:campaign|funding\s+goal|backers?|backing\s+tier)|"
 r"you\s+(?:will\s+get|will\s+receive|have\s+already\s+received)|"
 r"as\s+(?:a|part\s+of\s+your)\s+(?:backer|pledge|reward)|"
 r"which\s+you\s+backed|your\s+(?:backing|pledge|reward)|deliver\w*\s+(?:your|our|the)\b)\b")
tangent=re.compile(
 r"(?i)\b(?:new\s+(?:kickstarter|campaign)|other\s+campaign|another\s+(?:campaign|project)|"
 r"my\s+last\s+campaign|our\s+last\s+campaign|we\s+also\s+sell|next\s+campaign|for\s+future\s+campaigns|"
 r"our\s+next\s+project|exclusive\s+bonus\s+from|promo\s+for|announcing\s+a\s+new|later\s+this\s+year|"
 r"how\s+about\s+you\s+check\s+out|my\s+new\s+project)\b")
proof=re.compile(
 r"(?i)\b(?:short\s+film|documentary|music\s+video|record\s+album|vinyl\s+pressing|comic\s+books?|"
 r"graphic\s+novels?|children[’\x27]s\s+books?|audiobooks?|bluetooth\s+speakers?|automatic\s+watches?|"
 r"fountain\s+pens?|food\s+truck|hot\s+sauce|sneakers?|cupcakes?|cookbook|coffee\s+roaster|"
 r"hand[ -]dyed\s+yarn|leather\s+(?:bag|belt|purse)|bicycle\s+(?:light|rack))\b")

def main():
 pending=pending_ids()
 exclude_inflight(pending)
 for n in ('deliverable-pairs','physical-game-accessories','explicit-pitch'):
  for r in json.loads((root/(n+'-matches.json')).read_text()):
   pending.pop(r[1],None)
 db=sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True)
 db.execute('create temp table pending_ids (id INTEGER primary key, year INTEGER)')
 db.executemany('insert into pending_ids values (?,?)',pending.items())
 query="""select p.id, pi.year, p.launched_at, p.name, p.blurb, p.url_project, ca.slug,
                 co.id, co.body, co.post_date
          from pending_ids pi join project p on p.id=pi.id
          join comments co on co.projectid=p.id
          left join category ca on ca.id=p.category_id
          where co.badge='creator' and co.user_id=cast(p.creator_id as text)
                and length(co.body) between 60 and 900"""
 known={}
 stats=defaultdict(Counter)
 samples=defaultdict(list)
 pending_conflict=set()
 for native,year,launch,title,blurb,url,category,comment,body,posted in db.execute(query):
  if not launch or not title or not url or not KS.match(url):continue
  if datetime.fromtimestamp(launch,timezone.utc).year!=year:continue
  stats[year]['creator_comments_read']+=1
  t,b,w=tidy(title),tidy(blurb),tidy(html.unescape(body))
  media=t+' '+b
  s=media+' '+w
  if regional.search(s) or mixed.search(s):
   pending_conflict.add(native)
   continue
  if tangent.search(w):continue
  if not (a:=reference.search(w)) or not (d:=purpose.search(w)):continue
  v=creator_pitch(category or '',t,w,url)
  field=proof.search(media)
  if not v and field:
   for name,f in (('explicit-media',named_medium),('explicit-object',named_object)):
    if e:=f(category or '',t,w,url):
     v=(name+':'+e[0],[field.group(),e[1]])
     break
  if not v:continue
  if native in known and known[native][2]!=v[0]:
   pending_conflict.add(native)
   continue
  evidence={'project_id':native,'comment_id':comment,'campaign_url':url,'launch_epoch':launch,
            'published_comment_date':posted,'source_creator_match':True}
  known[native]=[year,native,v[0],evidence,[*v[1],d.group()]]
  samples[native]=[sha256(str(native).encode()).hexdigest()[:10],native,t,b,w,v[0],v[1]]
 decisions=[]
 grouped=defaultdict(list)
 for native,x in known.items():
  if native in pending_conflict:continue
  stats[x[0]][x[2]]+=1
  decisions.append(x)
  grouped[x[2]].append(samples[native])
 decisions.sort()
 (root/'creator-pitch-matches.json').write_text(json.dumps(decisions,ensure_ascii=False))
 (root/'creator-pitch-summary.json').write_text(json.dumps({'scanned_by_year':stats,'possible_conflict_count':len(pending_conflict)},ensure_ascii=False))
 (root/'creator-pitch-audit.json').write_text(json.dumps({tag:sorted(s)[:40] for tag,s in grouped.items()},ensure_ascii=False))
 print(len(decisions),Counter(r[2] for r in decisions))
if __name__=='__main__':main()
