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

rules += [
 ("solidarity_named_rally",r"\b(?:4L trophy|europ.raid|troph[ée]e roses des sables|rallye a[ïi]cha des gazelles|student challenge)\b",r"\b(?:humanitaire|[ée]quipage|solidair\w*|rallye|pr[ée]parer (?:la|notre) 4L|m[ée]canique|participation|financ\w*|association|aventure automobile|supplies|raid)\b","A named real-world rally paired with the team, participation, transport or charitable deliverable."),
 ("specific_food_venue",r"\b(?:food.truck|salon de th[ée]|boulangerie|p[âa]tisserie|microbrasserie|brasserie artisanale|bar [àa] bi[èe]res|torr[ée]faction|cuisine mobile|[ée]picerie|restaurant|cantine|caf[ée] associatif|fromagerie|camion.pizza|produits fermiers|mara[îi]chage|savonnerie)\b",r"\b(?:ouvertur\w*|ouvr\w*|install\w*|cr[ée]a\w*|[ée]quip\w*|inaugur\w*|agenc\w*|terrasse|produc\w*|achet\w*|achat|four|camion|cuisine|p[âa]tisserie|bi[èe]re|[ée]piceri\w*|pains?|semences|serre|march[ée]|livrais\w*|r[ée]nov\w*)\b","A named food/craft product or physical service and the concrete operation funded."),
 ("specific_community_infrastructure",r"\b(?:jardin partag[ée]|potager p[ée]dagogique|[ée]cole|orphelinat|refuge animalier|refuge pour chats|refuge pour chiens|centre de soins|h[ôo]pital|dispensaire|biblioth[èe]que|m[ée]diath[èe]que|maison de quartier|association f[ée]line|atelier de c[ée]ramique)\b",r"\b(?:construction|reconstruction|acheter|achat|r[ée]nov\w*|[ée]quip\w*|scolair\w*|fournitures|st[ée]rilisation|v[ée]t[ée]rinair\w*|am[ée]nag\w*|cl[ôo]ture|soins|plantation|irrigation|four|toiture|salle de classe)\b","A specific existing or proposed community service and the funded physical work, equipment or care."),
 ("concrete_stage_deliverable",r"\b(?:th[ée][âa]tre|spectacle vivant|festival de danse|cirque contemporain|pi[èe]ce de th[ée][âa]tre|com[ée]die musicale|concert|tourn[ée]e)\b",r"\b(?:repr[ée]sentations?|chor[ée]graph\w*|interpr[èe]tes?|sc[èe]ne|costumes|sc[ée]nograph\w*|com[ée]dien\w*|danseur\w*|metteur|mise en sc[èe]ne|orchestre|billetterie|billets|accueil du public|programmation|r[ée]p[ée]tition)\b","A specified performance and named physical stage, artists, production work or ticketing.")
]
rules += [
 ("language_specific_rallies",r"\b(?:rallye|troph[ée]e|comp[ée]tition|ultra.trail|marathon|semi.marathon|trail running)\b",r"\b(?:raid humanitaire|course [àa] pied|frais d.inscription|frais de transport|championnat|course automobile|[ée]quipage|licenci[ée]s?|marathon de Paris|marathon de New York|course en montagne|ravitaillement|condition physique|piste cyclable)\b","The creator names a real-world competition and one of its specific expenses or sporting operations."),
 ("sports_club_facilities",r"\b(?:club de (?:rugby|football|tennis|karat[ée]|judo|basket)|stade|[ée]cole de danse|terrain de tennis|tournoi de (?:rugby|football|tennis)|salle d.escalade|patinoire|foyer sportif|skatepark|voilier|catamaran|club d.aviron)\b",r"\b(?:acheter|mat[ée]riel sportif|achat du mat[ée]riel|vestiaires|tournoi|comp[ée]tition|saison sportive|entra[îi]nement|locaux|r[ée]paration|r[ée]nover|voile|infrastructur\w*|[ée]quipement|travaux|remplacer|piste|course|comp[ée]titeurs)\b","The funded item is a real-world sports facility, equipment or participation with a stated physical use."),
 ("local_school_physical_deliverables",r"\b(?:[ée]cole primaire|[ée]cole maternelle|salle de classe|[ée]cole au S[ée]n[ée]gal|coll[èe]ge public|foyer scolaire|biblioth[èe]que scolaire|cantine scolaire|aide scolaire|enfants scolaris[ée]s|soutien scolaire)\b",r"\b(?:construire|travaux|r[ée]nov\w*|cahiers|manuels scolaires|dictionnaires|excursion scolaire|b[âa]timent|orphelinat|mat[ée]riel scolaire|mobilier|tables et chaises|place aux [ée]l[èe]ves|scolarisation|photocopieur|repas|sacs [àa] dos)\b","A named school or welfare setting and a concrete building, school resources or meal provision."),
 ("facility_for_animals",r"\b(?:sanctuaire|animaux abandonn[ée]s|chiens errants|st[ée]rilisation de chats|association de protection animale|pension [ée]quine|refuge|pension canine|chatterie)\b",r"\b(?:chiens?|chats?|[ée]quid[ée]s?|chevaux|lapins?|animalerie|st[ée]rilisation|v[ée]t[ée]rinair\w*|cages?|soins aux animaux|nourriture animale|liti[èe]re|abandonn[ée]s|enclos)\b","The project describes a real facility or care for specified non-game animals."),
 ("documented_real_world_print_subject",r"\b(?:ouvrage|livre|roman|r[ée]cit|catalogue|fanzine|monographie|atlas|brochure|carnet|magazine|impression|[ée]dition|revue)\b",r"\b(?:monuments historiques|jardins botaniques|recettes v[ée]g[ée]tariennes|histoire des femmes|portraits photographiques|cuisine locale|po[ée]sie contemporaine|t[ée]moignages de survivants|r[ée]cits autobiographiques|gravures originales|recettes familiales|histoire des chemins de fer|cahier de couture|livre d.art contemporain|guide de randonn[ée]e|revue litt[ée]raire|carnet ornithologique|histoire du village)\b","The author identifies a plain print edition and a specific real-world or fixed authored subject."),
 ("craft_food_and_body_care",r"\b(?:savons?|bougies?|cosm[ée]tique|cr[èe]me hydratante|huile essentielle|d[ée]odorant|shampoing|p[âa]te [àa] tartiner|moutarde|condiments?|infusions?|tisane|granola|biscuiterie|bi[èe]re|confitures?|t[ée]rroir|pain au levain|p[âa]t[ée] v[ée]g[ée]tal|pizza|caf[ée] torr[ée]fi[ée])\b",r"\b(?:saponification|fabriqu\w*|artisana\w*|sortie de four|ingr[ée]dients?|beurre de karit[ée]|cire v[ée]g[ée]tale|confiturier|d[ée]gustation|m[ée]lange|lait cru|[ée]quitable|beurre de cacao|levain naturel|miel bio|huiles v[ée]g[ée]tales|en bouteille|brass[ée]e|emballages?|four [àa] pain|labellis\w*|produi\w* local(?:es?)?)\b","The campaign describes a specified food or body-care product and a concrete preparation, material or delivery detail."),
 ("fabric_production",r"\b(?:sous.v[êe]tements?|chemises?|robes?|chaussures?|sweats?|shorts?|vestes?|bijoux?|colliers?|ceintures?|maillots?|serviettes?|sacs?|pochettes?|doudounes?|bandanas?)\b",r"\b(?:toile de coton|toile recycl[ée]e|cuir v[ée]g[ée]tal|coton organique|coton biologique|polyester recycl[ée]|tricot[ée]s?|fabriqu\w* en (?:France|Europe|Italie|Espagne|Portugal)|petites? s[ée]ries?|mati[èe]res? recycl[ée]es?|confectionn\w*|tiss[ée]e? en|broderie|diff[ée]rentes? tailles?|collection capsule)\b","The creator couples a specified personal good with material, sewing or physical manufacture."),
 ("facilities_local_operation",r"\b(?:commerce de proximit[ée]|h[ôo]tel|cave [àa] vins|cave vigneronne|garage automobile|atelier de poterie|atelier de couture|salon de coiffure|centre culturel|bar [àa] vins|cave [àa] vin|centre d.accueil|commerce ambulant|studio d.enregistrement|b[âa]timent class[ée]|moulin [àa] eau|tiers.lieu)\b",r"\b(?:bail commercial|travaux|r[ée]ouverture|inauguration|installer|repreneur|am[ée]nagement|toiture|fonds de commerce|circuit court|artisan local|menuis\w*|locaux|premi[èe]re ouverture|acheter|[ée]quipements?|r[ée]habilit\w*|construire|cr[ée]er un lieu|mobilier)\b","The pitch identifies a local business or facility and a concrete expense, material or opening activity."),
 ("real_world_utility_apps",r"\b(?:application|plateforme|site internet|site web|outil num[ée]rique|extension web|logiciel|website|mobile app)\b",r"\b(?:payer ses factures|commandes? de repas|garde d.enfants|gestion de stock|adoption de chats|recherche d.emploi|rechercher un emploi|apprendre l.anglais|cherche des professionnels|covoiturage|[ée]conomies d.[ée]nergie|r[ée]servations? de billets|composer des repas|lecteur audio|portail de sant[ée]|prise de rendez.vous|to store your receipts|booking appointments|route planning for cyclists)\b","The author specifies ordinary software and a concrete real-world workflow covered by its offer."),
 ("documentary_people_and_place",r"\b(?:film|documentaire|court.m[ée]trage|vid[ée]o|long.m[ée]trage|podcast|projection|tournage|documentary)\b",r"\b(?:interviews? de (?:paysans|habitants|musiciens|artisans|survivants|b[ée]n[ée]voles)|[ée]leveurs|artistes de rue|[ée]cole de cin[ée]ma|collecte de t[ée]moignages|portrait d.un musicien|v[ée]ritable histoire de|citoyens ordinaires|projections publiques|paysages? documentaires?|r[ée]alisatrice|aide aux r[ée]fugi[ée]s|film festival|oral history)\b","The creator identifies an audiovisual format and a concrete documentary subject or public screening.")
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
        if all(pair) and pair[0].group(0).casefold()!=pair[1].group(0).casefold():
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
