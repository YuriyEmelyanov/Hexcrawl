import re
from screen import *
a=json.loads(path("boom-audit.json").read_text())
q={r["native_id"] for r in json.loads(path("boom-queue.json").read_text()) if r['reason']=="offer_still_insufficient"}
r=[]
for f in a["input_refs"]["older"]:
 for x in rows(path(f)):
  if x["native_id"] not in q: continue
  t=" ".join(normalized(x[k]) for k in ("title","pitch"))
  keys=r"\b(?:театр\w*|кино\w*|фильм\w*|альбом\w*|кино\w*|клип\w*|приют\w*|ремонт\w*|стади\w*|турнир\w*|реставраци\w*|видеоигр\w*|приложени\w*|обув\w*|парфюм\w*|фестивал\w*|школ\w*|детск\w*|экологи\w*|уборк\w*|произво\w*|съ\w*мк\w*|больниц\w*|диагност\w*|волонт\w*|спорт\w*|музык\w*|концерт\w*|фото\w*|публикац\w*|издани\w*|книг\w*|журнал\w*)\b"
  if re.search(keys,t):
   r.append(x)
u=[]
a=json.loads(path("ulule-audit.json").read_text())
q={x["native_id"] for f in root.glob("*225644*decisions-*.ndjson") for x in rows(f)}
for x in rows(path(a["original_hold_ref"])):
 if not path(x["archive"]).exists() or x['reason']!="no_verified_single_deliverable_and_cost" or x["native_id"] in q: continue
 t=" ".join(normalized(x[k]) for k in ("title","pitch"))
 if re.search(r"\b(?:film|fictions?|fictionnel|fictionnelle|album|spectacle|marathon|soins|ecole|chantier|humanitaire|scouts?|basket|motocross|kitesurf|badminton|ski|skate|snowboard|[dt]rail|chorale|tournage|clip|documentaire|theatre|courts?.metrage|web.serie|recettes?|biere|epicerie|restaurant|handisport|ferme|orphelinat|inondations|rehabilitation|renovation|restauration|sterilisation|pompiers|veterinaires?|installation|chocolaterie|cuisine|publication|roman|edition|refuge|exposition|concert|trophees?|championnat|competition|impression|festival|vinyle)\b",t):
  u.append(x)
for name,data in [('interesting-boom',r),('interesting-ulule',u)]:
 print(name,len(data))
 with path(name+".txt").open("w") as f:
  for x in data:
   print(x["native_id"],x["title"],x["pitch"],sep=" | ",file=f)
