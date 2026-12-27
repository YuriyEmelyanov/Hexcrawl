"""Round-three validated phrase clusters motivated by early archive frequencies."""
from components13 import guard, root, HOLD, MIX, sensitive, ambig
from collections import defaultdict
from hashlib import sha256
import re, json, sqlite3
rules = {
'watch or wearable hardware': (
 r'\b(?:automatic (?:wrist)?watches?|mechanical (?:wrist)?watches?|men.s watch|women.s watch|diver.s watch|dive watch|watch movement|watch straps?|watch bands?|swiss (?:movement|automatic|quartz)|watchmaking|horology|wristwatch)\b',
 r'\b(?:quartz|chronograph|tachymeter|bezel|automatic|movement|water resistance|swiss made|watch (?:strap|band|case)|timepiece|horology|machined case|\d+mm|hands and dial|wrist|power reserve|sapphire glass|sapphire crystal|japanese movement|lug width|adjustable clasp|self winding)\b'),
'fixed broadcast presentation': (
 r'\b(?:podcasts?|video series|video podcast|youtube channel|talk show|web show|radio program|radio station|radio show|sketch comedy|comedy series|variety show|stand[- ]up comedy|theatre show|comedy festival|television series|online series|web television)\b',
 r'\b(?:episodes?|filming|studio|recording|costumes|scripts?|running time|hosted by|weekly|every week|guests?|interview\w*|hosts?|photoshoots?|season \d+|pilot episode|comedians?|illustrat\w*|equipment|microphones?|first season|second season|filmmakers?|independent theatre|edinburgh fringe|ticket holders)\b'),
'identified printed format and use': (
 r'\b(?:colou?ring (?:books?|pages)|coffee table (?:books?|publication)|self[- ]publish\w+|picture books?|lifestyle magazine|nonfiction book|non[- ]fiction book|short stor(?:y|ies)|graphic novels?|trade paperback|greeting cards?)\b',
 r'\b(?:childrens?|children.s|adults|kids?|illustra\w+|readers?|based on (?:the |a )?true story|education\w*|short stor(?:y|ies)|first edition|second volume|original artwork|photos?|photo shoot|books?|artwork|animals|positive affirmations|ink drawings?|historical|travel photographs?|poems|documentary|portrait|art history|photographers?|art exhibition|story about|for anyone to color|letterpress|send to friends|birthdays|blank inside|envelopes)\b'),
'fashion collection or care consumable': (
 r'\b(?:street ?wear|active ?wear|spring(?:/| and | )summer (?:collection|line)|clothing lines?|clothing collection|fashion brand|fashion design|fashion shows?|fashion magazines?|knitting patterns?|shapewear|fashion line|pre[- ]tied bow ties?|skin ?care|body ?care|lip balms?|organic soaps?|shaving soap|nail polish)\b',
 r'\b(?:fabrics?|recycled|manufactur\w+|designs?|for women|socks|shirts?|shoes|tailoring|apparel|runway|catwalk|makeup|shampoos?|lotions?|hair|sensitive skin|sheabutter|shea butter|ingredients?|clothes|cotton|printed tees|pattern sizes|lightweight|fittings|linens?|footwear|essential oils|natural fibers|material|sewing|textile)\b'),
'fixed cooking or hospitality': (
 r'\b(?:potato salad|coffee delivery|gluten free|fast food|street food|lemonade stand|bbq business|organic food|food business|catering business|cold pressed|taproom|microbrewery|restaurant chain|vegan menu|breakfast cafe)\b',
 r'\b(?:recipes?|food trucks?|chef|taste|cook(?:s|ing)?|restaurant|lunch|dinner|takeout|produce|serve|bakery|bottles?|allergens|pizza|salad|ingredients|restaurants?|community kitchen|raw fruit|vegetables|farm|local organic|drinks?)\b'),
'named purpose in mobile or online app': (
 r'\b(?:website|application|app|platform|network|smartphones?)\b',
 r'\b(?:watch (?:sports highlights|live concerts)|book (?:salon appointments|hotel rooms|music lessons)|find (?:doctors|a trainer|a therapist|local produce|rentals|food trucks|a parking space|local farmers|preschools|restaurants near you)|track (?:your )?(?:calories|exercise|blood sugar|work hours|time spent on projects|mileage|power consumption|pets|payroll)|trim your videos|edit your photos|learn a (?:new |foreign )?language|organize your photos|sell your clothes|find people to date|share your workout|book a table|connect renters with|check medication interactions)\b'),
'defined screen genre or referential party deck': (
 r'\b(?:visual novel|fighting game|survival horror game|point and click|action platform game|side scrolling|top down shooter|match three puzzle|endless runner|cards against humanity|apples to apples)\b',
 r'\b(?:for (?:the )?pc|steam release|nintendo|xbox|android|ios|windows|linux|macos|game engine|multiple endings|digital download|visual novel|voice acting|computer screen|levels? to complete|each level|on screen|on itch|[a-z] cards|card backs|adult party game|play alone or with friends)\b'),
'plastic metal or wood consumer product': (
 r'\b(?:multi[- ]?tool|challenge coins?|christmas tree|toilet paper|steel bottle|outdoor cooler|waterproof phone case|bike case|portable speakers?|candle holders?|handmade wallets?|artisanal earthenware)\b',
 r'\b(?:stainless steel|machined|hand made|handmade|hand crafted|reusable|lightweight|plastic[- ]free|collapsibl\w+|cast in|carbon fib(?:er|re)|water resistant|wooden|recycl\w+|sustainbl\w+|ergonom\w+|eco friendly|travel|camping|survival kit|reduce waste|at home|workshop|packaging)\b')
}
rules = [(tag,re.compile(a,re.I),re.compile(b,re.I)) for tag,(a,b) in rules.items()]
rpg=re.compile(r'\b(?:warhammer|figurines|scenario|storytelling|narrative system|rules engine|interactive book|game rules|cthulhu|mythos|game content|game designer|game design|immersive theatre|interactive movie|collectible figure|saga|fandom|collectible minifigures|escap\w+ room)\b',re.I)
holds={1570882168,1520035044,1449202955,989346467,369331471,1820735312}
non_rpg_subject=re.compile(r'\b(?:horror|comedy|drama|true crime|actual crime|history|photograph\w+|artists?|music|jazz|pop|fashion|sports?|football|baseball|basketball|fitness|science|politics|education|college|children|local stories|chefs?|cuisine|food|cultur\w+|motherhood|parents?|community|current events|world news|first responders|wildlife|health|gardening|entertainers?|athletes?|celebrities|business|artwork|architecture|spiritual\w*|christian\w*|faith|daily life|everyday issues|musicians?|poetry|journalism|disability|student|learning|radio drama|screenwriters?)\b',re.I)
ambiguous_non_screen=re.compile(r'\b(?:game[rs]?|games|gaming|geek\w*|nerd\w*|interactive|role\s+play|campai[g]n setting|dice|treasure maps?|hexagon\w*|monsters|demons|demonology|battle maps?|retro role|board\s*games?)\b',re.I)
holds.update([185511438, 201719375, 580098139, 699056727, 700978524, 701685595, 824104024, 855007248, 908985331, 953696285, 957465420, 1220226246, 1221458374, 1568752522, 1568915008, 1627057240, 1639713694, 1712385165, 1722411208, 1835296153, 1855700417, 1859110869, 1994498424, 2048272315])  # Distinct native IDs with the same normalized author pitch.

def main():
 matches,held=defaultdict(list),set()
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
      if i in guard: continue
      txt=t+' '+p
      # Incompatible entertainment and ordinary game formats are permitted only with both signals.
      if MIX.search(txt) or ambig.search(txt) or sensitive.search(txt) or rpg.search(txt) or re.search(r"\b(?:relaunch|re[- ]launch|second attempt)\b",txt,re.I):
         held.add(i);continue
      if len(p.split())<7 or t.casefold().strip()==p.casefold().strip():continue
      for tag,entity,detail in rules:
         e=entity.search(p) or entity.search(t)
         if not e:continue
         if not tag.startswith('defined screen') and (HOLD.search(txt) or ambiguous_non_screen.search(txt)):continue
         if tag == 'fixed broadcast presentation' and not non_rpg_subject.search(txt):continue
         d=next((x for x in detail.finditer(p) if x.group().casefold() not in e.group().casefold()),None)
         if not d:continue
         if tag.startswith('defined screen') and re.search(r'\b(?:cards?|party)\b',d.group(),re.I) and not re.search(r'cards against humanity|apples to apples',e.group(),re.I):continue
         matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+d.group()))
         break
    parts,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
      if i in held or i in holds or i not in matches:continue
      ar,ix,day,t,p,c,tag,proof=matches[i][0]
      key='early' if date[:4]<='2018' else 'later'
      parts[key].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
      audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in parts.items():
    (root/('pass13-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass13-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({name:len(rows) for name,rows in parts.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
