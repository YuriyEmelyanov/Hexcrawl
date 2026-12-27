"""Resolve positive craft, audio, exhibition and device formats using short descriptions."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import gzip,json,re
from pending import pending_ids,source_rows
from review import KS,tidy
from explicit_media import core_guard,other_game_guard

root=Path(__file__).parent
families={
 'consumer-electronics-dedicated-use':({'technology','design','music','photography'},
  r'(?:digital[- ]to[- ]analog\s+convert(?:er|or)|(?:portable|desktop)\s+DAC|headphone\s+(?:amplifier|preamp|splitter)|'
  r'hi[ -]fi\s+(?:headphone|amplifier|speaker|audio)|studio\s+(?:monitor\s+speaker|microphone|audio\s+interface|stereo\s+speakers?)|'
  r'(?:mechanical|capacitive|backlit)\s+(?:computer\s+)?keyboard|ergonomic\s+(?:computer\s+)?mouse|'
  r'(?:usb[ -]?c|magsafe|qi2|wireless)\s+(?:travel\s+|magnetic\s+|car\s+)?(?:charging\s+station|car\s+mount|phone\s+charger|wall\s+charger)|'
  r'(?:keyless|fingerprint|wi[- ]fi)\s+(?:door\s+lock|garage\s+door\s+opener)|'
  r'home\s+(?:energy\s+monitor|heating\s+controller)|(?:portable|rechargeable|battery[- ]powered)\s+'
  r'(?:air\s+pump|vacuum\s+cleaner|espresso\s+maker|earbud\s+charger|coffee\s+maker))'),
 'household-fashion':({'fashion','design','crafts','technology','food','art'},
  r'(?:peeler\s+for\s+(?:vegetables|potatoes)|silicone\s+(?:baking\s+mold|spatula|oven\s+mitt)|'
  r'(?:collapsible|folding|telescoping)\s+(?:shopping\s+cart|grocery\s+cart|clothes\s+rack|laundry\s+basket|dish\s+rack)|'
  r'wireless\s+(?:baby\s+monitor|doorbell)|biodegradable\s+(?:toothbrush|phone\s+case|nappies|toilet\s+paper)|'
  r'(?:recycled|reusable|washable)\s+(?:diapers|nappies|shopping\s+bags|sanitary\s+products|menstrual\s+pads|cotton\s+rounds)|'
  r'(?:vegan|plant[- ]based)\s+leather\s+(?:shoes|boots|bag|wallet|belt|purse)\w*|'
  r'(?:spice\s+grinders?|soap\s+dispensers?|candle\s+holders?|sink\s+organizers?|dish\s+drying\s+rack)|'
  r'(?:fine\s+wooden\s+bowls?|hand[- ]turned\s+(?:pens?|wooden\s+bowls?|vases?)|'
  r'bath\s+(?:and|&)\s+body\s+(?:line|products)|hand[- ]dyed\s+(?:yarns?|skeins?)|'
  r'beard\s+and\s+body\s+care|cuticle\s+oil|zero\s+waste\s+cosmetic\w*)|'
  r'(?:ready[- ]to[- ]wear|ready\s+to\s+wear)\s+(?:brand|line|collection|fashion))'),
 'single-medium-craft':({'crafts','fashion','design','art'},
  r'(?:(?:soft|hard|glitter|gold[- ]plated|colored|coloured|limited[- ]edition|cute)\s+){1,3}enamel\s+(?:lapel\s+)?pins?|'
  r'(?:original|colorful|colourful|hand\s+drawn|vinyl|waterproof|acrylic|decorative|kawaii|holographic|die[- ]cut)\s+'
  r'(?:sticker\s+(?:sheets?|sets?|packs?|bundles?|collection)|charms?(?:\s+for\s+(?:keychains?|phone\s+straps?))|'
  r'keychains?|earrings?|postcards?)|'
  r'(?:hard\s+enamel\s+(?:badge|keychain)|embroidery\s+(?:sewing\s+patterns?|samplers?)|fabric\s+patch\s+set)'),
 'radio-or-audio':({'music','journalism','art','theater','film & video','publishing'},
  r'(?:low[- ]power\s+FM|FM\s+community|community\s+FM|independent\s+FM)\s+(?:station|radio|broadcast)|'
  r'(?:community|local|student|independent|non[- ]profit|volunteer[- ]run)\s+(?:internet\s+|digital\s+|FM\s+)?radio\s+broadcast\w*|'
  r'(?:music|documentary|science|history|true[- ]crime|comedy|classical\s+music|folk\s+music)\s+radio\s+(?:series|show|programme|program)|'
  r'(?:public\s+radio\s+documentary|live\s+concert\s+recording|classical\s+guitar\s+recording|chamber\s+music\s+(?:recording|concert)|'
  r'podcast\s+(?:about|on)\s+(?:economics|renewable\s+energy|professional\s+football|baseball|college\s+sport\w*|climate\s+science|recovery\s+from\s+addiction))'),
 'unambiguous-live-performance':({'theater','dance','music','art','film & video'},
  r'(?:comedy\s+|dance\s+|theat(?:er|re)\s+|musical\s+|solo\s+|ballet\s+|puppet\s+)'
  r'(?:show|rehearsal|recital|production)\s+(?:at|in|to)\s+(?:the\s+)?(?:Edinburgh\s+Fringe|Camden\s+Fringe|Brighton\s+Fringe|'
  r'Carnegie\s+Hall|Lincoln\s+Center|Royal\s+Albert\s+Hall)|'
  r'(?:debut|premiere|perform\w*|present\w*|showing)\s+(?:an?\s+|the\s+|our\s+)?(?:'
  r'dance\s+recital|ballet\s+production|baroque\s+opera|chamber\s+opera|dance\s+performance|modern\s+dance\s+piece)|'
  r'(?:experimental|public|student|independent|school)\s+(?:dance\s+|ballet\s+)?choreograph\w*\s+(?:exhibit\w*|show|recital)'),
 'explicit-single-book-format':({'publishing','art','photography','comics','crafts','journalism'},
  r'(?:full[- ]color|full[- ]colour|paperback|hardcover|spiral[- ]bound|new\s+original|children[’\x27]s?|adults?\s+only|'
  r'activity\s+and|mandala|educational)\s+(?:adult\s+|kids[’\x27]?\s+|bilingual\s+)?colou?r(?:ing)?\s+book|'
  r'(?:author[’\x27]s\s+|the\s+first\s+|illustrated\s+|bilingual\s+|deluxe\s+|annotated\s+|abridged\s+)?(?:collection\s+of\s+(?:sonnets|poems|personal\s+essays)|'
  r'recipe\s+(?:book|collection)|illust(?:rated\s+)(?:memoir|autobiography)|(?:historic|vintage|reprinted)\s+photographs\s+of\s+\w+)|'
  r'(?:book|manual)\s+(?:to|on|about|teaching)\s+(?:teaching\s+)?(?:french\s+grammar|organic\s+gardening|medical\s+ethics|'
  r'small[- ]batch\s+baking|beekeeping|piano\s+theory|hand[- ]quilting|crocheting|ukulele\s+chords)'),
 'unambiguous-licensed-fiction-print':({'publishing','comics'},
  r'(?:new\s+|second\s+|newly\s+illustrated\s+|annotated\s+|deluxe\s+|limited[- ]edition\s+)?(?:'
  r'collection\s+of\s+(?:Sherlock\s+Holmes\s+stories|Jane\s+Austen[’\x27]s\s+letters|(?:vintage\s+)?comics\s+strips)|'
  r'(?:sprayed\s+edges|edge\s+spraying)\s+(?:and\s+)?(?:with\s+)?(?:hardcovers?|paperbacks?)|'
  r'(?:hardcover|paperback)\s+(?:edition|omnibus)\s+(?:of|collecting)\s+(?:the\s+)?(?:'
  r'romance\s+(?:novels?|trilogy)|graphic\s+novel|poetry\s+collection|(?:Sherlock\s+Holmes|Pride\s+and\s+Prejudice)\s+(?:novels?|stories?)))'),
}
patterns={k:(cs,re.compile(r'\b(?:'+rx+r')\b',re.I)) for k,(cs,rx) in families.items()}
guard=re.compile(r"(?i)\b(?:hex\w*|rules|RPG|world\s*building|game\w*|miniatur\w*|dice|hand[- ]drawn\s+map|"
 r"territor\w*|navigat\w*|interactive|companion\s+(?:app|book|rules)|(?:game|action)\s+figures?|"
 r"role(?:playing|\s*playing)|original\s+settings|world\s+building|tabletop|tokens?|"
 r"physical\s+components|modular\s+(?:tile|terrain))\b")
def screen(c,t,b,u):
 t,b=tidy(t),tidy(b)
 if len(t)<3 or len(b)<20 or not KS.match(u):return
 all_text=t+' '+b
 if guard.search(all_text) or core_guard.search(all_text) or other_game_guard.search(all_text):return
 for kind,(groups,rx) in patterns.items():
  if c.split('/')[0] in groups and (m:=rx.search(b)):return kind,m.group(),m.start()
def main():
 decisions=[]
 audit=defaultdict(list)
 scanned=Counter()
 prior=pending_ids()
 for n in ('explicit-matches.json','item-matches.json','game-matches.json','hex-all.json','media-matches.json'):
  for row in json.loads((root/n).read_text()):
   prior.pop(row['id'] if isinstance(row,dict) else row[1],None)
 recent=root/'recent-plan.json.gz'
 if recent.exists():
  with gzip.open(recent,'rt') as stream:
   for row in json.load(stream)['jobs']:prior.pop(row[0],None)
 for ident,y,i,c,t,b,u in source_rows(prior):
  scanned[y]+=1
  if e:=screen(c,t,b,u):
   tag,m,start=e
   decisions.append([y,ident,tag,i,start])
   audit[tag].append([sha256(str(ident).encode()).hexdigest()[:10],ident,t,b,m,c])
 decisions.sort()
 (root/'catalog-matches.json').write_text(json.dumps(decisions))
 (root/'catalog-audit.json').write_text(json.dumps({tag:sorted(s)[:22] for tag,s in audit.items()},ensure_ascii=False))
 (root/'catalog-summary.json').write_text(json.dumps({'scanned_by_year':scanned,'candidates_by_rule':Counter(a[2] for a in decisions)}))
 print(len(decisions),Counter(a[2] for a in decisions))
if __name__=='__main__':main()
