"""Find creator previews that state a specific funded output in the known Ulule archive."""
from pathlib import Path
from collections import Counter
import gzip,json,re,unicodedata

def normal(s):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD",s.casefold().replace("’","'")) if not unicodedata.combining(c)).split())

RISK=re.compile(r"\b(?:hexag\w*|hexcrawl|hex map|hex crawl|point.?crawl|ttrpg|jdr|rpg\b|juego de rol|jeu de role|r[oô]liste|rollenspiel|gioco di ruolo|roleplay\w*|dungeons?|donjons?|dnd|shadowdark|pathfinder|mork borg|mausritter|cairn|wargame\w*|cartograph\w*|atlas|map generator|generateur de carte|generador de mapa|worldbuilding|miniatures?|figurine[s]?|expansions?|annexe[s]? ludique|syteme de jeu|plateau modulable|livre.jeu|meneurs? de jeu|sandbox|regles? de jeu|scenario[s]? de jeu|relanc\w*|relaunch\w*|relanz\w*|nouvelle campagne|upgrade kit|upgrade pack|gamebook)\b|\bd&d\b")
MIX=re.compile(r"\b(?:bonus|pack complet|contenu bonus|collecte mixte|bundle|cartes de jeu|jouable|playable|role ludique|jeu de societe|board game|juego de mesa|gezelschapsspel|boardgame|bordspel|schapsspel|regles du jeu|expansion set)\b")
P={
"film_or_animation":r"court[ -]?metrages?|long[ -]?metrages?|films? (?:documentaires?|de fiction|d.animation|de fin d.etudes|experimental|autobiographique)|(?:fiction|serie) audiovisuelle|web[ -]?serie|video clip(?: musical)?|clips? musicaux?|short films?|animated (?:short|feature|film)|feature film|cortometrajes?|cortometraggio|film documentario|korte film|kortfilm|pelicula documental|documentary film",
"music_recording":r"album (?:musical|de musique|de chansons|de jazz|de rock|de metal|de rap|en vinyle)|(?:enregistrer|enregistr\w+ de|mixage de|mastering de|press\w+ de|produ\w+ de) (?:notre |mon |un |d.un |du |le |l.|cet |de mon |de notre |de leur |de son )?(?:premier |nouveau |deuxieme |dernier )?(?:albums?|disques?|ep\b|cd\b|vinyles?)|record(?:ing)? (?:our |my |the )?(?:first |new |debut )?(?:album|ep\b)|pressage vinyle|premier single|cancion original|primer disco|album de estudio|debuutalbum|debuut.?(?:ep|cd)",
"fixed_comic_or_illustration":r"bandes? dessinees?|graphic novels?|novela grafica|fumetti|(?:album|tome) de bd|comic books?|comic anthology|art[ -]?books?|livres? d.art|albums? photos?|livres? (?:photo\w*|illustres?)|enfants illustres|fanzine de (?:photo|poesie|cinema)|foto.?boek|livro ilustrado|libro illustrato|libro ilustrado|carnet de dessins|sketchbook|cahiers? de coloriage|livres? de coloriage",
"fixed_written_publication":r"romans? (?:de fantasy|de fantaisie|de science.fiction|de science.fantasy|de romantasy|d.aventure|d.enquete|a suspense|policiers?|fantastiques?|historiques?|autobiographiques?|jeunesse|graphiques?|d.epouvante|d.horreur)|(?:premier|deuxieme|nouveau|mon|notre|le) (?:premier |prochain )?romans?\b|(?:recueil|anthologie) (?:de nouvelles|de poesie|de poemes|de textes|de recits)|livres? (?:de recettes|de cuisine|pour enfants|autobiographiques?|de temoignages)|carnets? de voyage|collection de poesie|poetry (?:book|collection)|illustrated children.s book|novela historica|novela fantastica|novela de fantasia|libro (?:de recetas|de poemas|de cocina)|literary magazine|revue (?:litteraire|scientifique)|kinderboek|gedichtenbundel|livro de poesia",
"theatre_or_performance":r"spectacles? (?:de danse|de cirque|de marionnettes?|de theatre|de musique|pour enfants)|pieces? de theatre|representations? theatrales?|comedie musicale|festival (?:de theatre|de cirque|de musique|de danse|de films?|de cinema)|theatre d.improvisation|recital (?:de piano|de guitare|classique)|concert (?:de jazz|de musique|acoustique|classique)|danse contemporaine",
"physical_exhibition":r"exposition (?:photographique|de photographies|de peinture|de sculptures|de dessins)|exhibition of (?:photographs|paintings|sculpture)|expo photo|exposicion fotografica|mostra fotografica|fototentoonstelling",
"restaurant_or_food":r"(?:ouverture|reouverture|reprise|creation|ouvrir|lancement|installation) (?:de |du |d.un |d.une |de mon |de ma |de notre |un |une |de la |mon |ma |notre |le |la ){1,4}(?:restaurant|food[ -]truck|salon de the|epicerie|boulangerie|patisserie|chocolaterie|cafe associatif|microbrasserie)|(?:production|fabrication) (?:de |du |d.un |d.une ){1,3}(?:chocolat|cafe|biere|pain|fromage|pates alimentaires|jus de fruits|miel|sauce soja)|sauc(e|es) soja (?:artisanale|bio)",
"physical_venue":r"(?:renovation|amenagement|construction|ouverture|reouverture|reparation|restauration) (?:de |du |d.un |d.une |de mon |de ma |de notre |un |une |de la |mon |ma |notre |le |la ){1,4}(?:micro[ -]?creche|cabinet medical|clinique veterinaire|refuge|salle de spectacles|salle de danse|salle de repetitions|centre equestre|atelier de ceramique|ecole maternelle|salle de classe|bibliotheque|librairie|batiment historique|eglise|chapelle|toit|grange|ferme|orphelinat)|station de lavage canine",
"clothing_or_consumer_goods":r"(?:produire|fabrication|creer|creation|production|confection|collection|lancement|fabriquer|precommande) (?:de |du |d.un |d.une |une |de ma |de mon |de notre |d.une nouvelle |des |un |notre |mon |ma ){1,5}(?:vetements?|tee[ -]?shirts?|chaussures?|vestes?|bijoux|chaussettes?|jouets? pour bebe|robes?|parures?|savons?|bougies?|sacs? a dos|pochettes? d.ordinateur|lunettes?|meubles?|porte[ -]?cles?|cartes postales)|(?:marque|ligne|collection) (?:de |d.)?(?:vetements|bijoux|chaussures|accessoires de mode|cosmetiques|chaussettes|savons|bougies)|rijdende koffiebar|schoenen collectie",
"real_sport_or_expedition":r"(?:participation |participer |inscription )?(?:au |aux |a la |a l.)?(?:4l trophy|marathon (?:de paris|de berlin|de londres|de new york|de venise)|rallye aicha des gazelles|trophee roses des sables|europraid|trek rose trip|paris dakar)|cham(?:pionnat|pionnats) (?:de france|de belgique|du monde) de (?:rugby|football|natation|escrime|aviron|judo|boxe|cyclisme)|(?:tour du monde|traversee (?:de |du |d.)[a-z ]{2,25}|expedition|periple) (?:a velo|en kayak|en voilier|en camping[ -]car|a la rame)",
"local_aid_or_service":r"(?:acheter|achat|fournir|distribution|acquisition) (?:de |du |d.un |d.une |des |une |un ){1,4}(?:defibrillateurs?|fournitures scolaires|appareils auditifs|repas chauds|fauteuils roulants|materiel medical|materiel sportif|materiel agricole)|bourses scolaires pour|voyage (?:humanitaire|solidaire) (?:au |en |a |pour )|repas pour (?:les sans.abri|les plus demunis)|aide alimentaire aux|stage infirmier en",
"closed_card_deck":r"jeu de (?:7|sept) familles|jeu de (?:52|54|78) cartes|oracle divinatoire|tarot divinatoire|jeu d.echecs|gokk? poker|(?:jeu|partie) de memory",
}
P={k:re.compile(r"\b(?:"+v+r")\b") for k,v in P.items()}
HAVE=re.compile(r"\b(?:acheter|produire|lanc\w*|lancem\w*|creation|creer|financ\w*|soutenir|realiser|decouvr\w*|pre.?vente|pre.?command\w*|ouvrir|sortie|fabriqu\w*|publi\w*|edition|impri\w*|enregistr\w*|repar\w*|venez|aid\w*|partici\w*|contribu\w*|concour\w*|notre|mon|ma|nous|my|our|launch|fund\w*|join|play|recording|we|album|campaign|support|publica\w*|financia\w*|produc\w*|nuovo|primo|abbiamo|ons|mijn|nieuw\w*|uitgave|steun\w*|collabor\w*|impres\w*|promov\w*)\b")

def run(source,folder):
    out=[]
    finds=[]
    misses=[]
    held=Counter()
    for r in map(json.loads,gzip.open(source,"rt")):
        title,pitch=r["title"],r["pitch"]
        t,v=normal(title),normal(pitch)
        text=t+" "+v
        if not title or not pitch or RISK.search(text) or MIX.search(text):
            finds.append(r["native_id"])
            held["mixed_possible_or_missing_caption"]+=1
            continue
        hits=[]
        for k,rx in P.items():
            a,b=rx.search(t),rx.search(v)
            if b and (len(v.split())>=5 or a) or a and HAVE.search(v) and len(v.split())>=5:
                hits.append((k,(b or a).group(),"creator_pitch" if b else "creator_title"))
        if len(hits)!=1:
            misses.append(r["native_id"])
            held["short_ambiguous_or_multiple_outputs"]+=1
            continue
        k,w,field=hits[0]
        if len(set(t.split())&set(v.split()))>0 or HAVE.search(text):
            out.append({**r,"decision_status":"pending_quality_review","rule":k,"matched_scope":w,"witness_field":field})
        else:misses.append(r["native_id"]);held["weak_connection_to_offer"]+=1
    (folder/"catalogue-proposed.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in out))
    (folder/"catalogue-other-ids.json").write_text(json.dumps(misses,separators=(",",":"))+"\n")
    (folder/"catalogue-risk-ids.json").write_text(json.dumps(finds,separators=(",",":"))+"\n")
    print(len(out),Counter(r["rule"] for r in out),held)
if __name__=="__main__":
    run(Path("batch74/frontier-protected.ndjson.gz"),Path("batch74"))
