"""Conservative adjudication of explicit project deliverables in original short descriptions."""
from pathlib import Path
from collections import Counter,defaultdict
import gzip
import json
import re
import hashlib
from pending import pending_ids,source_rows
from review import KS, PROTECT,tidy
from extended import RG
from more_products import PROTECTED

root=Path(__file__).parent
phrase={
 # Only medium and concrete production or delivery language. Match the blurb itself.
 "recorded-music": r"(?:record(?:ing)?|releas(?:e|ing)|produc(?:e|ing)|fund(?:ing)?|complet(?:e|ing)|mix(?:ing)?|master(?:ing)?)\s+(?:(?:my|our|the|this|a|an|in|their|his|her|first|second|debut|new|upcoming|latest|full[- ]length|original|studio|christmas|music|folk|classical|rock|jazz|acoustic|gospel|independent|solo|next|ep|cd|album|and|to|help|finish)\s+){0,7}(?:album|ep|mixtape|music\s+video|vinyl\s+(?:pressing|record)|(?:studio|live|concert)\s+recording|(?:digital|compact)\s+disc|original\s+song)s?\b",
 "nonfiction-print": r"(?:book|guide|manual|textbook|handbook|pamphlet)\s+(?:is|which is|is written|written|for|about|teaches|describes|documenting|on|about how)\s+(?:an?\s+|the\s+|how to\s+|your\s+)?(?:childbirth|pregnancy|breastfeeding|gardening|urban\s+gardening|plant\s+identification|sourdough\s+baking|home\s+cook\w*|breadmaking|gluten[- ]free\s+cooking|personal\s+finance|taxation|retirement\s+planning|piano\s+technique|knitting|leatherwork\w*|quilting|crochet\w*|recovering\s+from\s+(?:cancer|surgery)|mental\s+health\s+recovery)\b",
 "film-production": r"(?:shoot(?:ing)?|film(?:ing)?|edit(?:ing)?|post[- ]production\s+on|screen(?:ing)?|produc(?:e|ing)|direct(?:ing)?|financ(?:e|ing)|fund(?:ing)?)\s+(?:(?:my|our|the|this|their|his|her|first|second|debut|new|upcoming|latest|full[- ]length|original|independent|student|next|feature|short|animated|a|an|completing)\s+){0,7}(?:documentary|feature\s+film|short\s+film|student\s+film|film\s+about|animated\s+short|short\s+animation|scripted\s+(?:film|web\s*series)|television\s+pilot|music\s+video|photographic\s+documentary)\b",
 "local-food-and-drink": r"(?:(?:our|my|a)\s+(?:first\s+|new\s+)?(?:bakery|coffee\s+(?:shop|roastery)|brewery|restaurant|food\s+truck|juice\s+bar|ice\s+cream\s+(?:shop|truck))\s+(?:in|on|will\s+(?:open|serve)|serving|to\s+serve)|(?:open(?:ing)?|launch(?:ing)?|equip(?:ping)?|renovat(?:e|ing)|operat(?:e|ing)|build(?:ing)?)\s+(?:(?:an?|the|our|my|new|first|local|neighbou?rhood|small|community|mobile|vegan)\s+){0,6}(?:bakery|coffee\s+(?:shop|roastery)|brewery|restaurant|food\s+truck|juice\s+bar|ice\s+cream\s+(?:shop|truck)))\b",
 "physical-consumer-use": r"(?:machine[- ]washable\s+(?:blanket|bedding|pet\s+bed)|(?:insulated|leak[- ]proof)\s+(?:lunch\s+box|lunchbox|travel\s+mug|water\s+bottle)|(?:rechargeable|waterproof)\s+(?:bike\s+light|electric\s+toothbrush|flashlight|headlamp)|personalized\s+(?:handbag|wallet|cosmetic\s+bag)|(?:ergonomic|adjustable)\s+(?:desk\s+chair|monitor\s+stand|guitar\s+strap|bike\s+saddle)|(?:replacement|reusable)\s+(?:water\s+filter|coffee\s+filter|produce\s+bag)|(?:modular|compact|foldable|folding)\s+(?:stroller|wheelchair|standing\s+desk|ironing\s+board)|(?:clean|polish|protect)\w*\s+(?:the\s+)?(?:teeth|vehicle\s+paint|engine\s+components|windshield|car\s+windows)|(?:carry|attach|mount|charge|protect)\w*\s+(?:your\s+)?(?:smartphone|iphone|smartwatch|ipad)\b)",
 "standalone-software-use": r"(?:(?:mobile|web|android|ios|desktop)\s+(?:app|application|software)\s+(?:(?:that|which)\s+)?(?:manag\w*|for|track\w*|book\w*|schedul\w*|record\w*|teach\w*)\s+(?:(?:your|a|an|the|and|to|for|share|help|helps|local|online|personal|daily|home)\s+){0,7}(?:dental\s+appointments|grocery\s+shopping|workout\s+routines|sleep\s+patterns|sleep\s+quality|medication\s+reminders|music\s+lessons|school\s+attendance|flights|bank\s+accounts|food\s+orders|restaurant\s+reservations|tax\s+returns|invoices|parking\s+spaces|ride\s+sharing|barber\s+appointments|childcare\s+bookings|calorie\s+intake|pet\s+feeding|physiotherapy))\b",
 "craft-deliverable": r"(?:handmade|hand[- ]crafted|small[- ]batch|hand[- ]sewn|hand[- ]poured|hand[- ]stitched)\s+(?:(?:wooden|leather|ceramic|soy|cotton|wool|natural|scented|vegan|personalized|reusable|fabric|linen|organic|home|pet)\s+){0,3}(?:candles?|soaps?|lip\s+balms?|bath\s+bombs?|cardigans?|socks?|pet\s+beds?|mugs?|salad\s+bowls?|necklaces?|bracelets?|jewel(?:le)?ry|sunglasses|hair\s+accessories|headbands?|wallets?|handbags?|napkins?)\b",
 "specific-stage": r"(?:perform(?:ing|ance\s+of)?|stag(?:e|ing)|premier(?:e|ing)|mount(?:ing)?|produc(?:e|ing)|present(?:ing)?|fund(?:ing)?|support(?:ing)?)\s+(?:(?:my|our|the|their|this|world|first|new|an?|theatrical|original|student|independent|and)\s+){0,6}(?:ballet\s+(?:performance|production|company)|dance\s+(?:performance|recital|production)|stage\s+(?:play|musical|production)|shakespearean\s+production|theatre\s+(?:performance|production)|puppet\s+(?:show|performance)|puppetry\s+performance|piano\s+recital)\b",
 "archived-photo-publishing": r"(?:publish(?:ing)?|print(?:ing)?|creat(?:e|ing)|document(?:ing)?|produc(?:e|ing)|fund(?:ing)?|exhibit(?:ing)?)\s+(?:(?:the|my|our|their|this|an?|new|first|independent|fine[- ]art|original|limited[- ]edition|hardcover)\s+){0,6}(?:photographic\s+(?:exhibition|book|essay|series)|photobook|photo\s+(?:exhibition|essay|book)|film\s+photography\s+book|book\s+of\s+(?:my\s+|our\s+)?photographs)\b",
}
allowed={
 "recorded-music":{'music','film & video','art','dance'},
 "nonfiction-print":{'publishing','journalism','food','crafts'},
 "film-production":{'film & video','journalism','dance','art','photography'},
 "local-food-and-drink":{'food'},
 "physical-consumer-use":{'design','technology','fashion','crafts','food'},
 "standalone-software-use":{'technology','design','food','health'},
 "craft-deliverable":{'crafts','design','fashion','art'},
 "specific-stage":{'dance','theater','music','art'},
 "archived-photo-publishing":{'photography','publishing','art','journalism'},
}
rules={k:re.compile(r'\b(?:'+v+r')',re.I) for k,v in phrase.items()}
guard=re.compile(r"(?i)\b(?:game\w*|gaming|cartograph\w*|map(?:s|ped|ping|maker)?|roleplay\w*|pen\W+paper|"
 r"hex\w*|sandbox|world\s*build\w*|lorebook|dice|figurin\w*|miniatur\w*|interactive|gioc\w*|jeu[x]?|spiel\w*|jueg\w*|"
 r"ruleset|rulebook|kitbash\w*|game\s+screen|fantasy|sci[- ]fi|community\s+gaming|"
 r"adventure\s+(?:book|game|setting)|expand\s+your\s+world)\b")
def screen(c,t,b,u):
 top=c.split('/')[0]
 t,b=tidy(t),tidy(b)
 if len(t)<3 or len(b)<30 or not KS.match(u):return None
 txt=t+' '+b
 if guard.search(txt) or RG.search(txt) or PROTECT.search(txt) or PROTECTED.search(txt):return None
 for key,pattern in rules.items():
  if top in allowed[key] and (m:=pattern.search(b)):
   return key,m.group(),m.start()
 return None
def main():
 judged=[]
 audit=defaultdict(list)
 scanned=Counter()
 for i,y,pos,c,t,b,u in source_rows(pending_ids()):
  scanned[y]+=1
  if result:=screen(c,t,b,u):
   rule,match,anchor=result
   judged.append((y,i,rule,pos,anchor))
   audit[rule].append((hashlib.sha256(str(i).encode()).hexdigest()[:10],i,t,b,c,match))
 judged.sort()
 (root/'explicit-matches.json').write_text(json.dumps(judged))
 (root/'explicit-audit.json').write_text(json.dumps({k:sorted(v)[:14] for k,v in audit.items()},ensure_ascii=False))
 (root/'explicit-summary.json').write_text(json.dumps({'scanned_by_year':scanned,'candidate_by_rule':Counter(a[2] for a in judged)}))
 print(len(judged),Counter(a[2] for a in judged))
if __name__=='__main__':main()
