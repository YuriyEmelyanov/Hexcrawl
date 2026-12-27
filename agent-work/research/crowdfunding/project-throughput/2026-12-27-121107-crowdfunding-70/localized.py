"""Reopen multilingual Kickstarter pitches that explicitly describe concrete funded offers."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

out, audit, exclusions, *sources = map(Path, sys.argv[1:])
known = {json.loads(line)["native_id"] for line in exclusions.open(encoding="utf-8")}
risk = re.compile(
    r"(?i)\b(?:hex\w*|point.?crawl|maps?|mapas?|mapmaker|cartograph\w*|terrain|"
    r"sandbox|dungeons?|dnd|d&d|5e|d20|rpg\w*|ttrpg\w*|table.?top|jdr|"
    r"role.?play\w*|jeu[x]?|joueurs?|juegos?|jugar|jogos?|jogador\w*|brettspiel\w*|"
    r"rollenspiel\w*|rollspel\w*|spel\w*|gioch\w*|dados|dadi|dices?|drach\w*|karten|"
    r"game\w*|miniatur\w*|fantas\w*|relanz\w*|reimpresi[oó]n|réédition|neuauflage|"
    r"livre.jeu|mappa|règles|regelwerk|reglas|aventura interactiva|atlas)\b"
    r"|地図|骰子|遊戲|桌游|ロールプレイ|ボードゲーム|ボドゲ|ゲーム|角色扮演|地图|TRPG|ролев|настольн|карта|гекс"
)
groups = [
    (
        "ES", "film, audio or stage production",
        r"cortometraje|largometraje|película|documental|serie web|webserie|teatro|espectáculo|audiolibro|músic[ao]|canciones|videoclip|disco|álbum|concierto|recital",
        r"financiar|financiación|nos ayudes|ayúdanos|ayudar|producir|producción|rodar|rodaje|filmar|realizado|realización|estrenar|estreno|editar|edición|grabación|grabar|mandar a imprimir|publicar|presentar|terminar|festival|ensayos|mezcla|ensamble|aportación|sinopsis|equipo de producción|sacar adelante|llevar a cabo|estrenamos|financia",
    ),
    (
        "ES", "specific publication or commercial offer",
        r"cuentos infantiles|libro infantil|libro ilustrado|libro de cocina|poesía|recetario|ilustraciones|cómic|tebeo|novela|pinturas|animales domésticos|camisetas|sudaderas|zapatos|calzado|calcetines|velas aromáticas|cosméticos|restaurante|panadería|pastelería|chocolate|cerveza|comida|alimentos|cafetería|huerto|jardín|miel|salsas|café",
        r"imprimir|publicar|edición|escribir|autores?|compra|adquirir|elaborar|elaboración|recetas|producir|producción|crear|confeccionar|decorar|fabricar|venta|emprender|lanzar|poner en marcha|comercializar|abrir|apertura|financiación|financiar|ilustrad\w*|ilustrar|nuestra|nuestro|estampad\w*|suscrib\w*|envasar|cultivar|ofrecer",
    ),
    (
        "FR", "film, audio or stage production",
        r"court.métrage|long.métrage|documentaire|cinéma|film|filmographie|websérie|spectacle|pièce de théâtre|comédie musicale|répétitions|carnet de voyage|album|orchestre|musique|concert|tournée|enregistrement|chansons|vidéoclip",
        r"réalis\w*|financ\w*|tournag\w*|tourn\w*|produc\w*|créat\w*|soutien|soutenir|"
        r"contribu\w*|post.production|captation|particip\w*|sortie|aider|joué sur scène|filmer|"
        r"pièce|enregistr\w*|collecter|mont\w*|diffus\w*|édition|écrire|mon premier|notre premier|"
        r"donner vie|faire vivre|première œuvre|sélection festival|récolter",
    ),
    (
        "FR", "specific print or manufactured offer",
        r"livre|bande dessinée|bd|recueil|roman|livret|livre illustré|recettes|cuisine|illustrations|"
        r"photographies|expo photo|céramique|porcelaine|vêtements|tee.shirts?|t.shirts?|chaussures?|"
        r"bijoux|bracelets?|sacs?|bracelets?|bougies|poterie|friperie|boulangerie|pâtisserie|"
        r"restaurant|bière|chocolat|café associatif|potager|jardin partagé",
        r"fabriqu\w*|soutenir|soutien|publi\w*|imprim\w*|écrire|lanc\w*|financ\w*|"
        r"cré\w*|édit\w*|dessin\w*|ouvr\w*|manger|dégust\w*|command\w*|ouvr\w*|"
        r"cuir|tissu|cosmétique|artisan\w*|naturels?|récolt\w*|atelier|fourn\w*|ach[eè]t\w*",
    ),
    (
        "DE", "film, publication, or physical production",
        r"kurzfilm|dokumentarfilm|spielfilm|filmproduktion|kinofilm|theaterstück|bühnenshow|"
        r"musikalbum|debütalbum|aufnahmen|single|schallplatte|konzert\w*|drehbuch|"
        r"kinderbuch|bilderbuch|kochbuch|roman|buch|fotobuch|fotokalender|lieder|"
        r"fahrrad\w*|led\s+leucht\w*|hochbeet\w*|bäckerei|brauerei|weingut|"
        r"schokolade|restaurant|kleidung\w*|schuhe|schmuck|silberschmuck|messerset|keramik",
        r"unser\w*|mein\w*|finanzier\w*|förder\w*|beteili\w*|unterstütz\w*|"
        r"eröffn\w*|ersch(ei|ie)n\w*|entwickel\w*|veröffentli\w*|film\w*|"
        r"dreh\w*|druck\w*|produzier\w*|verlag\w*|gestalt\w*|"
        r"aufnehmen|schreiben|illustrie\w*|näh\w*|handgefertig\w*|bauen|erwerb\w*|"
        r"pflanz\w*|anbau\w*|regional\w*|handgemach\w*",
    ),
    (
        "IT", "publication, screen, music or food product",
        r"cortometraggio|lungometraggio|documentario|film|pellicola|spettacolo|album|disco|"
        r"fumett\w*|romanzo|libro|libri|raccolta di poesie|mostra fotografica|fotografie|"
        r"birra|cioccolato|ristorante|pasticceria|panificio|salsa|gelato|calzature|gioielli",
        r"pubblic\w*|finanzi\w*|realizz\w*|produc\w*|prodotto|ristamp\w*|scritt\w*|"
        r"illustr\w*|tournée|film\w*|riprese|pubblico|distribuzion\w*|lanci\w*|"
        r"aprire|sostener\w*|acquist\w*|birrificio|biologico|artigianal\w*|"
        r"registra\w*|mostra|esposizione|la musica|canzon\w*",
    ),
    (
        "PT", "publication, screen, music or food product",
        r"curta.metragem|longa.metragem|filme|documentário|livros?|novela|romance|livro infantil|"
        r"fotografias|livro de receitas|poemas|exposição|música|espetáculo|álbum|canções|"
        r"cerveja|restaurante|pastelaria|padaria|sabonete|cerâmica",
        r"produ\w*|grav\w*|public\w*|edit\w*|realiz\w*|financ\w*|"
        r"abertura|cultiv\w*|apoi\w*|projeto|livrari\w*|fotográf\w*",
    ),
    (
        "JA", "explicit publication, performance, or merchandise",
        r"短編映画|映画制作|映画祭|自主制作映画|ドキュメンタリー|写真集|詩集|絵本|児童書|音楽アルバム|音楽公演|音楽祭|演奏会|オリジナルCD|舞台公演|服飾|手芸|陶器|文房具|焼き物|カメラ用品",
        r"制作|製作|出版|上映|収録|写真|子供|読者|印刷|著者|音楽|演奏|録音|公演|監督|出演|支援|応援|販売|発送|職人|工房",
    ),
]
rules = []
for lang, family, name, use in groups:
    boundary = "" if lang=="JA" else r"\b"
    rules.append((lang,family,re.compile(boundary+"(?:"+name+")"+boundary,re.I),
                  re.compile(boundary+"(?:"+use+")"+boundary,re.I)))
language_markers = {
    "ES": re.compile(r"\b(?:el|del|la|las|los|una|nuestro|nuestra|con|para|queremos|en|de|es)\b", re.I),
    "FR": re.compile(r"\b(?:le|les|une|notre|pour|avec|dans|vous|des|du|un|de|plus)\b", re.I),
    "DE": re.compile(r"\b(?:ein\w*|der|das|die|mein\w*|unser\w*|für|über|mit|von|und|ist)\b", re.I),
    "IT": re.compile(r"\b(?:il|lo|la|gli|nostro|nostra|della|delle|del|con|questo|questi|per|un|uno)\b", re.I),
    "PT": re.compile(r"\b(?:uma|não|nosso|nossa|meu|minha|com|para|pelo|pela|que|uma|na|do|da|um|de)\b", re.I),
}
counts = Counter()
samples = {}
rng = random.Random(261227)
with out.open("w",encoding="utf-8") as file:
    for source in sources:
        with source.open(encoding="utf-8") as incoming:
            for row in map(json.loads,incoming):
                i=row["native_id"]
                if i in known:
                    continue
                title=unicodedata.normalize("NFC",row["title"])
                pitch=unicodedata.normalize("NFC",row["pitch"])
                if len(pitch)<28 or risk.search(f"{title} {pitch} {row.get('profile_blurb','')}"):
                    continue
                for lang, family, format_rule, action_rule in rules:
                    action=action_rule.search(pitch)
                    offer=format_rule.search(pitch)
                    if offer is None or action is None or offer.span()==action.span():
                        continue
                    if lang!="JA" and (len(pitch.split())<6 or len(set(language_markers[lang].findall(pitch.casefold())))<2):
                        continue
                    row.update(status="excluded_explicit_non_target_offer",rule=family,
                               evidence_language=lang,positive_medium=offer.group(),positive_action=action.group())
                    known.add(i)
                    key=f"{lang}: {family}"
                    counts[key]+=1
                    keep=samples.setdefault(key,[])
                    if len(keep)<8:
                        keep.append(row)
                    elif (position:=rng.randrange(counts[key]))<len(keep):
                        keep[position]=row
                    print(json.dumps(row,ensure_ascii=False),file=file)
                    break
audit.write_text(json.dumps({"rules":counts,"samples":samples},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
