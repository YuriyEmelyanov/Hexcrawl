"""Cross-check a curated release-platform spreadsheet against dated original Kickstarter records."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote, urlsplit
import csv
import gzip
import io
import json
import re
import sqlite3
import zipfile

from deliverable_pairs import exclude_inflight, regional, mixed
from pending import pending_ids, category
from recent_plan import pathkey
from review import tidy

root=Path(__file__).parent
before=root.parent/'hx1725'
folio=root/'cliqist.csv'
pick = re.compile(r"(?i)(?:pc(?: windows)?|mac(?:os)?|windows|linux|android|ios|web|"
                  r"playstation\s*(?:[1-5]|vita|vr)?|ps\s*[1-5]|xbox\s*(?:one|360)?|"
                  r"nintendo\s+(?:3ds|switch|64|ds)|switch|game\s*boy|nes|snes|dreamcast|wii\s*u?)")
RPG_guard=re.compile(r"(?i)\b(?:rules\s+for|manual\s+for\s+(?:gm|game\s+master)|rpg\s+(?:setting|rules|system)|"
                     r"campaign\s+(?:guide|sourcebook)|hex(?:es|agonal|map|crawl)|map\s+editor|"
                     r"expansion\s+book|table\w*\s+(?:rules|system)|"
                     r"deck\s+of\s+cards|custom\s+dice|physical\s+(?:manual|game|deck)|"
                     r"(?:role[ -]play\w*\s+game)\s+(?:rules|set|system|editor))\b")
game = re.compile(
 r"(?i)\b(?:video\s+game|visual\s+novel|dating\s+sim\w*|2d|3d|"
 r"platform\w*|point[\s-]and[\s-]click|metroidvania|rogue[\s-]*like|twin[\s-]*stick|"
 r"clicker\s+game|top[ -]down\s+game|arcade|side[ -]scroll\w*|pixel[ -]art|"
 r"real[ -]time\s+strategy|first[ -]person|third[ -]person|"
 r"game\s+engine|open[ -]world\s+game|steam|itch\.io|game\s+console|"
 r"shooter|racing\s+game|rhythm\s+game|retro\s+game|gameboy|"
 r"jrpg|mmorpg|"
 r"game\s+for\s+(?:pc|mac|xbox|android|ios|linux)|indie\s+(?:game|rpg)|"
 r"videogioco|videojuego|jeu\s+vid[eé]o)\b")
def timing(s):
 if not s:return None
 try:return datetime.fromtimestamp(int(s),timezone.utc)
 except (ValueError,TypeError):
  try:
   d=datetime.fromisoformat(s.replace(' UTC','+00:00').replace('Z','+00:00'))
   return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
  except ValueError:return None

def main():
 raw=folio.read_bytes()
 byroute=defaultdict(list)
 stat=Counter()
 for i,r in enumerate(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))),2):
  t,p,end,u=r['Titre'].strip(),r['Plate-forme par défaut'].strip(),r['Fin de campagne'].strip(),r['Lien'].strip()
  stat['source_rows']+=1
  if urlsplit(u).hostname not in {'kickstarter.com','www.kickstarter.com'} or not pick.fullmatch(p):
   stat['outside_native_route_or_console_format']+=1
   continue
  try: finish=datetime.strptime(end,'%d/%m/%Y').date()
  except ValueError:
   stat['no_exact_end_date']+=1
   continue
  if route:=pathkey(u):
   byroute[route].append([i,t,p,finish,u])
 pending=pending_ids()
 exclude_inflight(pending)
 for n in ('deliverable-pairs','physical-game-accessories','explicit-pitch','creator-pitch'):
  pth=root/(n+'-matches.json')
  if not pth.exists():continue
  for r in json.loads(pth.read_text()):
   pending.pop(r[1],None)
 native_rows=[]
 def add(ident,launch,deadline,title,blurb,cat,url,creator,locator):
  d,e=timing(launch), timing(deadline)
  if ident not in pending or not d or not e or d.year!=pending[ident]:return
  route=pathkey(url)
  if not route:return
  exact=set([route])
  if str(creator).isdigit():
   exact.add(f'/projects/{creator}/{route.split("/")[-1]}')
  matches=[(r,k) for k in exact for r in byroute.get(k,()) if abs((r[3]-e.date()).days)<=1]
  if matches:
   native_rows.append((ident,d.year,d.isoformat(),e.isoformat(),title,blurb,cat,url,locator,matches))
 with zipfile.ZipFile(before/'ks-apr2026.zip') as archive:
  member,=[x for x in archive.namelist() if x.lower().endswith('.csv') and 'full campaigns' in x.lower()]
  with archive.open(member) as f:
   for row_n,r in enumerate(csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig')),1):
    try:i=int(r['id'])
    except (ValueError,TypeError):continue
    if i not in pending:continue
    add(i,r['launched_at'],r.get('deadline'),r.get('name'),r.get('blurb'),category(r),r.get('project_url'),r.get('creator_id'),['April 2026 CSV row',row_n])
 db=sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True)
 categories=dict(db.execute('select id,slug from category'))
 for r in db.execute('select id,launched_at,deadline,name,blurb,category_id,url_project,creator_id from project'):
  if r[0] not in pending:continue
  add(*r[:5],categories.get(r[5],''),*r[6:],['Berkeley SQLite project.id',r[0]])
 db.close()
 indexed=defaultdict(set)
 for ident,y,d,e,t,b,c,u,loc,matches in native_rows:
  for row,route in matches:indexed[route].add(ident)
 ledgers={}
 audit=[]
 for ident,y,d,e,t,b,c,u,loc,matches in native_rows:
  if ident in ledgers:continue
  t,b=tidy(t),tidy(b)
  if len(b)<20 or not t:continue
  row,route=matches[0]
  if indexed[route]!={ident}:continue
  _,tit,target,finish,url=row
  stat['dated_native_route_join']+=1
  text=t+' '+b
  if regional.search(text) or mixed.search(text) or RPG_guard.search(text):
   stat['requires_scope_review']+=1
   continue
  if not (g:=game.search(b)) or c not in ('games/video games','games/video-games','games/video+games'):
   stat['lacks_original_specific_format']+=1
   continue
  ledgers[ident]=[y,ident,'video-game-original-pitch-plus-platform',
                  {'archive_record':loc,'matched_native_route':route,'original_campaign_url':u,'original_launch_utc':d,
                   'deadline_utc':e,'registry_csv_row':row[0],'registry_end_day':finish.isoformat(),'registry_release_platform':target},
                  [g.group(),target]]
  audit.append([sha256(str(ident).encode()).hexdigest()[:10], ident,t,b,c,target, g.group()])
 decisions=sorted(ledgers.values())
 (root/'video-catalog-matches.json').write_text(json.dumps(decisions,ensure_ascii=False))
 (root/'video-catalog-summary.json').write_text(json.dumps({'scanned_by_outcome':stat,'registry_csv_sha256':sha256(raw).hexdigest(),
     'registry_source_url':'https://docs.google.com/spreadsheets/d/1s8Be0Py5gN9thqPjKdu7WBM3Anlf8Tg-5SjzbebZ5tk/edit','matches_by_year':Counter(r[0] for r in decisions)},ensure_ascii=False))
 (root/'video-catalog-audit.json').write_text(json.dumps(sorted(audit)[:60],ensure_ascii=False))
 print(len(decisions),stat)
if __name__=='__main__':main()
