import re, json, pathlib, hashlib
root=pathlib.Path('.')
sha=hashlib.sha256((root/'pt3-character.pdf').read_bytes()).hexdigest()
assert sha=='4400d79d88581fb701c394a95d8207d6f59c5122a81c4c1121b4046e7a4f66c0'
table={(int(a),int(b)):s for a,b,s in re.findall(r'(?<!\S)([1-6])\s{2,}([1-6])\s{2,}(\D.*?)\s*$',(root/'pt3-table.txt').read_text(),re.M)}
lines=(root/'pt3-rows.txt').read_text().splitlines()
idx=[(i,x) for i,x in enumerate(lines) if x in table.values()]
code=json.loads(re.search(r' = (\[.*\]);', (root/'src/crowsPT3.ts').read_text(),re.S)[1].strip().replace('},\n]','}\n]'))
norm=lambda s:re.sub(r'[^a-z0-9]', '',s.lower())
assert len(idx)==len(table)==len(code)==36
details={}
for j,(i,n) in enumerate(idx):
   raw=' '.join(lines[i+1:idx[j+1][0] if j+1<len(idx) else len(lines)]).split('Advancement')[0]
   details[n]=re.search(r'Characteristic at 2: (.*?) Stamina: (\d+) Trait: (.*?) Expertises: (.*?) Equipment: (.*)',raw).groups()
for i,c in enumerate(code):
   a,b=divmod(i,6);n=table[a+1,b+1]
   assert c['name']==n
   char,sta,trait,skill,kit=details[n]
   bt=['mind','strength','agility'] if char=='Any' else char.lower().split(' or ')
   assert set(bt)==set(c['boost']) and int(sta)==c['stamina'] and norm(trait)==norm(c['trait']) and norm(skill)==norm(c['skills'])
   array=[]
   spell=False
   for entry in kit.strip().lower().replace('repair take, shape','repair, take shape').split(','):
      part=entry.strip()
      if part.startswith('spellbooks:'):
         spell=True;part=part.split(':',1)[1].strip()
      match=re.fullmatch(r'(.*?) \(([0-9]+)\)',part)
      name,quantity=(match[1],int(match[2])) if match else (part,1)
      if name=='extra knife': name='knife'
      if name in ['50 extra gold coins','50 gold coins']: name='gc';quantity=50
      array.append([('spellbook · ' if spell else '')+name,quantity])
   assert [(norm(k),q) for k,q in array]==[(norm(k),q) for k,q in c['kit']],n
print(json.dumps({'booklet_sha256':sha,'pages':[1,2,3,4,5,6],'ordered_pairs':36,'characteristic_choices':36,'stamina':36,'traits':36,'specialties':36,'equipment_and_quantities':36,'normalizations':['spellbooks to named items','extra knife to +1 knife','gold coins to gc','parenthetic quantities','Transmuter split the source punctuation typo by the spell list']},indent=2))

