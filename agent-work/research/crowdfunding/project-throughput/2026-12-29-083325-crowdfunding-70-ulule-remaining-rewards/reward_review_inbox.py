"""List exact reward spans that can corroborate an authored scope decision."""
import argparse
import json
from pathlib import Path
import re
from screen import norm

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('captures',type=Path)
parser.add_argument('--limit',type=int,default=80)
parser.add_argument('--ignore',type=Path)
args=parser.parse_args()
ignore=set()
if args.ignore and args.ignore.exists():
    ignore={int(line.split('\t',1)[0]) for line in args.ignore.read_text().splitlines() if line}
body=args.captures.read_bytes().split(b'\n')[:-1]
lead=re.compile(r"\b(roman|edition|anthologie|film|musique|concert|spectacle|album|association|festival|boutique|produire|cinema|cafe|atelier|manga|photographie|patisserie|exposition|restaurant|documentaire|librairie|livre|couture|vetements|accessoires|reparer|renover|restauration|marque|cooperative|entreprise)\b")
item=re.compile(r"\b(edite|dedicac\w*|dvd|blu.ray|mp3|cd|vinyle|broche|relie|imprime\w*|exemplaire|projection|generique|inauguration|representation|repas|cadeau gourmand|seance|atelier|laque|metal|tissu|coton|artisan\w*|photograph\w*)\b")
guard=re.compile(r"\b(jeu[x]? de roles?|hexcrawl|ttrpg|rpg|gamebook|jdr|jeu[x]? de plateau|jeu[x]? de cartes|dnd|hexag\w*|carte de la region)\b")
def compact(line,length=160):
    return ' '.join(line.split())[:length]

rows=[]
for line in body:
    r=json.loads(line)
    if r['native_id'] in ignore or not r.get('reward_details'):
        continue
    headline=r['title']+' '+r['pitch']
    own=[p for f in ('description','description_funding') for p in r['fields'][f]['paragraphs']][:8]
    points=[]
    for o in r['reward_details']:
        for j, paragraph in enumerate(o['paragraphs'],1):
            t=norm(paragraph)
            if len(t)<18 or 'remerciements' in t and not item.search(t):
                continue
            score=len(set(lead.findall(t)))+2*len(set(item.findall(t)))
            if score:
                points.append((score,o['position'],j,compact(paragraph)))
    if not points or guard.search(norm(' '.join([headline,*own]))):
        continue
    score,n,j,p=max(points)
    score+=2*len(set(lead.findall(norm(headline))))
    why=next((compact(t,165) for t in own if lead.search(norm(t))), '')
    rows.append((score,r['native_id'],n,j,compact(r['title'],66),compact(r['pitch'],86),why,p))
for _,i,n,j,title,pitch,narrative,p in sorted(rows,reverse=True)[:args.limit]:
    print(i,n,j,title,pitch,narrative,p,sep='\t')
