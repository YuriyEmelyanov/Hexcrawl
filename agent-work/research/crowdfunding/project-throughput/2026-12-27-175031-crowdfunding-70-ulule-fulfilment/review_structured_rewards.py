"""Resolve offers corroborated by public reward descriptions, keeping matching passages and tier IDs."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import random

from ulule_delivery_evidence import dehtml, RISK, rx

RULES = (
    ("authored_reading_release",
     r"roman[s]?|bande[s]? dessin[eé]e[s]?|livre[s]? (?:illustr[eé]s?|jeunesse|"
     r"de recettes|de po[eé]sie|de photographies|sur l.histoire|pour enfants)|"
     r"recueil de (?:textes|nouvelles|po[eè]mes|po[eé]sie)|biographie|"
     r"catalogue de l.exposition|photobook|graphic novel|poetry chapbook|"
     r"novel|picture book|children.s book|"
     r"livre[s]?|album (?:bd|illustr[eé]|jeunesse)|manga",
     r"(?:un |votre |le |ce |notre |mon |deux )?(?:exemplaires?|tirage) (?:de |du |d[e']|de l')"
     r"\s*(?:(?:mon|ma|notre|ce|cette|la|des|du|un|une) )?(?:livre[s]?|romans?|bd|tome|bande dessin[eé]e|manga|recueil|album)|"
     r"(?:livre|roman|album|manga|bd|tome) (?:papier|broch[eé]|illustr[eé]|reli[eé]|imprim[eé]|"
     r"d[eé]dicac[eé]|num[eé]rique)|"
     r"(?:un |une |le |la |ton |votre )?(?:roman|livre|recueil|bande dessin[eé]e) "
     r"(?:au format|sign[eé]|avec (?:sa|son|une) d[eé]dicace)|"
     r"(?:une|the|one|your|signed) (?:hardcover|paperback|printed) (?:book|copy|edition)|"
     r"(?:signed|digital|print) copy of (?:my|our|the|this) (?:book|novel|photobook)",
     r"pages?|[eé]dition|imprim\w*|co[uû]t du papier|lecteurs?|couverture|"
     r"r[eé]daction|chapitres?|fiche de lecture|tome|illustr\w+|exemplaires?|hardcover|paperback|font sizes?"),
    ("fixed_musical_release",
     r"album[s]?|disque[s]?|vinyle[s]?|enregistrement|"
     r"(?:debut|studio|music) album|chansons? originales?|ep",
     r"l.album (?:en (?:version )?(?:physique|num[eé]rique|digitale|cd|vinyle)|d[eé]dicac[eé]|"
     r"en t[eé]l[eé]chargement|au format (?:cd|vinyle|num[eé]rique))|"
     r"(?:un|le|notre|votre|ton|l.) (?:cd|vinyle|disque) (?:de l.album|d[eé]dicac[eé]|sign[eé]|"
     r"en avant.premi[eè]re|en [eé]dition limit[eé]e)|"
     r"(?:version physique|version digitale|t[eé]l[eé]chargement) de l.album|"
     r"(?:t[eé]l[eé]chargement|cd|vinyle) de (?:mon|notre|du) (?:premier )?(?:album|ep|disque)|"
     r"album au format (?:mp3|wav|cd)|(?:download|signed vinyl|signed cd) of (?:our|the) album",
     r"chansons?|groupe de musique|pistes?|concert|voix|musiciens?|"
     r"enregistr\w+|master\w+|mixage|"
     r"t[eé]l[eé]chargement|pressage|disque\w*|studio|"
     r"tracks?|cd case|songs?|band|record\w*"),
    ("fixed_screen_film",
     r"documentaire|court.m[eé]trage|long.m[eé]trage|film[s]?|web.s[eé]rie|"
     r"documentary|feature film|short film",
     r"(?:invitation|place[s]?|billet[s]?|acc[eè]s) (?:[àa]|pour) "
     r"(?:la|une|l.) (?:projection|avant.premi[eè]re|diffusion) (?:du|de notre|de ce|de mon) (?:film|documentaire|court.m[eé]trage)|"
     r"(?:lien|acc[eè]s) (?:priv[eé]|pour (?:voir|visionner)) .{0,35}\b(?:du|pour le|[àa] notre|ce|le|notre) (?:film|documentaire|court.m[eé]trage)|"
     r"(?:lien|dvd|blu.ray|copie|fichier|t[eé]l[eé]chargement|visionnage|projection) "
     r"(?:de|du|pour) (?:(?:mon|notre|ce|le|premier) )?(?:film|court.m[eé]trage|long.m[eé]trage|documentaire)|"
     r"film (?:en avant.premi[eè]re|en dvd|en streaming|en t[eé]l[eé]chargement)|"
     r"(?:online screening|dvd copy|digital copy) of (?:our|the) (?:film|documentary|short)",
     r"tournage|acteurs?|actrices?|prise de son|sc[eé]nario|pellicule|"
     r"cam[eé]ra|monteur|[eé]talonn\w*|cin[eé]ma|festival|post.production|"
     r"projection|visionnage|[eé]quipe technique|rushes|film(?:ed|ing)|shot on|director"),
    ("fixed_performance",
     r"concert[s]?|spectacles?|repr[eé]sentations? th[eé][âa]trales?|"
     r"exposition|vernissage|festival de (?:danse|th[eé][âa]tre|cirque)|"
     r"live show|stage production|photo exhibition",
     r"(?:place[s]?|invitation[s]?|billets?|t[té]icket[s]?|entr[eé]e[s]?) (?:pour|au|aux|[àa]) "
     r"(?:(?:un|une|notre|mon|le|la|l.|ce|cette) )?(?:concert|spectacle|vernissage|exposition|repr[eé]sentation|soir[eé]e de lancement)|"
     r"(?:invitation|place[s]?) au (?:concert|vernissage|spectacle)|"
     r"(?:ticket|tickets) to (?:the|our) (?:exhibition|concert|recital)",
     r"artistes?|salle|sc[eè]ne|r[eé]p[eé]t\w*|musiciens?|galerie|"
     r"chor[eé]gr\w*|chorale|tourn[eé]e|th[eé][âa]tre|programme|vernissage|"
     r"date et lieu|opening night|audience"),
    ("physical_food_or_craft",
     r"bi[eè]re|cidre|brasseri\w*|caf[eé]|th[eé]|terrines?|savons?|bougies?|c[eé]ramiques?|"
     r"sacs?|boulanger\w*|cuisine|pains?|bouteilles?|vins?|paniers? de l[eé]gumes",
     r"(?:\d+|deux|trois|quatre|un|une|six|douze) (?:bouteilles?|pots?|paquets?|sachets?|bo[iî]tes?) "
     r"(?:de|du|d[e']|de notre)\s*(?:bi[eè]res?|vins?|cidres?|caf[eé]|th[eé]|"
     r"confitures?|sauces?|miel|biscuit\w*|cacao|chocolat|huile|tisanes?|limonade)|"
     r"(?:un|une|deux|ton|votre) (?:mugs?|bols?|tasses?|pots?) (?:en|de) c[eé]ramique|"
     r"(?:un|une|deux|ton|votre) (?:sac[s]? en toile|savons? saponifi[eé]s?|bougie[s]? artisanales?)|"
     r"(?:un|deux|trois|votre|ton) panier[s]? (?:de l[eé]gumes|de fruits)",
     r"artisan\w*|ferment\w*|houblon|brass\w*|torr[eé]fi\w*|"
     r"r[eé]colt\w*|emball\w*|mara[iî]ch\w*|bouteilles?|ingr[eé]dients?|"
     r"grammes?|d[eé]gustation|savonn\w*|coul[ée]e|vigne|cuisson|p[eé]trin|"
     r"coton|patron|r[eé]utilisable")
)
RULES=[(k,rx(f),rx(r),rx(d)) for k,f,r,d in RULES]
MIXED=rx(r"jeu (?:sera|comprend|contient|comporte|permet)|jeu [eé]ducatif|playable|"
         r"(?:vous pourrez|possibilit[eé] de) (?:jouer|inventer votre univers)|"
         r"application de jeu|une carte [àa] jouer|adapta\w* en (?:jeu|conte interactif)|"
         r"dungeon|jeu (?:physique|de strat[eé]gie)|livres? interactifs?|jeu vid[eé]o")
SECONDARY_COPY=rx(r"ne suffira pas pour|n.avez pas droit [àa]|pas d.exemplaire|tir[ée]e? du livre au format")
def clip(mark):
    return mark.string[max(0,mark.start()-52):mark.end()+73]

def review(row):
    title=" ".join(dehtml(row["title"]))
    paragraphs=dehtml(row.get("project_description"))
    uses=dehtml(row.get("project_uses"))
    if not paragraphs or not row["public_reward_descriptions"]:
        return None
    full=" ".join([title,*paragraphs,*uses])
    if RISK.search(full) or MIXED.search(full):
        return None
    rewards=row["public_reward_descriptions"]
    if any(RISK.search(x["description"]) for x in rewards):
        return None
    near=" ".join([title,*paragraphs[:12]])[:3200]
    hits=[]
    for rule,form,tier,detail in RULES:
        main=form.search(near)
        if not main:
            continue
        matched=[dict(id=r["id"],statement=clip(witness)) for r in rewards
                 if (witness:=tier.search(r["description"])) and isinstance(r["price"],(int,float)) and r["price"]>0 and
                 not SECONDARY_COPY.search(r["description"])]
        if not matched:
            continue
        corroboration=detail.search(" ".join(paragraphs+uses))
        if not corroboration:
            continue
        hits.append((rule,main,matched,corroboration))
    if len(hits)!=1:
        return None
    rule,main,matched,corroboration=hits[0]
    result={k:row[k] for k in ("native_id","canonical_url","launch_utc","title","language","source_url",
                             "body_sha256","project_source_fields","batch_position")}
    return dict(result,platform="Ulule",status="excluded_explicit_non_target_offer",
                rule=rule,primary_project_offer=clip(main),reward_evidence=matched,
                offer_corroboration=clip(corroboration))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    input_counts=Counter()
    groups=defaultdict(list)
    for row in map(json.loads,args.input.open()):
        input_counts[row["status"]]+=1
        if row["status"]!="retrieved":
            continue
        if row["public_reward_descriptions"]:
            input_counts["named_reward_text"]+=1
        if d:=review(row):
            groups[d["rule"]].append(d)
    args.out.mkdir(exist_ok=True)
    (args.out/"ulule-reward-tier-raw.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for rows in groups.values() for r in rows))
    rand=random.Random(92068)
    audit={"input_counts":input_counts,"found_by_rule":{k:len(v) for k,v in groups.items()},
           "sample":{k:rand.sample(v,min(40,len(v))) for k,v in groups.items()}}
    (args.out/"ulule-reward-tier-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v for k,v in audit.items() if k!="sample"},indent=2))

if __name__=="__main__":
    main()
