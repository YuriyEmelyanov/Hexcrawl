"""Find creator-form matches in the pinned residual campaign index."""
import gzip
import json
import re
import sys
import unicodedata
from collections import Counter
project_types = {
    "Recorded music": (
        r"\b(?:disque|album|disco|cd|lied\w*|ep|cd.release|schallplatte|vinyle|vinilo|vinile|single|videoclip|video.musical|clip musical)\b",
        r"\b(?:musiqu\w*|musica\w*|musika\w*|soundtrack|record\w*|lied\w*|enregistr\w*|chanson\w*|groupe|studio|guitarr\w*|can[ct]i\w*|orquest\w*|violon\w*|compil\w*|konzert\w*|tournee|musiker\w*|banda|concerto|compagnie|musica|produccion|maquette|band\w*|sanger\w*|rock|jazz|folk|chorale|klavier|disque|disco|album)\b",
    ),
    "Screen production": (
        r"\b(?:filme|kurzfilm|kinofilm|cortometr\w*|cortometraj\w*|documental|dokumentarfilm|documentaire|court.metrage|long.metrage|documentario|doku|web.serie|webserie|film.d.animation|film\s+documental|pelicula)\b",
        r"\b(?:documentaire|cine\w*|film\w*|produc\w*|tournag\w*|realisa\w*|festival|rodaje|montaj\w*|screening|dvd|audiovisual|court.metrage|script|guion|actores|cinema|animation|animacion|documental|escena|post.produc\w*|langfilm|dreharbeit\w*|kino\w*|schauspiel\w*|realisier\w*|interview\w*|proyec\w*|attori|sceneggiatura|video)\b",
    ),
    "Physical food offer": (
        r"\b(?:boulangerie|patisserie|traiteur|creperie|restaurant|cafeteria|birreria|micro.brasserie|pasteleria|cerveceria|taberna|pasticceria|gelateria|baeckerei|backerei|backhaus|r[oa]esterei|bauernhof|pizzeria|vinoteca|weinbar|restaurantbetrieb|chocolateri[ae]|biscuiterie|distillerie|destileria|cocktailbar|epicerie|negocio de comida|march[ée] paysan|bar a jus)\b",
        r"\b(?:cocin\w*|comida\w*|gastronom\w*|aliment\w*|ingredien\w*|cuisine|pains?|biscuit\w*|kitchen|bieres?|fruits?|cafe\w*|vins?|pizz\w*|productos?|boulanger\w*|ouvr\w*|restaur\w*|patiss\w*|terrasse|local\w*|glac\w*|gelat\w*|taglier\w*|barista\w*|bauern\w*|brau\w*|bier\w*|geb[ae]ck\w*|rezepte?|vino|vinhos?|pop.up|malt\w*|fabric\w*)\b",
    ),
    "Public arts performance or venue": (
        r"\b(?:galerie.d.art|galeria de arte|kunstgalerie|exposition photo|fotoausstellung|exposicion fotografica|musical de|komodien\w*|piece de theatre|obra de teatro|sommarteater|theaterfestival|spectacle de danse|tanzfestival|circo teatro|festival de teatro|festival de musique|festival de cine|festival cinematografico|concert solidaire|chorale|konzertreise)\b",
        r"\b(?:salle|scenes?|concert\w*|audienc\w*|theatre|theater\w*|dancer?\w*|danse\w*|spectacl\w*|passion|festival\w*|galer\w*|verniss\w*|photograph\w*|fotograf\w*|foto\w*|artis\w*|kunst\w*|escen\w*|teat\w*|op[ée]ra|show\w*|expos\w*|presentac\w*|presenter|perform\w*)\b",
    ),
    "Specific printed nonfiction or artwork": (
        r"\b(?:livre de recettes|livro de receitas|libro de recetas|kochbuch|libro de fotografias|livre de photographies|fotobuch|fotolibro|photobook|biograf\w+ de|biographie de|recueil de poemes|antologia poetica|gedichtband|libro ilustrado infantil|histoires pour enfants|bilderbuch fur kinder|lesebuch|livre pour enfants)\b",
        r"\b(?:livre\w*|livro\w*|libro\w*|poe[mt]\w*|koch\w*|buch\w*|gedicht\w*|kind\w*|ninos|enfant\w*|rece\w*|foto\w*|phot\w*|edi[ct]\w*|illustr\w*|ilustr\w*|impression|impres\w*|verlag\w*|exempl\w*|ecrit\w*|culinar\w*|culinair\w*|th[èe]me\w*|pages?)\b",
    ),
    "Physical apparel or accessory": (
        r"\b(?:zapatos|calzado|sandalias|primer bolso|sac a main|lingerie|ropa deportiva|chaussures|collection de vetements|camisetas|maroquinerie|ledertasch\w*|handgefertigte uhr|damenschuhe|handtaschen|ein taschenmesser|sneakers hechos en|reloj de pulsera)\b",
        r"\b(?:ropa|prenda\w*|vest\w*|tela|tissu\w*|fabric\w*|disen\w*|piel|cuir|maroquin\w*|disen\w*|model\w*|perso\w*|calidad|etiquet\w*|colec\w*|leder\w*|stoff\w*|baumwoll\w*|moda|mode\w*|design\w*|textil\w*|atelier|confect\w*|taller|tall[ae]\w*|talla|calzado|chaussur\w*|chauss\w*|handwerk\w*|herstell\w*|nachhalt\w*)\b",
    ),
}
def fold(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(c))
target_block = re.compile(r"\b(?:tabletop|rpg|rpgs|jdr|jeu\w*|juego\w*|game\w*|spieler?|rollenspiel|hexcrawl|hex\w*|donjon\w*|mazmorra\w*|dungeon\w*|mapa?\w*|figurine\w*|strategie|strategie\w*|escenario\w*|aventur\w*|aventure\w*|fantas\w*|fairy|solorpg|jogo\w*|tabuleiro|collectibles?)\b")
relaunch_block = re.compile(r"\b(?:relance|relanz\w*|relaunch\w*|r[eé]edici\w*|zweiter versuch|deuxieme tentative|nuevo intento|second attempt)\b")
patterns = [(kind,re.compile(title),re.compile(description)) for kind,(title,description) in project_types.items()]
count=Counter()
source = gzip.open(sys.argv[1],"rt") if sys.argv[1].endswith(".gz") else open(sys.argv[1])
with source:
    for line in source:
        r = json.loads(line)
        title, pitch = (fold(r[k]) for k in ("title", "pitch"))
        if target_block.search(title+" "+pitch) or relaunch_block.search(title+" "+pitch):
            continue
        hits=[(kind,a.group(),b.group()) for kind, t, p in patterns if (a:=t.search(title)) and (b:=p.search(pitch))]
        if len(hits)!=1:
            continue
        kind, form, match=hits[0]
        print(json.dumps({**r,"rule":kind,"form_in_title":form,"confirmation_in_pitch":match},ensure_ascii=False))
        count[kind]+=1
print(json.dumps(count),file=sys.stderr)
