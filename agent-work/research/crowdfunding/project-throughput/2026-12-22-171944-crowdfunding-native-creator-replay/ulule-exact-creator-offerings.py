"""Find new reproducible exclusions by jointly examining the native title and pitch."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import random
import re
from urllib.parse import urlsplit
from importlib.machinery import SourceFileLoader

here=Path(__file__).parent
native=SourceFileLoader("native",str(here/"171944_ulule_tags.py")).load_module()
protect=re.compile(r"\b(?:jeu[x]?|game|gaming|rpg|r[ôo]le|interacti\w+|escape\s+room|ttrpg|hex|g[ée]n[ée]r\w+ de carte|dragons?|d[od]njon\w*|wargame|modulaire|m[ée]di[ée]val.fantastique|livre.jeu|livre dont vous [êe]tes|choisis ton aventure)\b",re.I)
rules=[
 ("recording_artist_material_and_stage",r"\b(?:album|disque|vinyle|45.tours|33.tours|EP|enregistrement|studio|CD|single|clip)\b",r"\b(?:chansons?|groupe de (?:rock|pop|jazz|metal|musique)|orchestre|musicien(?:ne)?s?|pianiste|chant(?:eur|euse)s?|concerts?|r[ée]p[ée]titions|pistes audio|compositions originales|[ée]couter|rock alternatif|folk acoustique|soul music)\b","Creator identifies a record, studio or release and the performer, recording material, or concert context."),
 ("filmed_work_and_production_process",r"\b(?:film|long.m[ée]trage|court.m[ée]trage|documentaire|cin[ée]ma|web.s[ée]rie|tournage|clip)\b",r"\b(?:tournage|post.production|cin[ée]matographique|r[ée]alis[ée] (?:par|en)|projection|d[ée]cors du film|sc[ée]nario (?:de film|original)|prises de vue|[ée]quipe (?:technique|du film|de tournage)|acteurs?|com[ée]dien(?:ne)?s?|festival de films?|cam[ée]ras?|cin[ée]aste|film[ée] (?:en|[àa]))\b","The creator names audiovisual work and a concrete filming, post-production, screening or film crew activity."),
 ("staged_programme_confirmed",r"\b(?:th[ée][âa]tre|spectacle|concert|op[ée]ra|sc[èe]ne|tourn[ée]e|pi[èe]ce de th[ée][âa]tre)\b",r"\b(?:com[ée]dien(?:ne)?s?|musicien(?:ne)?s?|metteur en sc[èe]ne|mise en sc[èe]ne|jou[ée]e? au th[ée][âa]tre|repr[ée]sentations publiques|repr[ée]sentations au|festival de danse|billets de concert|costumes de sc[èe]ne|chor[ée]graph(?:e|ie)|danse contemporaine|compagnie de th[ée][âa]tre|programmation musicale)\b","The funded offer is a stage or music performance with named staging, production or performer context."),
 ("concrete_material_class_and_publication",r"\b(?:livre|ouvrage|publication|impression|fanzine|revue|manuel|magazine|[ée]dit(?:er|ion)|bande dessin[ée]e|BD|manga|recueil|exemplaires)\b",r"\b(?:po[ée]sie|po[èe]mes|recettes? de (?:cuisine|p[âa]tisserie)|cahier de recettes|livre de cuisine|reportages?|essai politique|presse locale|roman graphique|bande dessin[ée]e autobiographique|bandes? dessin[ée]es? humoristiques?|photos? argentiques?|[ée]dition journalistique|sant[ée] mentale|revue scientifique|livre photo(?:graphique)?|artbook|monographie)\b","The project pitch identifies publication or printing and names the concrete non-interactive subject or fixed medium."),
 ("specific_non_game_practical_delivery",r"\b(?:cr[ée]ation|ouverture|reprise|achat|installation|am[ée]nagement|restauration|r[ée]novation|financ(?:ement|er)|r[ée]fection)\b",r"\b(?:food.truck|camion.pizza|four [àa] pain|mat[ée]riel (?:agricole|apicole|m[ée]dical)|abri (?:pour |des? )(?:chats?|chiens?|animaux|chevaux)|brasserie artisanale|exploitation agricole|serre mara[îi]ch[èe]re|[ée]picerie (?:fine|solidaire|bio)|restaurant (?:v[ée]g[ée]tal|solidaire)|caf[ée] associatif|cabinet v[ée]t[ée]rinaire|four de potier)\b","The creator names an acquisition, repair, opening or build and a specific physical business, equipment or welfare facility.")
]
rules=[(n,re.compile(a,re.I),re.compile(b,re.I),why) for n,a,b,why in rules]
def match(title,pitch):
    if not pitch or len(pitch)<20 or protect.search(title+" "+pitch) or native.GAME_GUARD.search(title+" "+pitch) or native.VISUAL_HOLD.search(title+" "+pitch):
        return None
    for name,purpose,context,why in rules:
        purpose_in_title=purpose.search(title)
        context_in_pitch=context.search(pitch)
        purpose_in_pitch=purpose.search(pitch)
        context_in_title=context.search(title)
        pair=(purpose_in_title,context_in_pitch) if purpose_in_title and context_in_pitch else (purpose_in_pitch,context_in_title)
        if all(pair):
            return name,why,[m.group(0) for m in pair]
    return None

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive",type=Path)
    p.add_argument("already",type=Path)
    p.add_argument("legacy",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    prior_ids=set(json.loads(a.already.read_text()))
    old=json.loads(a.legacy.read_text())
    prior_ids.update(int(x["project_media_namespace_id"]) for x in old if str(x.get("project_media_namespace_id","")).isdigit())
    prior_slugs={x["native_route"] for x in old if x.get("native_route")}
    pages=sorted(native.decode_pages(a.archive.glob("ulule-2026-12-22-tag-*-offset-*.json")),key=lambda x:(x["requested_tag_id"],x["meta"]["offset"]))
    baseline={row["id"]:row for page in native.decode_pages(a.archive.glob("ulule-public-catalogue-2026-12-22-offset*.json")) for row in page["projects"]}
    ids=defaultdict(list)
    slugs=defaultdict(set)
    signatures=defaultdict(set)
    for page in pages:
        for row in page["projects"]:
            ids[row["id"]].append((page,row))
            slugs[row.get("slug")].add(row["id"])
            key=native.signature(row)
            if all(key):
                signatures[key].add(row["id"])
    for row in baseline.values():
        slugs[row.get("slug")].add(row["id"])
        key=(native.normalize(row.get("title") or ""),native.normalize(row.get("subtitle") or ""))
        if all(key):
            signatures[key].add(row["id"])
    batch=[]
    audit={}
    for nid,positions in ids.items():
        page,row=positions[0]
        day=row.get("date_start")
        slug=row.get("slug")
        all_text=" ".join(v for k,v in row.items() if isinstance(v,str) and k.startswith(("name_","subtitle_")))
        if nid in prior_ids or slug in prior_slugs or not day or not ("2010-01-01"<=day<"2026-12-04"):
            continue
        if not slug or len(slugs[slug])!=1 or len(signatures[native.signature(row)])>1 or urlsplit(row.get("absolute_url") or "").path.rstrip("/").rsplit("/",1)[-1]!=slug:
            continue
        if not all(rr["id"]==nid and rr.get("date_start")==day and rr.get("slug")==slug and rr.get("finished") and native.signature(rr)==native.signature(row) for _,rr in positions):
            continue
        if nid in baseline and (baseline[nid].get("date_start")!=day or baseline[nid].get("slug")!=slug):
            continue
        if protect.search(all_text) or native.GAME_GUARD.search(all_text):
            continue
        title=native.localized(row,"name") or ""
        pitch=native.localized(row,"subtitle") or ""
        hit=match(title,pitch)
        if hit:
            name,basis,spans=hit
            batch.append({"platform":"Ulule","native_id":nid,"title":title,"launch_utc":day,
             "launch_year":datetime.fromisoformat(day).year,"canonical_url":row["absolute_url"],"source_url":page["source_url"],
             "source_locator":{"requested_tag_id":page["requested_tag_id"],"offset":page["meta"]["offset"],"fields":["date_start","id","name_<lang>","subtitle_<lang>","absolute_url"]},
             "status":"E:ulule_original_pitch_"+name,"basis":basis,"creator_text_evidence_terms":spans,"found_in_prior_global_archive":nid in baseline})
            audit[nid]=(title,pitch,name)
    a.output.write_text(json.dumps({"rows":batch,"audit":audit},ensure_ascii=False))
    print(len(batch),Counter(x["status"] for x in batch))
    for nid in random.Random(331).sample(list(audit),min(75,len(audit))):
        print(nid,repr(audit[nid]))

if __name__=="__main__":
    main()
