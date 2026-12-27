"""Find standalone offers where the creator names the actual work and provides independent details."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

from budget_purpose import plain, BROAD_RISK, RISK
import reconcile

DECLARATION = re.compile(
    r"(?i)\b(?:notre (?:projet|objectif) (?:est|vise|consiste|a pour but)|"
    r"(?:mon|ce|le) projet (?:est|vise|consiste|a pour but)|"
    r"(?:il s.agit|l.id[ée]e est) (?:d[e’']|à)|nous (?:voulons|souhaitons|allons|avons d[ée]cid[ée] de)|"
    r"j.ai (?:d[ée]cid[ée]|besoin) de|je (?:souhaite|veux|voudrais)|"
    r"le but (?:de cette collecte )?est de|"
    r"(?:cette|la) (?:collecte|campagne) (?:permettra|servira|vise|a pour objectif)|"
    r"(?:we want to|we are raising funds to|we are making|our project is|you are funding))\s*"
)
DEEDS = {
    "fixed_screen_work": (r"(?:un |le |notre |ce )?(?:court[ -]m[ée]trage|long[ -]m[ée]trage|film (?:documentaire|de fiction|d.animation)|documentaire|web[ -]s[ée]rie)", r"tournage|actrices?|cam[ée]ra|monteur|[ée]talonnage|technicien|diffusion du film|projection|post.production"),
    "music_release": (r"(?:un |le |notre |ce |mon )?(?:(?:premier|deuxi[èe]me|troisi[èe]me|nouveau|prochain) (?:album|ep\b|disque)|album de (?:musique|chansons)|disque vinyle|clip musical)", r"chansons?|studios?|mastering|musiciens?|morceaux|tourn[ée]e|d[ée]dicace du cd|mixage|vinyles?|pistes sonores"),
    "fixed_stage_show": (r"(?:un |une |le |la |notre )?(?:pi[èe]ce de th[ée][âa]tre|spectacle (?:de danse|de th[ée][âa]tre|de cirque|musical|de marionnettes)|concert (?:de jazz|classique)|festival (?:de musique|de danse))", r"sc[èe]ne|danseur\w*|com[ée]dien\w*|musiciens?|r[ée]p[ée]titions?|chor[ée]graph\w*|costumes?|spectateurs?|billetterie"),
    "print_reading_work": (r"(?:un |une |le |la |notre |mon )?(?:roman (?:illustr[ée]|historique|jeunesse|graphique)|recueil (?:de po[èe]mes|de po[ée]sie|de nouvelles)|livre (?:pour enfants|de recettes|de cuisine|de photographies)|bande dessin[ée]e)", r"impression|exemplaires?|lecteur\w*|[ée]diteur\w*|manuscrit|maisons? d.[ée]dition|couverture|format papier"),
    "fixed_image_show": (r"(?:une |la |notre )?(?:exposition (?:de photographies|photographique|de peintures|de sculptures)|galerie (?:d.art|de photographie))", r"vernissage|galerie|cimaises?|tirages?|toiles?|encadrement|accrochage|mus[ée]e"),
    "nonfiction_community_equipment": (r"(?:une? |la |le |notre )?(?:boulangerie|p[âa]tisserie|restaurant solidaire|[ée]picerie (?:solidaire|coop[ée]rative|vrac)|caf[ée] associatif|coop[ée]rative agricole|potager collectif)", r"cuisin\w*|p[âa]tiss\w*|vente|panier|consomma\w*|rayons?|r[ée]frig[ée]r\w*|local|quartier|clients?|cultiv\w+"),
    "specific_athletic_competition": (r"(?:au |[àa] la |[àa] un |le |un )?(?:marathon (?:de|d.)|triathlon (?:de|d.)|championnat (?:de France|du monde)|rallye automobile)", r"sport\w*|entra[îi]n\w+|kinom[èe]tres?|kilom[èe]tres?|[ée]preuves?|chronom\w*|coureur\w*|dossards?"),
    "built_animal_shelter": (r"(?:un |le |notre )?(?:refuge (?:animalier|pour (?:animaux|chiens|chats))|chevrerie|ch[èe]vrerie|poulailler)", r"animaux|v[ée]t[ée]rinaire|fourrage|animaliers?|nourrir|soins|adopt\w+|abreuvoir|ponte|poulailler|cl[ôo]ture|poules|renards?|coqs?"),
}
FORMS = {kind: (re.compile(mark, re.I), re.compile(detail, re.I)) for kind,(mark,detail) in DEEDS.items()}
MIXED = re.compile(r"(?i)\b(?:jeu[x]? (?:vid[ée]o|interactif|[ée]ducatif)|exposition interactive|roman interactif|plateau de jeu|murder party|escape room|escape game|ludoth[èe]que)\b")

def project(row):
    about=plain(row.get("project_description") or row.get("campaign_description") or "")
    budget=plain(row.get("project_uses") or row.get("campaign_uses") or "")
    rewards=" ".join(x.get("description") or "" for x in row.get("public_reward_descriptions") or [])
    full=" ".join([row["title"],row.get("pitch") or "",about,budget,rewards])
    full=re.sub(r"(?i)\b(?:la France dans l.|en |dans l.|sur tout l.|de l.|l.)Hexagone\b","",full)
    if RISK.search(full) or BROAD_RISK.search(full) or MIXED.search(full):
        return None,True
    if len(about)<320:
        return None,False
    primary=" ".join([row.get("pitch") or "",about[:1600]])
    for declaration in DECLARATION.finditer(primary):
        declared=primary[declaration.start():declaration.end()+105]
        for kind,(offer,proof) in FORMS.items():
            name=offer.search(declared)
            others=about[declaration.end()+105:]+" "+budget+" "+rewards
            if not name or not (detail:=proof.search(others)):
                continue
            return dict(
                rule="original_creator_declared_work_"+kind,
                project_statement=declared,
                concrete_detail=others[max(0,detail.start()-45):detail.end()+60],
            ),False
    return None,False

def run(repo, checkpoint, output, sources):
    _,reviewed=reconcile.replay(repo,checkpoint)
    statistics=Counter()
    pending={}; denied=set(); routes={}
    for path in sources:
        for i,row in enumerate(map(json.loads,path.open()),1):
            statistics["source_rows"]+=1
            if row.get("status")!="retrieved" or not all(row.get(k) for k in ("native_id","canonical_url","launch_utc")):
                statistics["missing_original_identity_or_text"]+=1
                continue
            row["platform"]="Ulule"
            k,url=reconcile.record_identity(row,path)
            if k in reviewed or k in denied:
                continue
            route=reconcile.route(k,url)
            if routes.setdefault(k,route)!=route:
                denied.add(k)
                continue
            results,risk=project(row)
            if risk:
                denied.add(k)
                continue
            if results and k not in pending:
                evidence={f:row.get(f) for f in ("platform","native_id","canonical_url","launch_utc","title","body_hash","body_sha256","source_url","source_fields","project_source_fields")}
                pending[k]=dict(evidence,**results,source_frame=str(path),source_frame_row=i,status="excluded_explicit_non_target_offer")
    with (output/"original-declaration-positive.ndjson").open("w") as out:
        for k,r in pending.items():
            if k in denied:
                continue
            print(json.dumps(r,ensure_ascii=False),file=out)
            statistics[r["rule"]]+=1
    statistics["target_or_conflicting_source_holds"]=len(denied)
    (output/"creator-declaration-audit.json").write_text(json.dumps(statistics,indent=2)+"\n")

if __name__=="__main__":
    run(*(Path(x) for x in sys.argv[1:4]),[Path(x) for x in sys.argv[4:]])
