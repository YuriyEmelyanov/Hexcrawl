"""Prioritize uniquely sourced Ulule pitches for direct human decision checks."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from importlib import import_module
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

root=Path(__file__).parent
native=import_module("171944_ulule_tags")
early=import_module("2308_ulule_concrete_media")
older=json.loads((root.parent/"0924-ulule-historical-id-registry.json").read_text())
known=set(json.loads((root/"1917-final-ulule-known.json").read_text()))
known.update(json.loads((root/"r4-recent-ulule-already-decided.json").read_text()))
known.update(int(r["project_media_namespace_id"]) for r in older if str(r.get("project_media_namespace_id","")).isdigit())
prior_routes={r.get("native_route") for r in older}
for filename in ("r4-ulule-explicit-candidates.json","r4-ulule-specific-candidates.json",
                 "r4-ulule-cultural-candidates.json","r5-ulule-raw-candidates.json","r5-ulule-descriptions-new.json","r5-ulule-prioritised-review.json","r5-ulule-prioritised-review-next.json","r5-ulule-prioritised-review-third.json","r5-ulule-prioritised-review-fourth.json","r5-ulule-prioritised-review-fifth.json","r5-ulule-prioritised-review-sixth.json","r5-ulule-prioritised-review-seventh.json","r6-ulule-ranked.json","r6-ulule-ranked-2.json"):
    known.update(r["native_id"] for r in json.loads((root/filename).read_text()))
items=defaultdict(list)
routes=defaultdict(set)
signatures=defaultdict(set)
for path in sorted(root.glob("ulule-tag-*-offsets-*.json.gz")):
    with gzip.open(path,"rt") as source:
        for page in json.load(source):
            for r in page["projects"]:
                items[r["id"]].append((path.name,page["source_url"],page["meta"]["offset"],r))
                routes[r.get("slug")].add(r["id"])
                signature=native.signature(r)
                if all(signature):
                    signatures[signature].add(r["id"])
usable=[]
for nid,repeats in items.items():
    first=repeats[0][-1]
    date,slug,link=first.get("date_start"),first.get("slug"),first.get("absolute_url")
    if (nid in known or slug in prior_routes or not slug or not date or not link or not first.get("finished")
        or not "2010-01-01"<=date<"2026-12-04" or len(routes[slug])!=1 or urlsplit(link).path.strip("/")!=slug
        or len(signatures[native.signature(first)])>1
        or any((r.get("date_start"),r.get("slug"))!=(date,slug) for _,_,_,r in repeats)):
        continue
    all_titles=" ".join(v for _,_,_,o in repeats for k,v in o.items()
                        if k.startswith(("name_","subtitle_")) and isinstance(v,str))
    if early.protect.search(all_titles) or native.GAME_GUARD.search(all_titles):
        continue
    name,url,offset,first=max(repeats,key=lambda t:len(native.localized(t[-1],"subtitle") or ""))
    title=native.localized(first,"name")
    subtitle=native.localized(first,"subtitle")
    if not title or not subtitle or len(subtitle)<30 or native.VISUAL_HOLD.search(title+" "+subtitle):
        continue
    usable.append({"platform":"Ulule","native_id":nid,"launch_year":int(date[:4]),"launch_utc":date,
                   "title":title,"pitch":subtitle,"canonical_url":link,"source_url":url,
                   "source_locator":{"archived_file":name,"offset":offset,"native_id":nid,
                   "fields":["name_<lang>","subtitle_<lang>","date_start","absolute_url","tag"]}})
examples=[
 ("création artistique","exposition photographies tirages vernissage photos artiste galeries photographiques publication libre images impression tableaux vernissage peintures portraits dessins"),
 ("création artistique","livre illustré illustrations récit publication imprimée poésie recueil roman poèmes autobiographie essai littérature édition exemplaires bande dessinée album jeunesse"),
 ("œuvre filmée","participer financement court métrage film documentaire tournage animation projection réalisateur cinéma réalisation illustrations montage audio reportage documentaire diffusion"),
 ("œuvre filmée","un film pour la réalisation scénario tourner film court long métrage documentaire acteur étudiante premier festival cinéma projection film musique et télévision"),
 ("musique et scène","album musique groupe enregistrer disque cd vinyle enregistrement titres premier second nouvel production scène pressage bande originale concert studio"),
 ("musique et scène","théâtre pièce comédiens spectacle musical danse théâtre coulisses costumes mise en scène reconnaissance artiste représentation musique public festival billets créons troupe"),
 ("activité artisanale et alimentaire","financer une ferme pédagogique et une boulangerie ouvrir produire pain pâtisserie produits artisanaux locaux torréfaction restaurant cuisine food truck bio circuits courts fruits"),
 ("activité artisanale et alimentaire","microbrasserie artisanale bière brasseur brassage première fermentation bouteilles création de brasserie bière installation brasserie financer brassage machines"),
 ("service pratique","projet de construction rénovation soutien de proximité construction école association familles et enfants bénévoles humanitaire collecte de matériel rénovation travaux construction de locaux"),
 ("service pratique","collecte bourse équipement transports médicaments assistance aux personnes handicapées enfants accès alimentation scolarité bénévolat restauration domicile insertion travail études accompagnement logistique"),
 ("activité artisanale et alimentaire","financement matériel stagiaires machine à tricoter céramique poterie artisanat boutique vêtements couture création textile local") ,
 ("service pratique","atelier nouvelles activités restauration meubles artisanat éducation écoles formation coaching logement sport cours événements spécialiste activité sportive apprentissage matériel"),
]
texts=[row["title"]+" "+row["pitch"]+" "+row["pitch"] for row in usable]
vectorizer=TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,max_features=110000,dtype=np.float32)
x=vectorizer.fit_transform(texts+[doc+" "+doc for _,doc in examples])
scores=(x[:-len(examples)] @ x[-len(examples):].T).toarray()
ranked=defaultdict(list)
for row,vals in zip(usable,scores):
    i=np.argmax(vals)
    value=round(float(vals[i]),5)
    if value>=0.075:
        ranked[examples[i][0]].append((value,row))
rows=[]
for kind,group in ranked.items():
    for value,row in sorted(group,key=lambda x:x[0],reverse=True)[:35]:
        rows.append(dict(row,topic=kind,similarity=value))
rows.sort(key=lambda r:(r["topic"],-r["similarity"],r["native_id"]))
(root/"r6-ulule-ranked-3.json").write_text(json.dumps(rows,ensure_ascii=False))
print("text rows",len(usable),"candidates",len(rows),Counter(r["topic"] for r in rows))
