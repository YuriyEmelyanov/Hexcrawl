"""Credit original Ulule product and fulfilment statements with independent corroboration."""
import argparse
from collections import Counter, defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
import random
import re
import unicodedata

import reconcile

def rx(part):
    return re.compile(r"\b(?:"+part+r")\b",re.IGNORECASE)

class EvidenceBody(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
    def handle_starttag(self,tag,attrs):
        if tag in {"p","li","br","h1","h2","h3","h4","div","tr"}:
            self.parts.append("\n")
    def handle_data(self,value):
        self.parts.append(value)

def dehtml(body):
    parser=EvidenceBody()
    parser.feed(body or "")
    text=unicodedata.normalize("NFC","".join(parser.parts))
    return [" ".join(p.split()) for p in text.splitlines() if p.strip()]

RISK=rx(
    r"rpg\w*|ttrpg\w*|rôliste\w*|old.school essentials|rollenspiel|"
    r"jdr|d[&n]d|d20|dungeons?|donjons?|wargam\w*|"
    r"jeux? de r[oô]le|juegos? de rol|jogos? de tabuleiro|jeu[x]? de plateau|"
    r"plateau de jeu|jeu (?:d['’]aventure|de cartes|de figurines)|"
    r"jouez|joueurs?|tabletop|game masters?|ma[iî]tre de jeu|"
    r"livre[s]?[- ]jeux?|jouer un personnage|jeux? de soci[eé]t[eé]|"
    r"jeux? (?:d[eé]di[eé]s|inclu\w*|de strat[eé]gie)|livres? dont vous [êe]tes|"
    r"ruleset|gamebook|role.?play\w*|(?:game|jeu) rules|"
    r"figurines?|miniatures?|hex\w*|point.?crawl|cartograph\w*|"
    r"carte[s]? (?:du monde|de la r[eé]gion|r[eé]gionales?|de jeu|de combat|divinatoires?|du royaume)|"
    r"[ée]diteur de cartes|g[eé]n[eé]rateur de cartes|"
    r"d[ée]s poly[eé]dri\w*|tirage de lieux|sc[eé]nario jouable|interactive adventure|"
    r"ludoth[eè]que|escape game|virtual tabletop|backgammon|trad(?:ing|able) cards?|"
    r"warhammer|pathfinder|shadowdark|mausritter|cairn|glorantha|m[oö]rk borg|"
    r"campagne pr[eé]c[eé]dente|ancienne campagne|pr[eé]c[eé]dent ulule|rerun|relaunch")
COMMIT=rx(
    r"vous (?:recevrez|obtiendrez|b[eé]n[eé]ficierez|pourrez (?:lire|visionner|écouter|assister))|"
    r"(?:une|des|les|nos|vos) contreparties?|au titre de contrepartie|"
    r"vous sera (?:remis|livr[eé]|envoy[eé])|"
    r"pr[eé][ -]?command\w+|r[eé]servez (?:votre|vos) (?:place|exemplaire)|"
    r"(?:votre|vos|un|une|deux|de) exemplaires?|"
    r"chaque (?:soutien|participant|contributeur) recevra|"
    r"soutenez (?:la|le|mon|notre) (?:projet|collection|publication|sortie|pressage)|"
    r"you (?:will|can) (?:receive|own|buy|watch|read|preorder)|"
    r"pre.order\w*|your (?:copy|ticket|pledge|reward)|"
    r"recibir[aá]s|recibir[eé]is|obtendr[aá]s|preventa|tu ejemplar|"
    r"als (?:pr[aä]mie|gegenleistung)|du erh[aä]ltst"
)
OPERATIONS=(
    ("signed_reading_edition",
     r"roman (?:illustr[eé]|graphique|historique|jeunesse|policier|fantastique)|"
     r"bande[s]? dessin[eé]e[s]?|premier roman|roman de [a-zà-ÿ ]{3,32}|"
     r"livre[s]? (?:de po[eé]sie|de recettes|de photographie[s]?|pour enfants|de cuisine|illustr[eé]s?)|"
     r"recueil de (?:contes|textes|po[eè]mes|nouvelles)|album (?:jeunesse|illustr[eé]|bd)|"
     r"picture book|children.s book|photo ?book|graphic novel|poetry collection",
     r"couverture (?:souple|rigide|cartonn[eé]e)|\d{2,4}\s*pages|"
     r"impression|imprimeur|typograph\w*|mise en page|photograph\w*|"
     r"format (?:de poche|a4|a5|b5|papier|broch[eé])|"
     r"[eé]dition (?:papier|reli[eé]e|num[eé]rique)|"
     r"d[eé]dicac\w*|version papier|lecture|imprim\w*|"
     r"hardcover|paperback|printed|signed copy|readers?|e.book"),
    ("recorded_music_release",
     r"(?:mon|notre|le|ce|du|un) (?:premier|deuxi[eè]me|nouvel?|dernier|futur) (?:album|ep|disque)|"
     r"album (?:de chansons|musical|de musique|de jazz|de rock)|disque vinyle|"
     r"vinyle (?:de notre|du|de l')|(?:debut|studio|music) album|"
     r"cd (?:audio|d[eé]dicac[eé])|disco de m[uú]sica",
     r"chansons?|compositeurs?|compositi\w*|musiciens?|"
     r"concert|studio d.enregistrement|prise de son|pressage|mixage|"
     r"mastering|t[eé]l[eé]chargement|instrument\w*|track\w*|"
     r"album en (?:cd|vinyle)|mixing|pressing|recorded|songs?|percussion\w*"),
    ("fixed_screen_release",
     r"court.m[eé]trage|long.m[eé]trage|film (?:documentaire|de fiction|d.animation)|"
     r"web.s[eé]rie|documentaire (?:sur|de)|"
     r"court film|documentary|feature film|short film|cortometraje|"
     r"pel[ií]cula documental|kurzfilm|dokumentarfilm",
     r"tournage|chef op[eé]rateur|actrices?|acteurs?|rushes|"
     r"festivals? (?:du film|de cin[eé]ma)|projection|visionnage|sous.titrage|"
     r"dvd|cin[eé]mas?|post.production|cinematograph\w*|"
     r"screening|cast and crew|camera|rodaje|montaje"),
    ("non_game_public_event",
     r"concert de (?:jazz|musique classique|rock)|festival de (?:danse|th[eé][âa]tre|photographie)|"
     r"repr[eé]sentations? th[eé][âa]trales?|spectacle (?:de danse|pour enfants|de marionnettes)|"
     r"exposition (?:photograph\w*|de peinture|de sculptures?)|"
     r"concert classique|dance recital|theatrical production|photo exhibition",
     r"r[eé]p[eé]t\w*|sc[eè]ne|danseur\w*|musicien\w*|performanc\w*|"
     r"galerie|vernissage|visites?|commissaire|d[eé]cors?|"
     r"billet\w*|entr[eé]e|places?|spectateurs?|tickets?|orchestra|"
     r"choreograph\w*|performers?|gallery"),
    ("actual_production_item",
     r"bouteilles? de (?:bi[eè]re|vin|cidre|jus|sirop)|"
     r"pain (?:au levain|biologique)|savons? (?:artisanal(?:es?|aux)?|surgras)|"
     r"tasses? en c[eé]ramique|mugs? en c[eé]ramique|"
     r"sacs? (?:[àa] dos|en toile|en cuir)|"
     r"t[ -]?shirts? (?:en coton|s[eé]rigraphi[eé]s?)|"
     r"bouteilles? en verre|livraison de paniers (?:de l[eé]gumes|bio)|"
     r"paniers? de (?:l[eé]gumes|fruits)|th[eé]s? (?:biologiques?|bios?)|"
     r"grains? de caf[eé]|bracelet en (?:cuir|argent)|"
     r"organic (?:coffee|tea|soap)|ceramic mugs?|leather bags?",
     r"brass\w*|ferment\w*|agricol\w*|r[eé]colt\w*|"
     r"ingr[eé]dients?|fournisseurs?|"
     r"pr[eé]par\w*|potier\w*|cuisson|p[eé]tr\w*|"
     r"cousu\w*|fabric\w*|grav\w*|impression|s[eé]rigraph\w*|"
     r"boire|d[eé]gustation|mouture|torref\w*|torr[eé]fi\w*|"
     r"\d+(?:\s*[,]\s*\d+)?\s?(?:ml|cl|litres?|grammes?)|"
     r"supermarch[eé]s?|atelier|"
     r"roast\w*|brew\w*|osewn\w*|made from|steam")
)
RULES=[(k,rx(f),rx(d)) for k,f,d in OPERATIONS]
NON_TARGET_CATEGORIES={"local service","fixed screen release","music production","physical goods"}

def clip(mark):
    return mark.string[max(0,mark.start()-52):mark.end()+73]

def rule_result(row):
    title=" ".join(dehtml(row.get("title"))+dehtml(row.get("pitch")))
    description=dehtml(row.get("campaign_description"))
    uses=dehtml(row.get("campaign_uses"))
    headline=" ".join([title,*description[:7]])[:1800]
    paragraphs=description+uses
    full=" ".join([title,*paragraphs])
    if len(full.split())<30 or RISK.search(full):
        return None
    signals=[]
    for rule,form,detail in RULES:
        main=form.search(headline)
        if not main:
            continue
        for position,section in enumerate(paragraphs):
            if not COMMIT.search(section):
                continue
            near=" ".join(paragraphs[max(0,position-1):position+2])
            witness=form.search(near)
            if not witness or len(near)>2000:
                continue
            corroboration=next((x for x in detail.finditer(near)
                          if x.end()<=witness.start() or x.start()>=witness.end()),None)
            if not corroboration:
                corroboration=detail.search(" ".join([*description[:12],*uses])[:6000])
            if not corroboration:
                continue
            signals.append({"rule":rule,"main_offer":clip(main),"reward_statement":clip(witness),
                           "release_corroboration":clip(corroboration),
                           "source_locator":{"section":"description" if position<len(description) else "use_of_funds",
                                             "paragraph_one_based":position+1 if position<len(description)
                                                 else position-len(description)+1,
                                             "source_fields":row.get("source_fields"),"body_hash":row.get("body_hash")}})
            break
    if len(signals)==1:
        return signals[0]
    return None

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("previous",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("inputs",nargs="+",type=Path)
    args=parser.parse_args()
    audit,done=reconcile.replay(args.repo,args.previous)
    counts=Counter()
    groups=defaultdict(list)
    pending={}
    conflicts=set()
    for path in args.inputs:
        for row in map(json.loads,path.open()):
            if row.get("status")!="retrieved" or not row.get("canonical_url") or not row.get("source_url"):
                continue
            key,url=reconcile.record_identity(row,path)
            if key[0]!="Ulule" or key in done:
                continue
            if (other:=pending.get(key)) is not None:
                if reconcile.route(key,other[0]["canonical_url"])!=reconcile.route(key,url):
                    conflicts.add(key)
                if len(row.get("campaign_description") or "")+len(row.get("campaign_uses") or "") <= other[1]:
                    continue
            pending[key]=(dict(row,archive_input=str(path)),len(row.get("campaign_description") or "")+len(row.get("campaign_uses") or ""))
    retained=[]
    for key,(row,_length) in pending.items():
        if key in conflicts:
            continue
        if data:=rule_result(row):
            compact={k:v for k,v in row.items() if k not in ("campaign_description","campaign_uses")}
            r=dict(compact,**data)
            r["status"]="excluded_explicit_non_target_offer"
            groups[data["rule"]].append(r)
            counts[data["rule"]]+=1
            retained.append(r)
    (args.out/"ulule-reward-witness-raw.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in retained))
    rand=random.Random(13771)
    result={"input_unique_with_readable_project_body":len(pending),"decisions_by_rule":counts,
            "alias_conflicts":sorted(k[1] for k in conflicts),"body_source_refs":[str(s) for s in args.inputs],
            "samples":{k:rand.sample(v,min(35,len(v))) for k,v in groups.items()}}
    (args.out/"ulule-reward-witness-audit.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v for k,v in result.items() if k!="samples"},ensure_ascii=False,indent=2))

if __name__=="__main__":
    main()
