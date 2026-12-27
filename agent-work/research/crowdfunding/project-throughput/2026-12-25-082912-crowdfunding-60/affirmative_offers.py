"""Resolve specific physical and service offers in pinned Kickstarter creator descriptions."""
import importlib
import json
import re
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from review_stock import HOLD, canon, digits, history, root
import review_profile

new_snapshots=json.loads((root/'third-snapshots.json').read_text()) if (root/'third-snapshots.json').exists() else {}
review_profile.WEB_ARCHIVES.update(new_snapshots)
previous_overlay=('profile-offers','prepared-offers','specific-early','specific-later','alternate-offers','multilingual-purpose')
categories={
    "wearable_or_personal": ({"fashion","design","crafts","art"}, r"(?:t[ -]shirts?|hoodies?|sneakers?|sandals?|slippers?|socks|leggings|swimsuits?|sports bras?|underwear|headbands?|wallets?|tote bags?|necklaces?|earrings?|bracelets?|eyeglasses|sunglasses|wristwatches?|handbags?|scarves|neckties|sweaters|joggers|sweatshirts|backpacks?|wool hats?)"),
    "physical_household": ({"design","technology","crafts","food","art"}, r"(?:air purifiers?|air filters?|water filters?|water purifiers?|water bottles?|coffee mugs?|coffee machines?|espresso machines?|cutlery sets?|cookware sets?|cooking pans?|frying pans?|kitchen knives|chef.s knives|kitchen scales?|smart kettles?|shower heads?|desk lamps?|sunrise alarm clocks?|door locks?|iron pans?|cutting boards?|storage containers?|shoe racks?|dish racks?|makeup brushes|makeup bags?|soap bars?|shampoo bars?|scented candles?|beeswax wraps|furniture cushions?|picture frames?|nursery blankets?)"),
    "physical_sport_or_travel": ({"design","technology","fashion"}, r"(?:camping tents?|sleeping bags?|camping beds?|camping stoves?|camping chairs?|camping hammocks?|duffel bags?|hydration packs?|bicycle helmets?|bike helmets?|bicycle saddles?|bike saddles?|cycling shoes|bicycle racks?|bicycle locks?|bike locks?|scooter helmets?|electric skateboards?|surfboards?|paddleboards?|fishing reels?|adjustable dumbbells|fitness bands?|resistance bands|jump ropes?|yoga mats?|gym bags?|ski goggles)"),
    "specific_hardware": ({"technology","design","photography"}, r"(?:usb hubs?|charging docks?|charging cables?|charging adapters?|power banks?|portable monitors?|laptop stands?|tablet stands?|microphone stands?|microphone mounts?|wireless microphones?|desk microphones?|workout headphones|guitar pedals?|guitar tuners?|phone lenses?|camera gimbals?|camera straps?|camera tripods?|phone tripods?|camera drones?|fpv drones?|weather stations?|soldering stations?|soldering irons?|digital multimeters?|air quality monitors?|blood pressure monitors?|smoke detectors?|headlights?|bike lights?|bicycle lights?|work lights?|flashlights?|headlamps?|garden lights?|dental irrigators?)"),
    "actual_food_offer": ({"food"}, r"(?:coffee beans|bakery|food stall|coffee roastery|ice cream shop|juice bar|soda bar|baking mixes|barbecue sauces?|chilli sauces?|chili sauces?|chocolate bars?|protein bars?|kombucha brewery|craft distillery|food delivery service|vegan catering|tea shop|farmers market|commercial kitchen|meal prep service|pizza oven|beehives?|honey farm|cheese shop|bottled juice|bottled iced tea)"),
    "non_game_app": ({"technology","design"}, r"(?:language learning|meal planning|appointment booking|expense tracking|workout logging|running training|recipe management|household budgeting|plant identification|grocery delivery|restaurant booking|contactless tipping|pet care|alarm clock|pomodoro timer|inventory management|split bills|bird identification|reminder app|password manager|bookkeeping|accounting software|job search)"),
}
# The noun alone may be an incidental item. Require direct article or product
# description in the title or an offer phrase in the creator pitch.
describe=r"(?:a|an|the|our|my|your|new|first|handmade|handcrafted|custom|customized|customizable|customisable|lightweight|compact|portable|repairable|foldable|folding|sustainable|reusable|insulated|eco.friendly|waterproof|wireless|adjustable|ergonomic|recycled|rechargeable|artisanal|patented|smart|electric|vegan|modular|organic|specially designed|solar.powered|limited.edition)"
offer=r"(?:i.m|we.re|we\s+are|i\s+am|introducing|developed|designed|invented|made|create|launch|fund|manufacture|produce|buy|build|open|reopen|purchase|support\s+the\s+production\s+of|help\s+us\s+(?:launch|open|produce|build))"
prepared={}
for name,(cats,noun) in categories.items():
    markers=rf"\b{describe}\s+(?:[\w-]+\s+){{0,2}}(?P<item>{noun})\b"
    verb=rf"\b{offer}\s+(?:[\w-]+\s+){{0,5}}(?P<item>{noun})\b"
    prepared[name]=(cats,re.compile(markers,re.I),re.compile(verb,re.I))
extra_hold=re.compile(r"(?i)\b(?:wilderness\s+exploration|worldbuilding\s+tool|roll\s*20|foundry\s+vtt|gms?\s+screen|regional\s+travel\s+rules|regional\s+map|battle\s*map|5th\s+edition|5e|d\s*100|osr|gaming\s+accessor\w*|adventure\s+scenarios?|gaming\s+table|game\s+accessor\w*|map\s+creation|hexagon\w*|fate\s+core|roleplaying\w*)\b|桌遊|桌游|六角格|テーブルトーク")
ambiguous_bundle=re.compile(r"(?i)\b(?:but also|also includes|comes bundled with|combo with|stretch goal|coupled with)\b.{0,50}\b(?:game|map|adventure|kit|tiles?)\b")
software=re.compile(r"(?i)\b(?:mobile|android|ios|web|iphone|smartphone)\s+(?:software|application|app)\b|\b(?:application|app)\s+for\b")

def decide(title,pitch,category):
    if len(title)<3 or len(re.findall(r"[^\W\d_]+",pitch))<6:
        return None
    if ambiguous_bundle.search(pitch):
        return None
    name,pitch=" ".join(title.split())," ".join(pitch.split())
    for code,(cats,marker,verb) in prepared.items():
        if category.split('/')[0] not in cats:
            continue
        if code=='non_game_app' and not software.search(name+' '+pitch):
            continue
        a=marker.search(pitch)
        v=verb.search(pitch)
        title_hit=marker.search(name)
        if title_hit and re.search(r'(?i)\b'+re.escape(title_hit['item'])+r'\b',pitch):
            return code,title_hit.group(),title_hit['item']
        if v:
            return code,v.group(),v['item']
        if a and a.group().lower().split()[0] not in {'a','an','the','your'}:
            return code,a.group(),a['item']
    return None

def main():
    observed,guard,historical_routes=history()
    inputs=sorted(root.glob('kickstarter-*.ndjson'))+[root/(name+'.ndjson') for name in previous_overlay]
    for path in inputs:
        guard.update(json.loads(row)[0] for row in path.open())
    days,routes,source_routes=defaultdict(set),defaultdict(set),defaultdict(set)
    protected,witness,anchor=set(),{},{}
    coverage=Counter()
    for archive,index,row,date,url,category in review_profile.feeds():
        key=digits(row.get('id'))
        route=canon(url)
        if key and route:
            routes[route].add(key)
        if not key or key in guard or key not in observed or not ('2010' <= date[:4] <= '2026') or date >= '2026-12-04':
            continue
        days[key].add(date[:10])
        if len(observed[key])!=1 or int(date[:4]) not in observed[key]:
            continue
        if route:
            source_routes[key].add(route)
            if archive!='wood':
                anchor.setdefault(key,(date,url,archive,index))
        t,b=(row.get('name') or '').strip(),(row.get('blurb') or '').strip()
        profile=(row.get('profile_blurb') or '').strip() if digits(row.get('profile_project_id'))==key else ''
        all_text=' '.join((t,b,profile))
        if HOLD.search(all_text) or review_profile.OTHER_PROTECTED.search(all_text) or extra_hold.search(all_text):
            protected.add(key)
            continue
        if key not in witness and (match:=decide(t,b,category)):
            witness[key]=(archive,index,date[:10],t,category,b,match)
    batches=defaultdict(list)
    audit=defaultdict(list)
    for key,(ar,index,day,t,cat,b,(rule,proof,item)) in witness.items():
        if key in protected or len(days[key])!=1 or len(source_routes[key])!=1 or key not in anchor:
            continue
        date,url,archive,ix=anchor[key]
        route=canon(url)
        if (routes[route] | historical_routes.get(route,set())) != {key}:
            continue
        batch='concrete-early' if int(date[:4])<=2018 else 'concrete-later'
        batches[batch].append([key,date,ar,index,url,day,t,cat,rule,proof,archive,ix])
        audit[rule].append([sha256(str(key).encode()).hexdigest()[:10],key,t,proof,b])
        coverage[ar]+=1
    for name,rows in batches.items():
        with (root/(name+'.ndjson')).open('w',encoding='utf-8') as out:
            for r in sorted(rows,key=lambda a:(a[1][:4],a[0])):
                out.write(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n')
    (root/'concrete-audit.json').write_text(json.dumps({typ:sorted(rows)[:16] for typ,rows in audit.items()},ensure_ascii=False,indent=2))
    print(dict(coverage),{name:len(rows) for name,rows in batches.items()},flush=True)

if __name__=='__main__':
    main()
