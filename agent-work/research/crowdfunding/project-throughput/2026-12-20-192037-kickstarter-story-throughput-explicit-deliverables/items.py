"""Reconcile substantive named reward items not used by short-pitch screening."""
from collections import Counter, defaultdict
from datetime import datetime,timezone
from hashlib import sha256
from pathlib import Path
import gzip,json,re,sqlite3
from pending import pending_ids
from explicit import allowed,guard
from review import KS,PROTECT,tidy
from extended import RG
from more_products import PROTECTED

root=Path(__file__).parent
pending=pending_ids()
patterns={
 "music-deliverable":r"(?:(?:our|my|the|new|limited|signed|download|digital|physical|vinyl|complete|full[- ]length|studio|debut)\s+){0,4}(?:album|ep|cd|lp|vinyl|mix\s*tape|original\s+soundtrack|music\s+download)(?:\s+(?:digital|physical|vinyl|edition|download))?",
 "film-deliverable":r"(?:digital\s+(?:(?:download|copy)\s+of\s+)?(?:the\s+)?|(?:a\s+|one\s+)?(?:signed\s+|exclusive\s+)?(?:DVD|Blu[ -]?ray|streaming\s+link)(?:\s+(?:copy|download))?\s*(?:of\s+)?(?:the\s+)?)?(?:documentary|feature\s+film|short\s+film|film\s+screening|premiere\s+ticket|(?:digital|signed)\s+(?:DVD|Blu[ -]?ray))(?:\s+premiere)?",
 "food-deliverable":r"(?:\d+\s*(?:lb|lbs|pounds?|bags?|bottles?|bars?|jars?|ounces?|oz)\s+(?:of\s+)?)?(?:(?:raw|cacao|vegan|handmade|homemade|organic|ground|whole\s+bean|dark|milk|roasted|artisan|artisanally\s+prepared)\s+){0,4}(?:coffee(?:\s+beans?)?|chocolate(?:\s+bars?)?|jam|hot\s+sauce|maple\s+syrup|honey|tea|craft\s+beer|pastr(?:y|ies)|bagels?|fresh\s+bread)",
 "fashion-deliverable":r"(?:\d+[×x]?\s*)?(?:(?:unisex|fitted|womens?|mens?|silver|gold|copper|stitched|printed|premium|adjustable|embroidered|cotton|handmade|organic|canvas|leather|woolen|limited|edition)\s+){0,6}(?:t[- ]?shirts?|hoodies?|earrings?|necklaces?|studded\s+belts?|backpacks?|wallets?|sunglasses|bracelets?|socks?|scarves|scarfs?|sweaters?|handbags?)",
 "photo-deliverable":r"(?:\d+\s*)?(?:(?:mounted|signed|hardcover|softcover|limited\s+edition|art|fine[- ]art|photographic|printed|edition|hardback)\s+){0,5}(?:photobooks?|photographic\s+prints?|photo\s+books?|photo\s+prints?|photo\s+exhibition\s+ticket)",
 "print-deliverable":r"(?:(?:digital|printed|hardcover|hardback|softcover|physical|autographed|signed|limited|edition|of\s+the)\s+){0,6}(?:cookbooks?|memoirs?|poetry\s+collections?|comic\s+book|photo\s+book|books?\s+of\s+(?:poems|recipes|photographs)|art\s+books?|children['’]s\s+(?:picture\s+)?books?)",
}
rules={k:re.compile(r'^(?:'+v+r')[.! ]*$',re.I) for k,v in patterns.items()}
base_categories={
 "music-deliverable":{'music'},
 "film-deliverable":{'film & video'},
 "food-deliverable":{'food'},
 "fashion-deliverable":{'fashion'},
 "photo-deliverable":{'photography'},
 "print-deliverable":{'publishing','comics','art'},
}
titles={
 "music-deliverable":r"\b(?:record|album|music|band|musician|orchestra|pianist|guitarist|composer|vocalist|rehearsal|songwriter|singer|opera|violin|cello|drummer|drum\s+kit|brass\s+band)\w*\b",
 "film-deliverable":r"\b(?:film|movie|documentary|premiere|filmmaker|actor|director|episode|screen|shorts|filming|cinema)\w*\b",
 "food-deliverable":r"\b(?:brew|farm|chef|bistro|barista|roast|cook|snack|bakery|restaurant|sauces?|taste|sweet|baker|fresh|food|cafe|café)\w*\b",
 "fashion-deliverable":r"\b(?:fabric|fashion|dress|wear|designer|jewellery|jewelry|style|clothing|cotton|handmade|textiles?|handcrafted|enamel|designer)\w*\b",
 "photo-deliverable":r"\b(?:photo|photos|photographer|portrait|camera|darkroom|photoshoot|exhibition|camera)\w*\b",
 "print-deliverable":r"\b(?:book|poem|writer|comic|cook|photo|photography|artwork|recipe|memoir|poetry|literature|tradition|illustrat|publishing|imprint)\w*\b",
}
title_rules={k:re.compile(v,re.I) for k,v in titles.items()}
protected=re.compile(r"(?i)\b(?:game\w*|gamify|rpg|rpgs|play\s*test\w*|table[ -]top|hex\w*|map(?:s|ped|ping)?|cartograph\w*|role\s*play\w*|dungeon\w*|fantasy|quest\w*|miniatur\w*|figurine\w*|rules?\s*books?|game\s*boards?|dice|scenario\w*|interactive)\b")
blocked_items=re.compile(r"(?i)\b(?:thank(?:s|\s*you)?|signed\s+post(?:card|er)|name\s+in\s+credits|stickers?|certificate|merchandise|discount|personal\s+message|shout[ -]?out|acknowledg\w*|lunch\s+with|a\s+meet\s+and\s+greet)\b")
def main():
 by=defaultdict(Counter)
 out=[]
 audit=defaultdict(list)
 with sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True) as db:
  groups=defaultdict(list)
  for rid,pid,n,_ in db.execute('select id,project_id,name,amount from item'):
   if pid in pending and isinstance(n,str) and n.strip():groups[pid].append((rid,tidy(n)))
  cats=dict(db.execute('select id,slug from category'))
  for ident,ts,title,blurb,catid,url in db.execute('select id,launched_at,name,blurb,category_id,url_project from project'):
   items=groups.get(ident)
   if not items or not ts:continue
   y=pending[ident]
   if datetime.fromtimestamp(ts,timezone.utc).year!=y:continue
   by[y]['pending_with_item_records']+=1
   cat=(cats.get(catid) or '').split('/')[0]
   title,blurb=tidy(title),tidy(blurb)
   if len(title)<3 or len(blurb)<15 or not KS.match(url or ''):continue
   alltext=title+' '+blurb+' '+' '.join(text for _,text in items)
   if protected.search(alltext) or PROTECT.search(alltext) or RG.search(alltext) or PROTECTED.search(alltext) or guard.search(title+' '+blurb):continue
   for rule,p in rules.items():
    if cat not in base_categories[rule] or not title_rules[rule].search(title+' '+blurb):continue
    for rid,name in items:
     if blocked_items.search(name):continue
     if p.fullmatch(name):
      out.append((y,ident,rule,rid))
      by[y][rule]+=1
      audit[rule].append((sha256(str(ident).encode()).hexdigest()[:10],ident,title,blurb,name,url))
      break
    else:continue
    break
 out.sort()
 (root/'item-matches.json').write_text(json.dumps(out))
 (root/'item-audit.json').write_text(json.dumps({k:sorted(v)[:16] for k,v in audit.items()},ensure_ascii=False))
 (root/'item-summary.json').write_text(json.dumps(by))
 print(len(out),Counter(r[2] for r in out))
if __name__=='__main__':main()
