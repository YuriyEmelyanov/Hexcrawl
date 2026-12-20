"""Re-review previously pending Planeta originals where the funded social action is explicit."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import csv,gzip,json,re,unicodedata

root=Path(__file__).parent
before=root.parent/'hx1725'
raw=Path('plarchive/plset_ver_014.tsv')
data=list(csv.DictReader(raw.open(encoding='utf-8-sig'),delimiter='\t'))
# Strong purpose terms for this corpus. Applied only to funded action in a brief or title.
rules={
 'sports-equipment-or-event':r'(?:спортивн\w*\s+(?:инвентар\w*|соревновани\w*|площадк\w*|тренажер\w*|турнир\w*|фестивал\w*)|спортивност\w*\s+фестивал\w*|турнир\w*\s+по\s+(?:волейбол\w*|футбол\w*|хокке\w*|фехтовани\w*|плавани\w*|баскетбол\w*))',
 'animal-care':r'(?:стерилизац\w*\s+(?:бездомн\w*\s+)?(?:кошек|собак|животн\w*)|корм\w*\s+для\s+(?:бездомн\w*\s+)?(?:кошек|собак|животн\w*)|приют\w*\s+(?:для\s+)?(?:кошек|собак|бездомн\w*\s+животн\w*))',
 'medical-treatment-or-therapy':r'(?:курс\w*\s+(?:физическ\w*\s+|двигательн\w*\s+|слухов\w*\s+)?реабилитаци\w*|реабилитационн\w*\s+(?:оборудовани\w*|инвентар\w*|заняти\w*|курс\w*)|'
   r'средств\w*\s+на\s+(?:лечени\w*|операци\w*|реабилитаци\w*)|оплат\w*\s+(?:курс\w*\s+)?(?:лечени\w*|реабилитаци\w*|операци\w*)|покупк\w*\s+(?:лекарств\w*|медицинск\w*\s+оборудовани\w*|ортопедическ\w*\s+приспособлени\w*))',
 'arts-and-performance':r'(?:почин\w*\s+(?:музыкальн\w*\s+инструмент\w*|рояль)|(?:создан\w*|съ[её]м\w*|снять|показ\w*)\s+(?:(?:нов\w*|наш\w*|образовательн\w*)\s+){0,2}(?:документальн\w*\s+фильм\w*|короткометражн\w*\s+фильм\w*)|'
   r'(?:издани\w*|печат\w*)\s+(?:сборник\w*\s+стих\w*|медицинск\w*\s+пособи\w*|кулинарн\w*\s+книг\w*)|(?:благотворительн\w*\s+концерт\w*|музыкальн\w*\s+фестивал\w*))',
}
compiled={k:re.compile(r'\b'+p+r'\b') for k,p in rules.items()}
hard=re.compile(r'гекс|hexcrawl|настольн\w*\s+(?:ролев\w*|игр\w*)|ролев\w*\s+игр\w*|игротек\w*|dungeons\s+and\s+dragons|d\s*&\s*d|сеттинг\w*|карт\w*\s+(?:регион\w*|мира)|картограф\w*|tabletop\s+rpg|мастер\w*\s+подземели\w*')
purpose=re.compile(r'\b(?:средств\w*|финанс\w*|издани\w*|сбор\w*|помог\w*|помощ\w*|необход\w*|куп\w*|созда\w*|снять|поддерж\w*|благотвор\w*|проект\w*|оплат\w*|пожертв\w*)\b')
def norm(v):return ' '.join(unicodedata.normalize('NFKC',v or '').casefold().replace('ё','е').split())
out=[]; count=defaultdict(Counter); held=Counter()
for ln in gzip.open(before/'planeta-charity.tsv.gz','rt'):
 route,date,v,idx,archive_page=ln.rstrip().split('\t')
 if not v.startswith('U:'):continue
 o=data[int(idx)-1]
 y=int(date[:4]);count[y]['pending_before']+=1
 brief=norm((o.get('Title') or '')+' '+(o.get('Briefly') or ''))
 desc=norm(o.get('Description'))
 if len(brief)<15 or hard.search(brief+' '+desc):held['map_game_or_mixed']=held['map_game_or_mixed']+1;continue
 if not purpose.search(brief+' '+desc[:570]):held['no_funded_action_language']+=1;continue
 for rule,rx in compiled.items():
  m=rx.search(brief)
  if not m:continue
  out.append({'native_id':route,'platform':'Planeta.ru','launch_date':date,'year':y,'decision':'excluded','rule':rule,
      'tsv_logical_row':int(idx),'source_catalogue_archive_page_sha256':archive_page,
      'prior_ledger_verdict':v,'locator':'Original creator title and short pitch; documented dated joined public campaign card'})
  count[y][rule]+=1
  break
 else:held['no_specific_funded_action_in_brief']+=1
packet=root/'planeta-intents-ledger.json.gz'
packet.write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
summary={'by_year':count,'delta':len(out),'exact_unique_routes':len({r['native_id'] for r in out}),
         'unresolved':held,'source_file_sha256':sha256(raw.read_bytes()).hexdigest(),'ledger_sha256':sha256(packet.read_bytes()).hexdigest()}
assert summary['exact_unique_routes']==summary['delta']
(root/'planeta-intents-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(summary)
