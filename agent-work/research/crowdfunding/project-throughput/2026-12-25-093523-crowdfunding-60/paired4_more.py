"""Specific physical, food and publication nouns corroborated by two authored fields."""
import json,re,sqlite3
from collections import defaultdict,Counter
from hashlib import sha256
from pathlib import Path
from review_stock import root
from pass4 import guard,HOLD

hold=re.compile(r"(?i)\b(?:combinations?\s+for\s+role\s+play|campaign\s+companion|terrain\s+tiles?|tile\s+set|paper\s+figures|for\s+gaming|classic\s+fantasy|dungeon|game\s+book|gaming|native\s+maps?|map\s+tools?|game\s+map|collector.s\s+rulebook|fantasy\s+system|retro\s+gaming|board\s+games?|miniatures?|story\s+generator|hex\s*map|map\s+generator|geographic\s+editor)\b|桌遊|桌游|六角格|テーブルトーク")
group={
 'ordinary sport and activity equipment':('design,technology,fashion,crafts',
   'yoga blocks,fitness jump rope,pilates reformer,grip socks,weights bench,dumbbell,workout bench,chin up bar,'
   'hiking poles,hiking backpack,ski gloves,winter gloves,snow gloves,pocket umbrella,golf glove,golf ball,golf bag,'
   'fishing rod,fishing net,skateboard wheels,grip tape,swimming goggles,pool noodle,swim fins,snowboard,'
   'surf board,stand up paddleboard,basketball shoes,running shoe,tennis racket,tennis ball,squash racket,'
   'bike pedals,bicycle helmet,helmet light,waterproof shoes,cycling jersey,cycling gloves,bike trainer,'
   'bike storage,roof rack,car seat,car seat cushion,hiking chair,camping stool,camping table,folding stool,distress whistle,'
   'portable hammock,sport sunglasses,sun hat,ski goggles,balaclava,heated gloves,beanie hat,leg warmers'),
 'named desk, kitchen, pet or garden item':('technology,design,crafts,food,art,photography',
   'butter dish,sugar bowl,food scale,silicone spatula,oil dispenser,wine aerator,wine opener,bottle opener,wine rack,'
   'can holder,can cooler,toothbrush stand,cooking thermometer,pet bowl,cat litter box,litter box,cat scratching post,'
   'dog toy,dog leash,cat toy,pet carrier,pet harness,dog collar,dog bed,kitty litter,feeding bowl,'
   'irrigation controller,watering can,gardening gloves,weed puller,branch trimmer,pruning shears,soil sensor,'
   'plant pots,drain plug,barbecue tongs,popcorn maker,ice maker,slow cooker,bread machine,wok pan,'
   'stationery kit,mechanical pencil,pen holder,mouse pad,lightbox,light box,document holder,clipboard,'
   'filing cabinet,office desk,wall calendar,desk calendar,desk mat,laptop sleeve,screen cleaner,monitor arm,'
   'earphone cable,power strip,hdmi switch,usb stick,screen protector,battery charger,battery holder,'
   'led desk lamp,interior light,closet light,bike mirror,photoshoot backdrop,lens filter,camera flash,'
   'alarm clock,wall clock,analog clock,shaving razor,beard balm,hair brush,toothpaste tube,trimmer kit,hair clipper,digital kitchen scale'),
 'named everyday family textiles or goods':('fashion,art,design,crafts',
   'linen shirt,denim jeans,denim jacket,summer dress,flower dress,formal dress,wrap dress,sundress,')
}
group['named everyday family textiles or goods']=(group['named everyday family textiles or goods'][0],
   group['named everyday family textiles or goods'][1]+'dress shirt,hooded jacket,windproof jacket,cycling clothing,'
   'performance socks,skirt,gloves,swim shorts,board shorts,round sunglasses,jacket zipper,leather case,'
   'garment bag,weekender bag,camera bag,camera backpack,handmade purse,reusable bag,canvas bag,laptop bag,'
   'cotton scarf,wool blanket,linen blanket,linen sheet,bed sheet,bed cover,pillow case,pillowcase,cashmere scarf,'
   'skincare products,skin care products,face cream,lip balm,face wash,beauty products,leather boot,'
   'tennis shoes,moccasins,loafer shoes,dress shoes,pointe shoes,hair ties,hair clips,breastfeeding bra,nursing bra,'
   'hair extensions,silk bonnet,wedding dress,flower crown,baby sling,child carrier,baby bag,'
   'buttons for coats,smart glasses,nursing cover,bath robe,robe for women,mittens for kids')
group['specific printed, recorded or prepared food format']=('food,publishing,comics,journalism,photography,music,film & video,film-video',
    'cooking classes,food trailer,gelato shop,bread oven,olive oil,vegan cheese,vegan cookies,cheesecake,cheese curds,'
    'cake pops,protein powder,almond milk,gourmet popcorn,gourmet marshmallows,pizza dough,gluten free bread,frozen yogurt,'
    'short film,concert film,student film,fan film,feature film,live dvd,educational video,local radio,radio station,'
    'picture books,book of photographs,photo book,collection of poems,poetry collection,poetry book,anthology of poems,'
    'documentary photography,dance film,music festival,radio documentary,travel documentary,commercial film,'
    'children book,children s book,musical play,investigative reporting,investigative documentary,journalism project')

def normal(value):
    return ' '.join(re.findall(r"[^\W_]+",value.casefold()))

def token_pattern(words):
    options=sorted({normal(v) for v in words.split(',') if normal(v)},key=lambda word:-len(word))
    return re.compile(r'\b(?:'+ '|'.join(re.escape(v) for v in options)+r')\b')

compiled={k:(cat.split(','),token_pattern(terms)) for k,(cat,terms) in group.items()}
for name in ('purpose4-early','purpose4-later','curated4','curated4-held','paired4-early','paired4-later'):
    for row in map(json.loads,(root/(name+'.ndjson')).open()):
        guard.add(row[0] if isinstance(row,list) else row['native_id'])

with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    matches,held={},set()
    for i,ar,ix,day,t,p,c in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
        if i in guard:continue
        txt=t+' '+p
        if HOLD.search(txt) or hold.search(txt):
            held.add(i);continue
        if i in matches or len(re.findall(r'[^\W\d_]+',p))<4:continue
        nt,np=normal(t),normal(p)
        for tag,(cat,pattern) in compiled.items():
            if c.split('/')[0] not in cat:continue
            if (m:=pattern.search(nt)) and re.search(r'\b'+re.escape(m.group())+r'\b',np):
                matches[i]=(ar,ix,day,t,p,c,tag,m.group())
                break
    batches=defaultdict(list)
    audit=defaultdict(list)
    for i,date,u,src,idx,flag in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches:continue
        if i in {817803070, 213672513}:continue
        if matches[i][-1] in {'fan film','children s book','picture books'}:continue
        ar,ix,day,t,p,c,tag,n=matches[i]
        name='paired4-more-early' if date[:4]<='2018' else 'paired4-more-later'
        batches[name].append([i,date,ar,ix,u,day,t,c,tag,n,src,idx])
        audit[tag].append([sha256(str(i).encode()).hexdigest()[:12],i,t,n,p])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
(root/'paired4-more-audit.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()},flush=True)
