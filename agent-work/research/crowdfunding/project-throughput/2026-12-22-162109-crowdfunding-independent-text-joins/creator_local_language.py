"""Find creator-described products and regional map candidates in several archive languages."""
from collections import Counter,defaultdict
import json
import re
import sqlite3

from creator_cache import root
from review_join import normalize

patterns = {
"fr":(
 r"\b(?:court[ -]métrage|long[ -]métrage|film documentaire|roman graphique|bande dessinée|livre (?:de recettes|pour enfants)|recueil de (?:poèmes|nouvelles)|album (?:musical|de chansons)|lancer (?:une|notre) brasserie|ouvrir (?:un|une|notre) (?:restaurant|boulangerie|café)|torchons?|bijoux en |montre(?:s)? automatique(?:s)?)\b",
 r"\b(?:tournage|acteu\w+|acteur|actrice|monter|montage|réalis\w+|cinéma|projection|scénario|chapitres?|planches?|dessin\w+|auteur\w*|illustr\w+|imprim\w+|éditeu\w*|édition|pag\w+|lecture|recettes?|vinyle|studio|enregistr\w+|musicien\w*|chansons?|prépar\w+|fournil|farine|artisan\w*|la fabrication|bois|email|émaill\w+|mécanique|boîtier|acier|brodé|nouvelle collection|coton)\b"),
"de":(
 r"\b(?:Kurzfilm|Dokumentarfilm|Spielfilm|Animationsfilm|Kinderbuch|Bilderbuch|Kochbuch|Comicroman|Broschüre|Gedichtband|Debütalbum|Studioalbum|Schallplatte|Armbanduhr|Halskette|Armband|Bäckerei|Café eröffnen|Kaffeerösterei)\b",
 r"\b(?:Dreharbeiten|Filmprojekt|Produktion|Kamera|Regie|Schauspiel\w*|Gedichte|Illustration\w*|geschrieben|veröffentli\w+|druck\w*|Druck\w*|Seiten|Vorlesen|Rezepte|Küche|Geschichten|Aufnahmen|Aufnahm\w+|Live\w*|Sänger\w*|Studi\w+|Songs|Musik\w*|Edelstahl|Leder|Metall|Holz|Keramik|handgefertigt|Bewegung|Uhrwerk|Röst\w+|Brötchen)\b"),
"es":(
 r"\b(?:película documental|cortometraje|largometraje|novela gráfica|libro (?:de cocina|para niños|infantil|de poesía)|álbum (?:musical|de estudio)|disco de vinilo|abrir (?:una|nuestra) cafetería|camisetas?)\b",
 r"\b(?:rodaje|grab\w+|actores?|cine|dirig\w+|montaje|producción|estreno|ilustr\w+|páginas?|dibuj\w+|public\w+|edición|impres\w+|letras?|novela|cuentos?|lectores?|autores?|recetas?|canciones|estudio|músic\w+|diseño|tejido|algodón|serigraf\w+|baristas?)\b"),
"it":(
 r"\b(?:cortometraggio|lungometraggio|film documentario|romanzo grafico|libro (?:di cucina|illustrato|per bambini|di poesie)|disco (?:in vinile|musicale)|album (?:musicale|in studio)|braccial\w+ artigianal\w+|aprire (?:una|la nostra) panetteria)\b",
 r"\b(?:girato|girare|regia|regista|riprese|attor\w+|cinema|montaggio|produzione|illustr\w+|capitoli|pagine|stamp\w+|edizione|ricette|racconti|lettori|autor\w+|registr\w+|canzon\w+|music\w+|acciaio|legno|ceramica|gioiell\w+|artigiana\w+)\b"),
"pt":(
 r"\b(?:curta[ -]metragem|longa[ -]metragem|filme documentário|história em quadrinhos|livro (?:infantil|ilustrado|de receitas|de poesia)|álbum de estúdio|disco de vinil)\b",
 r"\b(?:filmagem|filmado|rodagem|elenco|ator\w*|cinema|direç\w+|edição|produç\w+|public\w+|páginas?|poemas?|ilustr\w+|rec[eé]itas|leitores?|quadrinhos|músic\w+|grava\w+|estúdio|canções?)\b"),
}
patterns={k:tuple(re.compile(a,re.I) for a in v) for k,v in patterns.items()}
guard=re.compile(r"\b(?:gameplay|hexcrawl|ttrpg|rpg|rôle|rollenspiel|rollenspielbuch|spielregeln|gioco|juego|jogo|jdr|jdr\s|juegos|jeux?|joueurs?|mapa|cartograph\w+|hexagon\w+|hexágon\w+|dungeons?|dragons?|d[&n]d|5e|d20|deck|terrain|wargame|miniatures?|figurines?|worldbuilding|tabletop|role[ -]?playing|board[ -]?game|video[ -]?game|p[ée]n[çe]eil|jeu de plateau|dados de rol)\b",re.I)
regional=re.compile(r"\b(?:g[ée]n[ée]rat\w+ de (?:cartes|r[ée]gions|mondes)|cartes? (?:de|à) hexagones?|cartes? hexagonales?|cases? hexagonales?|explor\w+ (?:de |des |la |d'une )?(?:r[ée]gions?|wilderness)|hexadezimal\w+ karte|hexfelder|Hexkarte|Hexkarten|Hexraster|Weltenbau|spielwelt\w+ generie\w+|karten\w+ generator|exploraci[oó]n (?:hexagonal|regional)|mapas? (?:hexagonales?|por hex[aá]gonos)|hex[aá]gonos (?:de|para) (?:mapa|regi[oó]n)|esplorazione (?:a esagoni|regionale)|mappe? (?:a esagoni|esagonali)|exploraç[aã]o hexagonal|map[ae] hexagona\w+)\b",re.I)
rpg=re.compile(r"\b(?:jeux? de r[ôo]les?|rollenspiel\w*|jeu de r[ôo]le|spiel(e|er)leiter|juegos? de rol|jogos? de interpretaç[aã]o|jogos? de mesa|gioc[oh]i? di ruolo|jdr|ttrpg|rpg)\b",re.I)

def make_row(r, status, basis):
    k,title,dt,category,outcome,url,pitch,source,line,member,identity,group=r
    row=dict(platform="Kickstarter",native_id=k,title=title,launch_utc=dt,launch_year=int(dt[:4]),source_url=source,archived_category=category,outcome_as_reported=outcome,status=status,basis=basis)
    if identity:row["native_evidence_url"]=identity
    if member:row["source_locator"]={"physical_csv_line":line,"archive_member":member}
    if url:row["canonical_url"]=url
    return row

def records():
    db=sqlite3.connect(root/"1621-creator-cache.sqlite")
    grouped=defaultdict(list)
    for r in db.execute("SELECT * FROM archives"):grouped[r[0]].append(r)
    for k,data in grouped.items():
        native=[r for r in data if r[5]]
        if len({(normalize(r[1]),r[2],r[5]) for r in native})>1:continue
        if len({(normalize(r[1]),r[2]) for r in data})>1:continue
        yield k, sorted(data,key=lambda r:(len(r[6]),bool(r[5])),reverse=True)

def main():
    out=[];leads=[];audit={};counts=Counter()
    for k,data in records():
        for r in data:
            if regional.search(r[1]+" "+r[6]):
                leads.append(dict(row=make_row(r,"pending_primary_confirmation","Regional map or exploration indicator"),pitch=r[6],explicit_rpg=bool(rpg.search(r[1]+" "+r[6]))))
                break
        if any(guard.search(r[1]+" "+r[6]) for r in data):continue
        for r in data:
            pitch=r[6]
            for lang,(offer,detail) in patterns.items():
                subject=offer.search(pitch)
                if subject and (production:=detail.search(pitch[:subject.start()]+" "+pitch[subject.end():])):
                    out.append(make_row(r,"E:creator_funds_documented_non_rpg_product",f"The original {lang} pitch describes {subject.group()!r} with the production or delivery detail {production.group()!r}."))
                    audit[k]=pitch
                    counts[lang,r[11]]+=1
                    break
            else:
                continue
            break
    output={"rows":out,"audit":audit,"regional_leads":leads,"matches_by_language_and_source":{" ".join(k):v for k,v in counts.items()}}
    (root/"1621-creator-local-language.json").write_text(json.dumps(output,ensure_ascii=False))
    print(len(out),len(leads),counts)

if __name__=="__main__":
    main()
