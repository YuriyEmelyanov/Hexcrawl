"""Look for a named deliverable with a second, specific purpose or production signal."""
from pass11 import guard, ambig, MIX, sensitive, HOLD, root
from collections import defaultdict, Counter
from hashlib import sha256
import re, json, sqlite3

for section in ("early","later"):
    for row in map(json.loads,(root/f'pass11-{section}.ndjson').open()):
        guard.add(row[0])

# Signals refer to the product and its use or production, and may match outside
# the corresponding platform category. Mixed-scope pitches still override.
spec = [
    ('film or documentary', r'\b(?:film|movie|documentary|(?:animated|web|anime|tv|television|digital)\s+series|court[- ]m[ée]trage|long[- ]m[ée]trage|documentaire|cortometraje|largometraje|documental|kurzfilm|spielfilm|dokumentarfilm|cortometraggio|documentario)\b', r'\b(?:post[- ]production|cinematograph\w+|filmmakers?|cast and crew|film crew|film festival|shooting in|camera equipment|starring|runtime|voice actors|screenplay|director of photography|premiere at|tournage|acteurs|montage du film|rodar|rodaje|equipo de filmaci[oó]n|festival de cine|dreharbeiten|regisseur\w*|filmfestival|festival del cinema|girare il film)\b'),
    ('music recording or live performance',r'\b(?:album|single|EP|songs|vinilo|[aá]lbum|disco|d[ée]mo|mixtape|concert|Konzert)\b',r'\b(?:music studio|drum tracks|recording studio|vinyl pressing|vinyl records?|pressed on vinyl|record label|recording session|studio time|mastering fees|mixaged?|mixage|enregistrement|en studio|estudio de grabaci[oó]n|grabaci[oó]n|grabar|mezcla y masterizaci[oó]n|tonstudio|studioaufnahme|aufnahme im studio|registrazione in studio)\b'),
    ('food, drink or kitchen', r'\b(?:recipe\w*|menu|caf[ée]|restaurant|bakery|brewery|coffee|beer|juice|cheese|sauces?|vegan|kitchen|boulangerie|cafeter[ií]a|cerveza|brauerei|b[äa]ckerei|birra)\b', r'\b(?:locally sourced ingredients|pasteuri\w+|drinkers?|home brewers?|tea leaves|coffee beans|baking bread|cooking classes|organic produce|commercial kitchen|roasting process|gluten free flours?|ferment\w+|coffee roaster|p[âa]tisserie|brasserie artisanale|bi[eè]re artisanale|productores locales|comida casera|cerveza artesanal|producci[oó]n artesanal|handwerklich gebraut|birra artigianale|cucina professionale)\b'),
    ('wearable garment and fabric construction', r'\b(?:jeans|shirts?|hoodies?|trousers?|socks|underwear|shorts|leggings|jackets?|garments?|clothing|scarves|lingerie|shirts?|womenswear|menswear|pullovers?|hemden|sokken|pantalones|camisetas?)\b', r'\b(?:selvedge|selvage|breathable fabric|wrinkle[- ]resistant|recycled polyester|screen[- ]printing|hand[- ]embroider\w+|twill|vegetable[- ]tanned|hemp fabric|linen fabric|merino wool|machine[- ]washable|organic cotton|double[- ]stitched|garment factory|sewing patterns?|sustainable fabrics?|algod[oó]n org[áa]nico|coton biologique|bio[- ]?baumwolle)\b'),
    ('non-game specific printed publication', r'\b(?:book|magazine|zine|publication|newspaper|photobook|livre|magazine|libro|libri|zeitschrift)\b', r'\b(?:documentary photograph\w*|collection of (?:photograph\w*|interviews|personal essays)|journalistic|war photographer|photojournalis\w+|photo essay|worksheets for teachers|letters from (?:survivors|soldiers)|research interviews|genealog\w+|reporter\w*|reportage photographique|photographies argentiques|entrevistas period[ií]sticas|fotolibro)\b'),
    ('personal care consumer product', r'\b(?:serums?|lotions?|skincare|skin care|cosmetics|shampoo|conditioner|deodorant|razors?|soap|sunscreen|makeup|shaving cream|lip balm|toothpaste)\b', r'\b(?:shea butter|beeswax|oat milk|goat milk|moisturi[sz]\w*|sensitive skin|dry skin|skin types|essential oils|natural ingredients|skin tone|hair follicles|razor blades|face wash|body wash|lather|skin hydration|acne|cosmetic pigments|fragrance[- ]free)\b'),
    ('sport equipment',r'\b(?:bicycle|bike|cyclists?|road cycling|cyclocross|runners?|skiers?|snowboard\w*|surfboards?|skateboards?|ping pong|golf|tennis|swimming|workout|weightlifting)\b',r'\b(?:adjustable straps|aluminu?m frame|carbon fib(?:er|re)|foam padding|training gear|running form|treadmill|wheels and bearings|gear ratio|stainless steel bearings|footplate|helmet straps|strength training|strengthening exercises|cycling jersey|bicycle frames?|kicktails?|fitness routine|fitted binding)\b'),
]
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,a,b in spec]
manual_hold={325725392,1174193998,1710139926,1597120249,758716624,144083877,1274990052,931349716,1741023927,612675822,2102741335}
def main():
    matches,held=defaultdict(list),set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
            if i in guard: continue
            txt=t+' '+p
            if re.search(r'\b(?:game|games|gaming|cthulhu|interactive)\b',txt,re.I) or MIX.search(txt) or ambig.search(txt) or sensitive.search(txt) or HOLD.search(txt):
                held.add(i);continue
            if len(p.split())<8 or t.casefold().strip()==p.casefold().strip():continue
            for tag,entity,detail in rules:
                e=entity.search(p) or entity.search(t)
                d=detail.search(p)
                if e and d and e.group().casefold()!=d.group().casefold():
                    # Entire paired pitch is retained in the source referenced by index.
                    matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+d.group()))
                    break
        parts,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or i in manual_hold or protected or i not in matches:continue
            ar,ix,day,t,p,c,tag,proof=matches[i][0]
            key='early' if date[:4]<='2018' else 'later'
            parts[key].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
    for key,rows in parts.items():
        (root/('pass11more-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'pass11more-audit.json').write_text(json.dumps({tag:sorted(rows)[:30] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in parts.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
