"""Cross-check explicit project objects with the publisher's archived category and source row."""
from pathlib import Path
from collections import Counter
import gzip,json,re
from catalogue import normal,RISK,MIX

TAGS={
 'print_or_comic': {'bandes-dessinees','publishing-journalism','edition-journalisme','literature-publishing'},
 'music':{'music','musique'},
 'film':{'film','film-video','cinema-video','cinema'},
 'food':{'food','food-drink','food-cuisine','culinary'},
 'fashion_objects':{'craft-crafts','art-craft','fashion-design','mode-design'},
 'social_venue':{'local','citizen','charities-citizen','citoyen','solidarity','arts-culture','theater-dance'},
 'in_person_sport':{'sports','sport'},
}
RULES={
 'print_or_comic':r"\b(?:roman|graphic novel|romans|roman-photo|livre|livres|recueil|poesie|fanzine|manga|mangas|bd|bande dessinee|bande-dessinee|artbook|anthologie|comic[s]?|tome[s]? [0-9]+|(?:saga|duologie|trilogie) (?:romantasy|fantasy|litteraire)|romance (?:historique|lesbienne|de noel|contemporaine|fantastique)|romantasy (?:m/m|mm|lesbienne|saphique)|biographie|(?:nouvelle|une|ma|mon|premiere|publier) romance|kinderboek|romanzo|libro|gedichtenbundel|novela|livro|sprookjesboek|libri|stripverhaal|stripalbum|edici[oó]n ilustrad[ao])\b",
 'music':r"\b(?:album|disque|premier single|premier ep|nouvel ep|debut ep|vinyles?|presse[sr]? en cd|pressage en cd|sortie de (?:notre|mon) ep|nieuw album|eerste ep|muziekalbum|disco|dischi|discos|vinili)\b",
 'film':r"\b(?:court[ -]?metrages?|long[ -]?metrages?|documentaires?|web[ -]?series?|court[ -]?metrage|film de fin d.etudes|film d.animation|kortfilm|cortometraje|largometraje|pelicula|film documentaire|feature film|short film|cortometraggio|court de fiction|serie documentaire)\b",
 'food':r"\b(?:food[ -]truck|restaurant|salon de the|epicerie|patisserie|chocolaterie|restau de|microbrasserie|foodtruck|maraichage|micro.ferme|comptoir gastronomique|glacier artisanal|sauce soja|biscuits? artisanaux?|boisson petillante|cafe associatif|compote proteinee|boite a the|fromagerie|gaufres? artisanales?|vin biologique|olive[rs]?|nocciole)\b",
 'fashion_objects':r"\b(?:pret[ -]a[ -]porter|maroquinerie|manufacture de bijoux|maison de joaillerie|couture responsable|tee[ -]?shirts?|chaussures?|vestes?|bijoux faits main|joaillier|artisan cordonnier|bracelets? en|chaussettes?|manufacture de ceramique|cosmetiques naturels|eau de parfum|savons? solides?|parfums? d.interieur|parfum d.interieur)\b",
 'social_venue':r"\b(?:micro[ -]?creche|epicerie solidaire|repas chauds|restaurant solidaire|collecte alimentaire|hebergement d.urgence|refuge pour animaux|defibrillateur|prothese|fournitures scolaires|aide humanitaire|micro.ferme pedagogique|ecole maternelle|salle municipale|travaux d.isolation|cafe associatif|local associatif|produits de premiere necessite|foyer pour sans.abri)\b",
 'in_person_sport':r"\b(?:marathon de [a-z]+|championnats? du monde de [a-z]+|mon premier marathon|coupe de france de|bourse de triathlon|europraid|4l trophy|course cycliste|raid aicha des gazelles|haute route a velo|championnats? d.europe d|club de rugby|ecole de [a-z]+boxe|crossing the atlantic|atlantic row|championnats? de cyclisme)\b",
}
RULES={k:re.compile(v) for k,v in RULES.items()}
RISK2=re.compile(r"\b(?:jeu[x]?|game[s]?|gioc[oh]|juego[s]?|gamebook|expansion|role playing|roleplay\w*|gm screen|wargame|ecran du mj|cartes de jeu|jeu de role|campaign guide|dungeons?|donjons?|cartograph\w*|atlas|toolkit|figurines?|miniatures?|guide du joueur|compendium|pdf interactif|map pack)\b")
AUX=re.compile(r"\b(?:sortie|bienvenue|aidez|aider|contribu\w*|merci|projet|particip\w*|sout\w*|lanc\w*|financ\w*|edition|volume|tome|collection|objet|nouveau|nouvelle|un|une|notre|ma|mon|votre|vous|produ\w*|sorti\w*|publ\w*|vous|precomman\w*|pre.?vente|tiret|commande|premier|deuxieme|nouvelle|bientot|livr\w*|rejoign\w*|contribu\w*|support|discover|discover|gefinanc\w*|uitgave|novela|libro|lanz\w*|publica\w*|uscita|financ\w*|abbiamo|nuov\w*|verkopen|maak|maken|eerste|ontdek|nieuw\w*|onze|boeken)\b")
def run(root):
    p=Path(root)
    src=list(map(json.loads,gzip.open("batch74/frontier-protected.ndjson.gz","rt")))
    by_ref={}
    hits=[]
    ct=Counter()
    for r in src:
        title,pitch=r["title"],r["pitch"]
        if not title or not pitch or not r.get("archive"):continue
        t,v=normal(title),normal(pitch)
        text=t+" "+v
        if RISK.search(text) or MIX.search(text) or RISK2.search(text):continue
        ref=r["archive"]
        if ref not in by_ref:
            f=ref.replace("/","__")
            f=next(d/f for d in (Path("batch70"),Path("batch73")) if (d/f).exists())
            pages=json.load(gzip.open(f,"rt"))
            by_ref[ref]={(page["meta"]["offset"],x["id"]):x for page in pages for x in page["projects"]}
        source=by_ref[ref][r["offset"],r["native_id"]]
        group=source.get("tag")
        if isinstance(group,dict):group=group.get("slug")
        if not isinstance(group,str):continue
        assert source["absolute_url"]==r["canonical_url"] and source["date_start"][:10]==r["launch_utc"][:10] and source["finished"]
        match=next(((k,pattern.search(v) or pattern.search(t)) for k,pattern in RULES.items() if group in TAGS[k] and (pattern.search(v) or pattern.search(t))),None)
        if match and len(v.split())>=5 and AUX.search(text):
            k,m=match
            hits.append({**r,"decision_status":"pending_quality_review","rule":"archived_offer_"+k,"matched_scope":m.group(),"operator_tag":group,"witness_field":"creator_title_and_pitch", "platform_outcome":"cancelled" if source.get("is_cancelled") else "funded" if source.get("goal_raised") is True else "below_goal" if source.get("goal_raised") is False else "unverified_terminal_outcome"})
            ct[k]+=1
    (p/"catalogue-specific-proposed.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in hits))
    print(ct,len(hits))
if __name__=="__main__":
    run("batch74")
