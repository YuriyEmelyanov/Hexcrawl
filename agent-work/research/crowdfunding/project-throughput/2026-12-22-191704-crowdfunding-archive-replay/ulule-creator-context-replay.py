"""Use explicit project commitments in Ulule's original creator context for open native IDs."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import html
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from importlib.machinery import SourceFileLoader

here = Path(__file__).parent
native = SourceFileLoader("native", str(here/"171944_ulule_tags.py")).load_module()
PURPOSE = re.compile(
    r"\b(?:ce projet (?:consiste|vise|est |a pour but)|cette collecte (?:permet|servira|aidera|est |a pour but)|"
    r"cette campagne (?:permet|servira|aidera|vise|a pour but)|nous (?:souhaitons|voulons|allons|aimerions)|"
    r"je (?:souhaite|veux|vais|lance|compte)|j.aimerais|notre projet (?:est|consiste|vise)|"
    r"(?:financer|publier|imprimer|[ée]diter|distribuer|r[ée]aliser|diffuser|tourner|ouvrir|construire|enregistrer) (?:ce|cet|cette|mon|ma|notre|le|la|un|une|les)|"
    r"(?:with this campaign|with this project|we are raising funds|my project is|we are seeking to|this campaign will))\b",re.I)
PROTECT = re.compile(
    r"\b(?:jeu[x]?|game|games|gamification|jeu de r[ôo]les?|rpg|r[ôo]leplay|ttrpg|ludique|interacti\w+|escape\s+room|hexag\w+|"
    r"hexcrawl|g[ée]n[ée]r\w+ de carte|dragons?|d[od]njon\w*|wargame|modulaire|m[ée]di[ée]val.fantastique|livre.jeu|"
    r"livre dont vous [êe]tes|choisis ton aventure|r[èe]gles de jeu|cartes de jeu|cartographie|roleplaying)\b",re.I)
FIELDS = [
    ("fixed_publication",r"\b(?:livre photo(?:graphique)?|livre de cuisine|ouvrage photographique|recueil de (?:po[èe]mes|po[ée]sie|nouvelles)|journal de voyage|"
     r"papier glac[ée]|bande dessin[ée]e autobiographique|livre illustr[ée]|livre pour enfants|livre papier|revue litt[ée]raire|beau.livre|livre de recettes|"
     r"roman graphique|biographie|autobiographie|roman historique|photobook|poetry collection|cookbook)\b",r"\b(?:livre|book|ouvrage|roman|magazine|journal|recueil|auteur|autrice|recettes?|edition|[ée]dition|impression|exemplaires?|bande dessin[ée]e|illustr[ée]|photograph\w+|po[ée]sie|tirage|po[èe]mes|publication|reliure)\b"),
    ("screen_or_audio",r"\b(?:court.m[ée]trage|long.m[ée]trage|film documentaire|podcast documentaire|serie documentaire|s[ée]rie sonore|reportage vid[ée]o|"
     r"album studio|disque vinyle|production sc[ée]nique|tourn[ée]e musicale|[ée]mission de radio|short film|feature film|documentary film|studio album)\b",r"\b(?:film|cin[ée]ma|podcast|projection|tournage|documentaire|s[ée]rie|studio|concert|livraison du disque|spectacle|fiction|court|m[ée]trage|documentary|musique|album|disque|vinyle)\b"),
    ("community_construction",r"\b(?:[ée]cole primaire|salles? de classe|cantine scolaire|ferme p[ée]dagogique|abri pour chiens?|refuge animalier|"
     r"[ée]picerie solidaire|four [àa] pain|jardin partag[ée]|terrain de basket|cabinet v[ée]t[ée]rinaire|r[ée]novation d.un (?:toit|b[âa]timent))\b",r"\b(?:école|atelier|animaux|chiens?|chats?|scolaire|cantine|enfants|travaux|solidarité|refuge|jardin|reconstrui\w*|construction|r[ée]nov\w*|chantier|sportale|sportif|terrain)\b"),
    ("concrete_craft_food",r"\b(?:cr[ée]er (?:une boulangerie|un food truck|une brasserie|une savonnerie)|installation d.un food truck|"
     r"lancement d.une (?:biscuiterie|brasserie|p[âa]tisserie)|ouvrir (?:un restaurant|une [ée]picerie|une boulangerie|un salon de th[ée])|"
     r"fabriquer des (?:savons|bougies parfum[ée]es)|cuisiner des repas|gr[âa]ce [àa] notre four|collecte pour (?:le camion|le four))\b",r"\b(?:restaurant|cuisine|p[âa]tisserie|boulang\w*|torr[ée]fa\w*|camion|food truck|brasserie|[ée]picerie|savon\w*|pains?|biscuit\w*|bougies|mara[iî]ch\w*|lait|alimentaire)\b")
]
FIELDS = [(n,re.compile(a,re.I),re.compile(b,re.I)) for n,a,b in FIELDS]

def parse(path):
    d=json.loads(path.read_text())
    for r in d["rows"]:
        yield d,r

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("known",type=Path)
    parser.add_argument("legacy",type=Path)
    parser.add_argument("output",type=Path)
    a=parser.parse_args()
    known=set(json.loads(a.known.read_text()))
    h=json.loads(a.legacy.read_text())
    known.update(int(x["project_media_namespace_id"]) for x in h if str(x.get("project_media_namespace_id","")).isdigit())
    legacy={x.get("native_route") for x in h}
    rows=defaultdict(list)
    for p in sorted(a.archive.glob("hx1917-ulule-description-*-*.json")):
        for page,r in parse(p):
            rows[r["id"]].append((page,r))
    expected={}
    roster=defaultdict(set)
    signatures=defaultdict(set)
    for p in sorted(a.archive.glob("ulule-2026-12-22-tag-*-offset-*.json")):
        for d in native.decode_pages([p]):
            for x in d["projects"]:
                expected.setdefault(x["id"],set()).add((x.get("slug"),x.get("date_start")))
                roster[x.get("slug")].add(x["id"])
                key=native.signature(x)
                if all(key):
                    signatures[key].add(x["id"])
    decided=[];pending=[];reviewed=Counter();archive_description_count=0
    for k,variants in rows.items():
        page,r=variants[0]
        if k in known or r.get("slug") in legacy:
            continue
        if not (r.get("date_start") and "2010-01-01"<=r["date_start"]<"2026-12-04" and r["finished"] is True):
            continue
        route=urlsplit(r.get("url") or "").path.rstrip("/").rsplit("/",1)[-1]
        if not r["slug"] or route!=r["slug"] or len(roster[r["slug"]])!=1 or expected.get(k)!={(r["slug"],r["date_start"])}:
            continue
        if len({(x["slug"],x["date_start"]) for _,x in variants})!=1:continue
        title=r.get("title") or ""
        pitch=r.get("pitch") or ""
        if len(signatures[native.signature({"lang":"fr","name_fr":title,"subtitle_fr":pitch})])>1:continue
        context=html.unescape(r.get("creator_project_context") or "")
        if len(context)<80:continue
        archive_description_count+=1
        if PROTECT.search(title+" "+pitch+" "+context) or native.VISUAL_HOLD.search(title+" "+pitch):continue
        header=title+" "+pitch
        for label,field,corroborating in FIELDS:
            a1=corroborating.search(header)
            if not a1:continue
            matched=next(((p,m) for p in PURPOSE.finditer(context) for m in field.finditer(context,p.start(),min(len(context),p.end()+96))),None)
            if matched is None:continue
            p,m=matched
            src=page["source_url"]
            phrase=" ".join(context[max(0,p.start()-10):min(len(context), m.end()+38)].split()[:21])
            decided.append(dict(platform="Ulule",native_id=k,title=title,canonical_url=r["url"],source_url=src,source_locator={"requested_tag_id":page["tag"],"offset":page["meta"]["offset"],"fields":["id","date_start","name_<lang>","subtitle_<lang>","description_yourself.<lang>"]},launch_utc=r["date_start"],launch_year=datetime.fromisoformat(r["date_start"]).year,status="E:ulule_original_creator_context_"+label,basis="The original creator describes the funded non-game deliverable in their project commitment, consistent with the named offer in the title or pitch.",pitch=pitch,found_evidence=[a1.group(),p.group(),m.group()],creator_context_excerpt=phrase))
            reviewed[label]+=1
            break
    a.output.write_text(json.dumps({"archive_rows":len(rows),"created_with_longer_context":archive_description_count,"rows":decided,"counts":reviewed},ensure_ascii=False))
    print(len(rows),archive_description_count,len(decided),reviewed)
    for i,r in enumerate(decided[:100]):print(i,r["native_id"],r["title"],"|",r["pitch"],"|",r["creator_context_excerpt"])

if __name__=="__main__":
    main()
