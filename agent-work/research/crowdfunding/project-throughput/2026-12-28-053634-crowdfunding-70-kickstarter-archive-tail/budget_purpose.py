"""Affirmative non-target decisions from distinct original offer and use-of-funds evidence."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

import reconcile
from image_witness import parse
from ulule_delivery_evidence import dehtml, rx, RISK

ACTION=rx(
    r"financ\w*|co[uû]t\w*|aider[ao]nt? ?[àa]|permettr\w*|"
    r"l.argent|collecte|contribu\w*|gr[âa]ce [àa] vos|"
    r"investir|acheter|achats?|acqu[eé]rir|d[eé]penses?|"
    r"paliers?|devis|budget|[eé]quipement|les fonds|frais|"
    r"fund\w*|bought|cost\w*|raise money|pay for|"
    r"expenses?|aportaci\w*|financia\w*|recau\w*|"
    r"acquis\w*|spese|preventiv\w*"
)
BROAD_RISK=rx(
    r"cartes? de (?:campagne|d.aventure|voyage imaginaire)|"
    r"outil de cr[eé]ation de mondes|jeu[x]? narrati\w*|"
    r"sc[eé]narios? (?:d.aventure|de jeu)|héros (?:jouables?|[àa] jouer)|"
    r"ateliers? de jeux? de r[oô]le|plateau(?:x)? en g[eé]n[eé]ral|"
    r"versions? pr[eé]c[eé]dentes?|seconde campagne|"
    r"premi[eè]re campagne [eé]chou[eé]e|companion\w* rules|"
    r"bestiary for|point.?crawl|world.?build\w*|"
    r"map generation|wilderness table[s]?|regional travel rule[s]?"
)
FORMS={
    "venue_food_or_commercial_kitchen":(
        r"[eé]piceries?|boulangeries?|p[aâ]tisseries?|"
        r"caf[eé] associatif|restaurants?|boutique de th[eé]|"
        r"salon de th[eé]|cantine (?:solidaire|de quartier)|"
        r"chocolaterie|fromagerie|brasserie artisanale|"
        r"restaurant(?:e)? vegetariano|panader[ií]a",
        r"four |chambre froide|tables? et chaises|"
        r"cuisine professionnelle|vitrine(?:s? r[eé]frig[eé]r[eé]e[s]?)?|"
        r"travaux|terrasse|robinetterie|[eé]quipement [eé]lectrique|"
        r"plan de travail|am[eé]nagement (?:du local|de la cuisine)|"
        r"r[eé]frig[eé]rateurs?|frigos?|laboratoire|patente|cocina|electricidad",
        r"cuisin\w*|gourmand\w*|pain|serv\w*|vente|g[âa]teaux?|"
        r"artisan\w*|plats?|table\w*|quartier|clients?|local|food|cocin\w*"
    ),
    "tangible_humanitarian_project":(
        r"refuges? (?:pour (?:animaux|chiens|chats)|animalier)|"
        r"chats errants|associations? de protection animale|"
        r"orphelinats?|[eé]cole(?:s? primaire[s]?)?|"
        r"enfants (?:des rues|en situation de handicap)|"
        r"association humanitaire|mission humanitaire|"
        r"hospital(?:e)?|centre (?:d.accueil|de sant[eé]|m[eé]dical)",
        r"toiture|installation (?:[eé]lectrique|sanitaire)|"
        r"eau potable|citerne|salles? de classe|"
        r"vaccinations?|st[eé]rilisations?|"
        r"frais v[eé]t[eé]rinaires?|fournitures scolaires|"
        r"mat[eé]riel m[eé]dical|traitement[s]? m[eé]dicaux|"
        r"chaudi[eè]re|kit (?:scolaire|de soins)|"
        r"construire (?:un puits|des sanitaires)",
        r"accueill\w*|village[s]?|nos b[eé]n[eé]voles|"
        r"[eé]l[eè]ves?|familles?|enfants?|"
        r"animaux|fournir|r[eé]nov\w*|aider|"
        r"h[eé]berg\w*|protection|association"
    ),
    "artisan_physical_textile_goods":(
        r"sacs? (?:[àa] dos|en cuir|en toile)|jeans?|"
        r"t.shirts?|chaussettes?|chaussons?|"
        r"v[eê]tements? (?:en (?:coton|lin)|[eé]co\w*|durables?)|"
        r"collection textile|mode [eé]thique|maille artisanale|"
        r"camisetas?|bolsos? (?:de mano|de cuero)",
        r"mati[eè]res? premi[eè]res?|fabrication|impression textile|"
        r"broder\w*|teintures?|atelier (?:de couture|textile)|"
        r"confecti\w*|tissages?|fourniss\w*|"
        r"co[uû]t de fabrication|fabricaci[oó]n|estampaci[oó]n",
        r"coutu\w*|tricot\w*|fil\w*|cotons?|tissu\w*|"
        r"cuir|confect\w*|fabric\w*|mode|paire[s]?|tela|piel"
    ),
    "regional_real_world_farm_project":(
        r"fermes? (?:mara[iî]ch[eè]res?|p[eé]dagogiques?|biologiques?)|"
        r"mara[iî]chage|[eé]levage (?:bovin|caprin|ovin|de poules)|"
        r"ferme (?:agricole|urbaine|collective)|"
        r"exploitation agricole|agriculture biologique|potager (?:collectif|urbain)|"
        r"coop[eé]rative agricole|granja",
        r"serres?|tracteur\w*|semences?|motoculteur\w*|"
        r"goutte [àa] goutte|syst[eè]me d.irrigation|poulaillers?|"
        r"cl[oô]tures?|graines?|plantes? vivaces|arbres? fruitiers|"
        r"outils? agricoles?|b[eê]ches?|pompe [àa] eau|riego|semillas?",
        r"cultiv\w*|r[eé]colt\w*|l[eé]gumes?|"
        r"planti\w*|jardini\w*|agricol\w*|"
        r"animaux|plantations?|espace[s]? verts?"
    ),
    "specific_live_stage_arrangement":(
        r"spectacle (?:de danse|pour enfants|de marionnettes)|"
        r"pi[eè]ces? de th[eé][âa]tre|spectacle vivant|"
        r"production th[eé][âa]trale|festival (?:de musique|de danse)|"
        r"tourn[eé]e (?:musicale|th[eé][âa]trale)|cirque contemporain|"
        r"concerts? (?:de jazz|classiques?|de musique)|espect[aá]culo teatral",
        r"location (?:de salle|du th[eé][âa]tre|du chapiteau)|"
        r"r[eé]mun[eé]ration (?:des com[eé]dien\w*|des artistes|de l.[eé]quipe)|"
        r"frais de r[eé]p[eé]tition|montage du d[eé]cor|"
        r"mat[eé]riel (?:sonore|de sonorisation)|"
        r"billetterie|sonorisation|r[eé]gie|r[eé]p[eé]titions?|"
        r"techniciens?|costumes?|[eé]clairage",
        r"spectat\w*|danseur\w*|com[eé]dien\w*|musiciens?|"
        r"sc[eè]ne|th[eé][âa]tr\w*|festival|concerts?|acteur\w*|"
        r"perform\w*|actu\w*|bailar\w*"
    )
}
RULES={rule:tuple(map(rx,forms)) for rule,forms in FORMS.items()}

def plain(markup):
    return " ".join(dehtml(markup))

def review(row):
    story=row.get("project_description") or row.get("campaign_description") or ""
    uses=row.get("project_uses") or row.get("campaign_uses") or ""
    desc,budget=plain(story),plain(uses)
    legends=[text for _,text in parse(story)+parse(uses)]
    rewards=[str(x.get("description") or "") for x in row.get("public_reward_descriptions") or []]
    ctx=" ".join([row["title"],row.get("pitch") or "",desc,budget,*legends,*rewards])
    ctx=re.sub(r"\b(?:la France dans l.|en |dans l.|sur tout l.|de l.|l.)Hexagone\b","",ctx,flags=re.I)
    if RISK.search(ctx) or BROAD_RISK.search(ctx):
        return None,True
    if len(budget)<70 or not ACTION.search(budget):
        return None,False
    headline=" ".join([row["title"],row.get("pitch") or "",desc[:1700]])
    answers=[]
    for rule,(medium,cost,proof) in RULES.items():
        name=medium.search(headline)
        anchor=cost.search(budget)
        if not (name and anchor):
            continue
        detail=proof.search(desc[:3600].replace(name.group()," ",1))
        if not detail:
            continue
        witness=budget[max(0,anchor.start()-120):anchor.end()+135]
        if len(set(re.findall(r"[^\W\d_]+",witness.lower())))<6:
            continue
        answers.append((rule,name.group(),detail.group(),witness))
    if len(answers)!=1:
        return None,False
    r,offer,detail,expense=answers[0]
    return {"rule":"creator_original_expense_"+r,"original_offer":offer,"creator_context":detail,"funding_witness":expense},False

def main(repo,baseline,output,sources):
    _, reviewed=reconcile.replay(repo,baseline)
    pending={}; stats=Counter(); conflict=set()
    for path in sources:
        for i,row in enumerate(map(json.loads,path.open()),1):
            stats["input_rows"]+=1
            if row.get("status")!="retrieved" or not row.get("native_id") or not row.get("canonical_url") or not row.get("launch_utc"):
                stats["missing_original_scope"]+=1
                continue
            row["platform"]="Ulule"
            key,url=reconcile.record_identity(row,path)
            if key in reviewed:
                stats["already_reviewed"]+=1
                continue
            route=reconcile.route(key,url)
            chosen=pending.setdefault(key,(route,{}))
            if chosen[0]!=route:
                conflict.add(key)
            ident=row.get("body_sha256") or row.get("body_hash") or str((path,i))
            prev=chosen[1].get(ident)
            if not prev or len(prev[0].get("public_reward_descriptions") or [])<len(row.get("public_reward_descriptions") or []):
                chosen[1][ident]=(row,path,i)
    stats["unreviewed_exact_campaigns_before_scope"]=len(pending)
    stats["conflicting_routes"]=len(conflict)
    with (output/"original-budget-positive.ndjson").open("w") as out:
        for key,(_,variants) in pending.items():
            if key in conflict:
                continue
            accepted=None
            for row,src,no in variants.values():
                result,risk=review(row)
                if risk:
                    accepted=None
                    stats["possible_target_or_relaunch_scope"]+=1
                    break
                if result and accepted is None:
                    accepted={k:row.get(k) for k in ("native_id","title","canonical_url","launch_utc","platform","source_url","body_sha256","body_hash","project_source_fields","source_fields")}
                    accepted.update(result,status="excluded_explicit_non_target_offer",source_frame=str(src),source_frame_row=no)
            if accepted:
                print(json.dumps(accepted,ensure_ascii=False),file=out)
                stats[accepted["rule"]]+=1
    (output/"budget-scope-audit.json").write_text(json.dumps(dict(stats),indent=2)+"\n")
    print(json.dumps(dict(stats),indent=2))

if __name__=="__main__":
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("repo",type=Path);cmd.add_argument("baseline",type=Path);cmd.add_argument("output",type=Path)
    cmd.add_argument("sources",nargs="+",type=Path)
    opt=cmd.parse_args()
    main(opt.repo,opt.baseline,opt.output,opt.sources)
