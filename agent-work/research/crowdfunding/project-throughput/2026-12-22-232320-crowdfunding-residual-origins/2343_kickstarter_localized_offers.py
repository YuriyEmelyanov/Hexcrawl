"""Find creator text with explicit funded works in Spanish, German, Italian and Japanese."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

here = Path(__file__).parent
base = import_module("2257_kickstarter_specific_pitch")
specifications = [
 ("es_pelicula",
  r"\b(?:cortometraje|largometraje|película documental|serie documental|cine documental|webserie)\b",
  r"\b(?:rodaje|equipo técnico|estreno|guion|dirección|audiovisual|cineastas?|"
  r"guionista|actores?|actrices?|fotografía|documental|grabación|filmación|historia de|pantalla|cine|"
  r"posproducción|postproducción|distribu\w*|filmada|filmado|dirigida|filmoteca|festivales|"
  r"\d+ minutos?|festival|producción audiovisual)\b"),
 ("es_album",
  r"\b(?:primer disco|primer [áa]lbum|nuevo [áa]lbum|nuevo disco|[áa]lbum musical|sello discogr[áa]fico|"
  r"financiar (?:mi|nuestro|el) [áa]lbum|grabar (?:mi|nuestro|el) [áa]lbum|"
  r"grabaci[oó]n (?:de (?:nuestro |mi )?|del )(?:disco|[áa]lbum)|videoclip musical)\b",
  r"\b(?:canci[oó]n|canciones|guitarra|disquera|estudio|vinilo|mezcla|musical|banda|"
  r"orquesta|compo[ns]\w*|rock|cantautor|cantante|m[uú]sica|gira|grab[aeo]\w*|concierto|discogr[áa]fic\w*)\b"),
 ("es_libro",
  r"\b(?:primera novela|nueva novela|novela hist[oó]rica|novela gr[áa]fica|c[oó]mic autobiogr[áa]fico|"
  r"libro fotogr[áa]fico|libro de fotograf[ií]as|libro de poemas|libro de cocina|libro de recetas|"
  r"colecci[oó]n de poemas|poemario)\b",
  r"\b(?:escrit\w*|editorial|edici[oó]n|imprenta|impresi[oó]n|papel|autobiogr[áa]fic\w*|public\w*|"
  r"dibuj\w*|testimonios?|fotograf[ií]a|literatura|poes[ií]a|a todo color|"
  r"encuadern\w*|p[aá]ginas|tirada|m[áa]s de \d+ recetas|comida|platos?|cocin\w*)\b"),
 ("de_film",
  r"\b(?:kurzfilm|dokumentarfilm|spielfilm|langfilm|kinofilm|tanzfilm|musikdokumentation|"
  r"kinodokumentation|musikvideo|theateraufführung)\b",
  r"\b(?:schauspiel\w*|dreharbeiten|regie|filmproduktion|drehbuch|kamera\w*|"
  r"filmfestival|produktion|dokumentation|premiere|filmteam|filmemacher|"
  r"erz[aä]hl\w*|aufzeichnen|aufführung|inszenierung|filmprojekt|vorführ\w*|"
  r"spielorte?|kino|\d+ minuten)\b"),
 ("de_musik",
  r"\b(?:debutalbum|debütalbum|unser neues album|mein erstes album|unser erstes album|"
  r"vinylpressung|studioalbum|musikproduktion|chorkonzert|sinfoniekonzert)\b",
  r"\b(?:aufnahm\w*|studio\w*|lieder|liedern|musiker\w*|"
  r"orchester|klavier|sänger\w*|gitarr\w*|konzert\w*|"
  r"schallplatte\w*|vinyl|pressung|plattenlabel|platten|komposition\w*|"
  r"veröffentlichung|chormusik|bühne|musikfestival)\b"),
 ("de_buch",
  r"\b(?:fotobuch|gedichtband|kochbuch|bilderbuch für kinder|kinderbilderbuch|"
  r"rezeptbuch|fotoreportage|autobiografischer roman|historischer roman)\b",
  r"\b(?:ausgabe|druck\w*|verlag\w*|publikation|erscheinen|"
  r"farb\w*|fotograf\w*|kochrezepte\w*|geschicht\w*|"
  r"bildband|erinnerung\w*|rezept\w*|illustr\w*|\d+ seiten|exemplar\w*)\b"),
 ("it_cinema_musica",
  r"\b(?:cortometraggio|lungometraggio|film documentario|primo documentario|videoclip musicale|"
  r"primo album|nuovo album|disco d.esordio)\b",
  r"\b(?:regia|sceneggiatura|regista|riprese|set cinematografico|proiezion\w*|produzione|"
  r"cinematograf\w*|distribu\w*|documentar\w*|casting|colonna sonora|fotografia|"
  r"concert\w*|canzon\w*|studios?|chitarra|vinile|registrazion\w*|"
  r"mixaggio|musicist\w*|orchestra|pianoforte|brani|\d+ minuti)\b"),
 ("ja_noninterative_work",
  r"(?:短編映画|長編映画|ドキュメンタリー映画|ミュージックビデオ|音楽アルバム|写真集|詩集|料理本)",
  r"(?:\d+分|脚本|映画祭|撮影|監督|出演|劇場|製作|上映|配信|録音|収録|音源|曲|出版|印刷|編集|レシピ|献立|作り方|収録曲|写真作品)")
]
specifications=[(name,re.compile(form,re.I),re.compile(detail,re.I)) for name,form,detail in specifications]
guard=re.compile(r"\b(?:jeu|game|games|spielen|spielbar|rollenspiel|spielbrett|spielkarten|spiel|"
 r"juego|juegos|jugadores|mapa|mapas|gioco|giochi|giocatori|cartes|r[eè]gles|dnd|rol|gdr)\b|"
 r"(?:ゲーム|卓上|ロールプレイ|ヘクス|地図|ゲームブック)",re.I)

def review(title,pitch):
    text=title+" "+pitch
    if not pitch or len(pitch)<28 or base.scope_guard.search(text) or guard.search(text):
        return None
    for name,purpose,detail in specifications:
        key=purpose.search(title)
        if key:
            hit=next((x for x in detail.finditer(pitch) if x.group().casefold() not in key.group().casefold()),None)
            if hit:
                return name,key.group(),hit.group()
        else:
            key=purpose.search(pitch)
            if not key:
                continue
            corroboration=next((x for x in detail.finditer(pitch) if (x.end()<=key.start() or x.start()>=key.end()) and x.group().casefold() not in key.group().casefold()),None)
            if corroboration:
                return name,key.group(),corroboration.group()
    return None

prior_keys=base.excluded_keys
def excluded_keys():
    known = prior_keys()
    for f in ("r4-specific-pitch-candidates.json","r5-kickstarter-purpose-candidates.json"):
        known.update(r["native_id"] for r in json.loads((here/f).read_text()))
    return known

class OutPath:
    def __init__(self,path):
        self.path=path
        self.parent=path.parent
    def __truediv__(self,path):
        if path=="r4-specific-pitch-candidates.json":
            return self.path/"r5-kickstarter-localized-candidates.json"
        return self.path/path

base.excluded_keys=excluded_keys
base.review=review
base.location=OutPath(here)
base.main()
