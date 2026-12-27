"""Use substantively independent Kickstarter profile pitches joined to the campaign itself."""
import json,re,sqlite3,unicodedata
from collections import Counter,defaultdict
from hashlib import sha256
from review_stock import HOLD,canon,digits,root
import review_profile
from affirmative_offers import decide as explicit_product
from second_rules import TYPES
from stocked_portfolio import prior_ids

REVIEW_RULES={k:(cat.split(','),re.compile(rx,re.I)) for k,(cat,rx) in TYPES.items()}
CROSS_PROMO=re.compile(r"(?i)\b(?:our\s+next\s+kickstarter|our\s+new\s+campaign|another\s+campaign|late\s+pledge|missed\s+(?:this|the\s+campaign)|visit\s+our\s+store|on\s+pre.order|pre.order\s+here|we.re\s+back\s+with|kickstarter\s+coming\s+soon|follow\s+us\s+on)\b")
EXTRA_HOLD=re.compile(r"(?i)\b(?:5e|dungeons?|roll\s*20|foundry\s+vtt|hexcrawl|regional\s+map|party\s+sheet|encounter\s+cards?|map\s+maker|dice|carto\w*|worldbuilding|role[\s-]*playing|rpg|game\s+master|sandbox)\b")

def normalize(value):
    s=unicodedata.normalize('NFKC',value or '').casefold()
    return tuple(re.findall(r"[^\W_]+",s))

def profile(row):
    if row.get('profile_name') and row.get('profile_blurb'):
        return str(row['profile_name']),str(row['profile_blurb'])
    if row.get('profile'):
        try:
            d=json.loads(row['profile']) if isinstance(row['profile'],str) else row['profile']
        except (ValueError,TypeError):
            return '',''
        if isinstance(d,dict):
            return d.get('name') or '',d.get('blurb') or ''
    return '',''

def adjudicate(t,b,cat):
    if m:=review_profile.classify_text(t,b,cat,True):
        return m
    if m:=explicit_product(t,b,cat):
        return m[:2]
    full=' '.join((t+' '+b).split())
    for name,(categories,rx) in REVIEW_RULES.items():
        if cat.split('/')[0] in categories and (m:=rx.search(full)):
            return name,m.group()
    return None

def main():
    review_profile.WEB_ARCHIVES.update(json.loads((root/'third-snapshots.json').read_text()))
    chosen=set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        anchors={r[0]:r[1:] for r in db.execute('select id,utc,url,anchor_source,anchor_row from project where protected=0')}
    guard=prior_ids()
    for name in ('creator-purpose-early','creator-purpose-later','explicit-form-early','explicit-form-later'):
        guard.update(json.loads(l)[0] for l in (root/(name+'.ndjson')).open())
    out=defaultdict(list)
    audit=defaultdict(list)
    seen=set()
    protected=set()
    pending={}
    steps=Counter()
    for src,index,row,date,url,cat in review_profile.feeds():
        nid=digits(row.get('id'))
        if nid not in anchors or nid in guard or not url:
            continue
        t,b=(row.get('name') or '').strip(),(row.get('blurb') or '').strip()
        pt,pb=profile(row)
        if not pt or not pb or not t or not b:
            continue
        s=normalize(t)
        if len(s)<2 or s!=normalize(pt):
            continue
        if not canon(url) or canon(url)!=canon(anchors[nid][1]) or date[:10]!=anchors[nid][0][:10]:
            continue
        seen.add(nid)
        if HOLD.search(t+' '+b+' '+pb) or EXTRA_HOLD.search(t+' '+b+' '+pb) or review_profile.OTHER_PROTECTED.search(t+' '+b+' '+pb):
            protected.add(nid)
            continue
        if nid in pending or CROSS_PROMO.search(pb):
            continue
        a=set(normalize(b))
        p=set(normalize(pb))
        if min(len(a),len(p))<5 or len(p-a)<4 or len(a&p)/max(1,len(a|p))>=.8:
            continue
        if adjudicate(t,b,cat):
            continue
        m=adjudicate(t,pb,cat)
        if m:
            pending[nid]=(src,index,date[:10],t,cat,pb,b,m)
    for nid,(src,idx,day,t,cat,pb,b,(tag,phrase)) in sorted(pending.items()):
        if nid in protected:
            continue
        date,url,archive,ix=anchors[nid]
        batch='independent-profile-early' if date[:4]<='2018' else 'independent-profile-later'
        out[batch].append([nid,date,src+':profile_blurb',idx,url,day,t,cat,tag,phrase,archive,ix])
        audit[tag].append((sha256(str(nid).encode()).hexdigest()[:10],nid,t,phrase,b,pb))
        steps[src]+=1
    for name,rows in out.items():
        (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
    (root/'profile-independent-audit.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in audit.items()},ensure_ascii=False,indent=2))
    print({'same_title_and_route':len(seen),'retained_for_potential_game_or_hex':len(protected),'decisions':{k:len(v) for k,v in out.items()},'by_snapshot':dict(steps)})

if __name__=='__main__':
    main()
