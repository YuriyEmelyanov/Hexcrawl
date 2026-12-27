"""Review public Ulule archive snapshots using source-authored format and a coherent subject."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import argparse
import json
import re
from urllib.parse import urlsplit, urlencode

from creator_cache import root
from review_join import normalize

funded_specs=(
("recorded_music",("music",),
 r"\b(?:album|nouvelles? compositions?|\bEP\b|vinyle|sortie de disque|disco|disque|sencillo)\b",
 r"\b(?:pressage|pressing|enregistr\w+|mixage|master\w+|studio|sortie|musiqu\w+|\bCD\b|vinyle|enregistrement|chansons?|préventes?|précommande\w*|pian\w+|violoncelle|groupe|musicien\w*|produção|lançamento|cantautore|esordio|disco|compos\w+|rock|jazz|piano|quatuor)\b"),
("screen_release",("movies","creation-de-contenus"),
 r"\b(?:court[ -]?métrage|long[ -]?métrage|documentaire|docu[- ]série|film d[’']animation|série documentaire|film|cortometraggio|cortometraje|película|documental|curta[- ]metragem)\b",
 r"\b(?:tournage|montage|production|post[ -]production|réalis\w+|anima\w+|festival|étudiant\w+|acteu\w+|amener au cinéma|cinéma|caméra|scénario|screening|rodaje|produção|produção audiovisual|película|cine\w+|cast|starring|documentaire sur|série|filmmaker|autoprodu\w+|financ\w+)\b"),
("fixed_print_story_or_publication",("publishing-journalism","bandes-dessinees","childhood-educ","art-photo"),
 r"\b(?:livres?|bande dessinée|bd|manga|romans?|romantasy|romanzo|libro|novela|livro|recueil|album jeunesse|documentary book|book|artbook|picturebook|revue|magazine|magazin|comic|graphic novel|conte illustré|carnet de voyage|photobook|photographic book|journal|imprimé)\b",
 r"\b(?:autore|autrice|auteurs?|auteures?|lecteu\w+|édition|édit\w+|publica\w+|pubblic\w+|écriv\w+|écrit\w*|pages?|pagine|impress\w+|imprim\w+|illustr\w+|photograph\w+|recettes?|tomes?|chapitr\w+|recueil|poés\w+|témoign\w+|enfants?|jeunesse|tirage|préventes?|précommande\w*|exemplaires?|comics?|revue|chronique\w+|essai|fiction|animaux|un roman|romantasy|conte|r[ée]cit\w*|recueil|papier|color\w+|fotograf\w+|cuentos?|relatos?|editor\w+|n[°º]\s*\d+|édition reliée|dédicac\w+)\b"),
("calendar_or_print_object",("art-photo","craft-food","publishing-journalism","bandes-dessinees","childhood-educ"),
 r"\b(?:calendrier|calendar|calendario|kalender|tirages? (?:photo|d[’']art)|linogravures?|sérigraphie|photographic prints?)\b",
 r"\b(?:illustr\w+|photo\w+|d[’']art|[0-9]+ (?:mois|tirages?|images?|œuvres?)|imprim\w*|[0-9]{4}|édition|papier|précomman\w+|exemplaire|gravures?|photos?|dessin\w+|tirage|paysages?|portraits?)\b"),
("ordinary_practical_good",("fashion-design","craft-food","sante-bien-etre","sport","other"),
 r"\b(?:chaussettes?|bijoux|bracelets?|sacs?|couvertures?|chaussures?|vestes?|vêtements?|teeshirts?|t-shirts?|bouteilles?|boissons?|bougies?|baumes?|savons?|press[ée]s?|planche à découper|planches à découper|couteaux de cuisine|tisanes?|bières?|café(?:s)? en grains|compot\w+|céramiques?|ceramica|kit de poterie|bijouterie|thés?|lingeries?|débardeur|accessoires de vélo|wetsuits?|baby carrier|calzini|thérapeutique|orthèses?|épicerie)\b",
 r"\b(?:fait(?:es)? (?:main|en)|fabriqu\w+|artisan\w+|naturels?|ingrédients?|recycl\w+|recharge\w+|français|coton|France|commande\w+|indépendant\w*|première série|cuir|textiles?|fumé|saveurs?|infus\w+|précommande|édition limit[ée]e|découp\w+|tiss\w+|brasseur|brass\w+|li[èe]ge|porcelaine|céramiques?|cire|terre cuite|laine|poterie|atelier)\b"),
("food_venue_and_workshop",("craft-food","spaces","charities-citizen","other","art-photo","performing-arts"),
 r"\b(?:boulangerie|pâtisserie|restaurant|caf[ée][- ]?c[ée]ramique|caf[ée] associatif|caf[ée][ -]?[ée]picerie|cr[êe]perie|torr[ée]facteur|pizzeria|sandwicherie|atelier de céramique|céramique en atelier|caviste|bar à vin|microbrasserie|brasserie|food truck|cantine|salon de th[ée]|concept.store|march[ée] alimentaire)\b",
 r"\b(?:ouvr\w+|ouverture|inaugur\w+|installation|am[ée]nag\w+|quartier|reprise|reprendre|client\w*|restaurat\w+|vins?|pâtisserie|aliment\w*|gustat\w+|fonds?|financ\w+|four|cuisine|commandes?|livraison|terrasse|savou\w+|boutique|production|[éèe]quip\w+|[éèe]tabliss\w+)\b"),
("stage_or_performance_record",("performing-arts","music","art-photo"),
 r"\b(?:pièce de th[ée][âa]tre|spectacle vivant|one man show|spectacle musical|stand[- ]up|danse contemporaine|exposition photo|exposition artistique|théâtre musical|compagnie de danse|performance live|comédie musicale)\b",
 r"\b(?:comédien\w+|interprète|interprét\w+|musi\w+|compos\w+|artiste|scène|création|production|mise en scène|spectacle|chorégraph\w+|décors?|conservatoire|répétitions?|festival|théâtre|galerie|thème|spectateurs?|public|perfor\w+|exhibition|montage)\b"),
)

GAME_GUARD = re.compile(
 r"\b(?:jeu(?:x)?(?: de (?:role|rôle|société|cartes|plateau))?|rpg|ttrpg|jdr|"
 r"role[- ]playing|tabletop|rollenspiel|gioc[oh]i? di ruolo|juegos? de rol|dnd|"
 r"donjons?|dragons?|pathfinder|shadowdark|hexcrawl\w*|hexagon\w*|hexágon\w*|"
 r"cartograph\w+|générateurs?|g[ée]n[ée]rat\w+ de (?:cartes|r[ée]gions|mondes)|"
 r"carte de campagne|bac à sable|fiches? de personnage\w*|terrain de jeu|"
 r"storytelling game|jeux? vidéos?|video games?|ados de rol|d20|dice|"
 r"inspiré\w* (?:du|des) jeux?|5e|d\s*&\s*d|livre[- ]jeu|cartes? de jeu|livre dont vous êtes le h[ée]ros|"
 r"bonus surprise|et beaucoup d[’']autres|supplément de campagne|"
 r"set de dés|scénarios? à jouer|switch|nintendo|xbox|wargame|miniatures?|figurine\w*|"
 r"tuiles?|choisissez votre aventure|book of maps)\b",re.I)
VISUAL_HOLD=re.compile(r"\b(?:standalone game|roleplaying|jeu de rôle|livre-jeu|interaction|interacti\w+|"
 r"collection de cartes|deck|guide du maître|mini jeux|règles du jeu|oracle|tarot|"
 r"fantasy bestiary|bestiary|bestiaire|guide de monstres|collectible cards|stretch goal|"
 r"scénario pour|cahier d[’']aventures|monde à explorer|mécaniques d[’']exploration)\b",re.I)
pattern_specs=[(n,t,re.compile(a,re.I),re.compile(b,re.I)) for n,t,a,b in funded_specs]

def source(offset):
    query=urlencode({"limit":60,"offset":offset,"q":"status:ended sort:new"})
    return "https://api.ulule.com/v1/search/projects?"+query

def parse_page(paths):
    for path in paths:
        bundle=json.loads(path.read_text())
        if not isinstance(bundle,list):bundle=[bundle]
        for page in bundle:
            yield page

def classify(item):
    title=item.get("title") or ""
    pitch=item.get("subtitle") or ""
    tag=item.get("tag") or ""
    together=f"{title} {pitch}"
    if len(pitch)<20 or GAME_GUARD.search(together) or VISUAL_HOLD.search(together):
        return None
    for name,tags,offer,proof in pattern_specs:
        if tag not in tags:continue
        matched=offer.search(pitch)
        # Production role may sit in the campaign title if the creator subtitle states a separate detail.
        if matched:
            remaining=title+" "+pitch[:matched.start()]+" "+pitch[matched.end():]
        else:
            matched=offer.search(title)
            remaining=pitch
        if matched and (detail:=proof.search(remaining)):
            return "E:ulule_original_pitch_"+name, f"The operator lists a creator offer of {matched.group()!r} with identifying detail {detail.group()!r}."
    return None

def identity(item):
    return item.get("slug"),item.get("date_start"),normalize(item.get("title") or "")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("start",type=int)
    parser.add_argument("end",type=int)
    args=parser.parse_args()
    known=set()
    manual=(root/"ulule-public-catalogue-intake.tsv").read_text().splitlines()
    known.update(int(l.split("\t")[0]) for l in manual if not l.startswith("@"))
    known.update([227828]) # First pilot RPG adjudicated separately.
    prior=json.loads((root.parent/"0924-ulule-historical-id-registry.json").read_text())
    known.update(int(r["project_media_namespace_id"]) for r in prior if str(r.get("project_media_namespace_id")).isdigit())
    known_slugs={x["native_route"] for x in prior if x.get("native_route")}
    pages=sorted(parse_page(Path("/workspace/shared").glob("ulule-public-catalogue-2026-12-22-offset*.json")),key=lambda p:p["meta"]["offset"])
    by_id=defaultdict(list)
    by_slug=defaultdict(set)
    for page in pages:
        for i in page["projects"]:
            by_id[i["id"]].append(i)
            by_slug[i.get("slug")].add(i["id"])
    found={}
    pending={}
    counts=Counter()
    for page in pages:
        offset=page["meta"]["offset"]
        if not args.start<=offset<=args.end:continue
        for i in page["projects"]:
            nid=i["id"]
            if nid in found or nid in pending:
                counts["repeat_within_batch"]+=1
                continue
            if nid in known or i.get("slug") in known_slugs:
                counts["already_decided"]+=1
                continue
            day=i.get("date_start")
            loc={"offset":offset,"native_campaign_id":nid,"fields":["id","date_start","name_<lang>","subtitle_<lang>","absolute_url"]}
            common=dict(platform="Ulule",native_id=nid,title=i.get("title"),canonical_url=i.get("absolute_url"),source_url=source(offset),source_locator=loc,launch_utc=day,launch_year=int(day[:4]) if day else None)
            why=None
            if not (day and "2010-01-01"<=day<"2026-12-04"):
                why="outside_scope_or_no_original_start"
            elif not i["finished"]:
                why="public_catalogue_state_contradiction"
            elif (len({identity(x) for x in by_id[nid]})>1 or len(by_slug[i.get("slug")])>1
                  or not i.get("slug") or urlsplit(i.get("absolute_url") or "").path.rstrip("/").rsplit("/",1)[-1]!=i["slug"]):
                why="possible_native_alias_or_conflicting_start"
            else:
                hit=classify(i)
                if hit:
                    status,basis=hit
                    found[nid]={**common,"outcome_as_reported":"finished (public search ended)","archived_category":i.get("tag"),"status":status,"basis":basis}
                    counts[status]+=1
                else:
                    both=f"{i.get('title')} {i.get('subtitle')}"
                    why="possible_game_requires_primary_confirmation" if GAME_GUARD.search(both) or VISUAL_HOLD.search(both) else "insufficient_scope_in_public_title_and_subtitle"
            if why:
                counts[why]+=1
                pending[nid]={**common,"reason":why}
    out=dict(rows=list(found.values()),pending=list(pending.values()),counts=counts,
       audit={k:by_id[k][0].get("subtitle") for k in found},
       page_offsets=[p["meta"]["offset"] for p in pages if args.start<=p["meta"]["offset"]<=args.end],
       native_catalogue_universe_retrieved=len(by_id))
    (root/f"ulule-public-catalogue-{args.start}-{args.end}-review.json").write_text(json.dumps(out,ensure_ascii=False))
    print(len(found),len(pending),dict(counts))

if __name__=="__main__":
    main()
