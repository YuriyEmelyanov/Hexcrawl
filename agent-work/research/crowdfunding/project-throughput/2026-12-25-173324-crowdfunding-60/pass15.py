"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3,unicodedata
from hashlib import sha256
for n in ('thirteenth','fourteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
spec={'French named film or recording': ('\\b(?:court\\s+métrage|long\\s+métrage|documentaire|film\\s+documentaire|film\\s+d\\s+animation|clip\\s+musical|websérie|spectacle\\s+vivant|pièce\\s+de\\s+théâtre|premier\\s+album|nouvel\\s+album|premier\\s+ep|disque|concert|tournée)\\b', '\\b(?:tournage|montage|réalisateur|comédiens|comédiennes|figurants|projection|postproduction|post\\s+production|bande\\s+annonce|scénario\\s+de\\s+film|captation|musiciens|studio|enregistrement|mixage|mastering|vinyle|pressage|salle\\s+de\\s+concert|costumes|chorégraphie|répétitions|scène|voix\\s+off|chanteuse|chanteur|guitare|batterie|festival\\s+de\\s+cinéma)\\b'), 'French published reading or physical object': ('\\b(?:livre|roman|recueil|album\\s+jeunesse|bande\\s+dessinée|revue|livret|roman\\s+graphique|poèmes|robe|chaussures|vêtements|baskets|meuble|bougie|bijoux|chaussure|luminaires|tasses|sac|porte\\s+monnaie)\\b', '\\b(?:édition|illustrations|illustrer|imprimer|impression|photographies|littéraire|pages|lecteurs|bibliothèque|exemplaires|écrivain|broché|couverture\\s+rigide|librairies|poésie|papier|coton|artisanale|fait\\s+main|couture|cuir|plâtre|fibres|matériaux|acier|argent\\s+massif|céramique|bois|bougies\\s+parfumées)\\b'), 'French food and ordinary business': ('\\b(?:café|thé|brasserie|épicerie|restaurant|miel|poisson|fromage|boulangerie|pâtisserie|bière|chocolat|biscuit|huile|tisanes|menu|cantine)\\b', '\\b(?:cuisine|restauration|alimentation|apicole|récolte|artisanale|boissons|bios|agricole|fabrication|produits\\s+locaux|ingrédients|brassage|paysans|dégustation|cuisiner|gourmand|gourmande|torréfaction|boire|recettes|four|moulin|commerçants|sans\\s+gluten)\\b'), 'Spanish or Portuguese screen music or publication': ('\\b(?:cortometraje|largometraje|filme|película|documental|documentário|corto|filmación|videoclip|video\\s+musical|primer\\s+disco|álbum|álbuns|disco|canciones|canción|música|musical|libro|novela|poesía|revista|álbum\\s+ilustrado|livro|quadrinhos)\\b', '\\b(?:rodaje|rodar|filmación|cine|cineasta|director|directora|actores|grabación|grabar|grabado|cámara|guionista|mezcla|masterización|estudio|estúdio|banda\\s+sonora|instrumentos|concierto|gira|vinilo|batería|cantante|voz|estudio|imprimir|publicar|publicação|editorial|edición|páginas|lectores|escritora|ilustraciones|ilustrações|poemas|imprenta|encuadernación|fotografía|autor)\\b'), 'German screen music or publication': ('\\b(?:kurzfilm|spielfilm|dokumentarfilm|filmprojekt|film|musikvideo|konzert|album|platte|hörbuch|fotobuch|kinderbuch|roman|buch|kochbuch|gedichtband)\\b', '\\b(?:dreharbeiten|regisseur|schauspieler|filmmusik|drehen|filmfestival|premiere|filmteam|kameramann|aufnahme|aufnahmen|aufnehmen|tonstudio|mischung|vinyl|lieder|band|musiker|gedichte|leser|illustrationen|verlag|druck|drucken|druckkosten|seiten|buchhandel|fotografien)\\b'), 'Italian specific audiovisual or print project': ('\\b(?:documentario|cortometraggio|film|disco|album|canzone|canzoni|videoclip|libro|libri|romanzo|giornale|rivista|fotolibro)\\b', '\\b(?:regista|riprese|girare|cinema|montaggio|attori|proiezione|registrazione|registrare|studio|musica|concerto|fotografie|stampare|stampa|editore|edizione|pubblicare|pagine|copertina|lettori)\\b')}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
risk=re.compile(r'\b(?:bestiar\w*|magie|magia|visual novel|scénario interactif|jeu\w*|jouer|joueurs?|dés|jdr|donjon\w*|cartes?|univers|monstres?|dado\w*|juegos?|jogo\w*|jugar|jugadores?|mapas?|aventura\w*|rollenspiel|rollenspieler|brettspiel|spielregeln|würfel|spielkarte\w*|gioco|giochi|gdr|mappa|avventura|game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worlds?|saga|dice|alternate reality|choose your own|cosplay|interactive|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
def norm(p):
 return ' '.join(re.findall(r"[^\W_]+",p.casefold()))
def main():
 matches,held=defaultdict(list),set()
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
  for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
   if i in guard: continue
   t,p=(unicodedata.normalize('NFC',v) for v in (t,p))
   txt=t+' '+p
   if any(x.search(txt) for x in (MIX,ambig,sensitive,rpg,HOLD,ambiguous_non_screen,risk)):
    held.add(i);continue
   if len(p.split())<9 or norm(t)==norm(p):continue
   language={
    'French':r'\b(?:les|des|une|pour|avec|dans|vous|nous|aux|est|sur|cette|d un|leur)\b',
    'Spanish':r'\b(?:del|para|con|los|las|una|este|esta|por|que|uma|das|com|nos|meu|é)\b',
    'German':r'\b(?:der|die|das|ist|einen|eine|und|oder|mein|mit|für|über|sich)\b',
    'Italian':r'\b(?:dei|della|delle|del|dello|gli|per|con|sua|mio|loro|alla|una|dalla)\b',
   }
   for tag,a,b in rules:
    if len(re.findall(language[tag.split()[0]],p,re.I))<2:continue
    e=a.search(p) or a.search(t)
    if not e:continue
    q=next((x for x in b.finditer(p) if x.group().casefold() not in e.group().casefold() and e.group().casefold() not in x.group().casefold()),None)
    if q and i not in {1797973382,1333158808,777714941}:
     matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+q.group()))
     break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass15-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass15-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass15-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
