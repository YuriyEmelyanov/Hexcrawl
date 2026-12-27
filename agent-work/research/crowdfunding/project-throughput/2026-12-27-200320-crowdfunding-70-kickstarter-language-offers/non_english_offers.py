"""Conservative explicit launch-offer phrases for five languages in Kickstarter creator text."""
import re
from collections import defaultdict

from specified_deliverables import classify as classify_template
import specified_deliverables as template
from declared_offers import rx

# The declaration of what ships and the separate fabrication or use evidence both
# come directly from the creator pitch or title across all platform categories.
LANGUAGE_FORMS = {
    "french_collectible_or_print": (
        r"affiches? (?:imprim[eé]es?|s[eé]rigraphi[eé]es?|d.art)|"
        r"recueils? (?:de contes|de po[eé]sie|de po[eè]mes)|"
        r"livres? (?:de recettes|de cuisine|de photographies?|jeunesse)|"
        r"albums? de bande[s]? dessin[eé]e[s]?",
        r"impression|papier|encre|tirage|exemplaires?|[eé]dition|"
        r"imprim\w*|lect\w*|photograph\w*|illustr\w*|broch[eé]s?|reli\w*"
    ),
    "french_applied_product": (
        r"sacs? (?:[àa] dos|en cuir)|maillots? (?:de bain|de cyclisme)|"
        r"chargeurs? (?:sans fil|solaires?)|batteries? externes?|"
        r"cafet[iì]ères?|bijoux en argent|boucles? d.oreilles?|"
        r"chapeaux artisanaux|jeans? (?:pour femmes|pour hommes)|"
        r"mon[s]? savon[s]? solides?|savons? (?:bio|artisanal(?:aux|e?s)?)",
        r"fabriqu\w*|tissu|couture|cuir|format|coton|"
        r"g[aâ]chette|durabl\w*|recharg\w*|solaire|"
        r"argent|fait main|artisanal\w*|peau|ingr[eé]dients?|"
        r"cousu\w*|tiss[eé]|atelier|soin[s]?"
    ),
    "spanish_applied_product": (
        r"bolsos? (?:de cuero|de mano)|mochilas? (?:de viaje|impermeables?)|"
        r"tazas? (?:de cer[aá]mica|hechas a mano)|"
        r"trajes? de ba[ñn]o|camisetas? (?:de algod[oó]n|estampadas?)|"
        r"billeteras? de cuero|relojes? (?:de pulsera|mec[aá]nicos?)|"
        r"jabones? (?:artesanales?|naturales?)|cargadores? solares?",
        r"fabric\w*|hech\w*|cuero|algod[oó]n|mano|tejido[s]?|"
        r"pulgadas|recarg\w*|mu[ñn]eca|acabado[s]?|artesan\w*|"
        r"piel|port[aá]ti\w*|inciens\w*|acero|solar"
    ),
    "spanish_named_work": (
        r"libros? (?:de (?:fotograf[ií]a|recetas|poes[ií]a|poemas|cocina)|"
        r"infantiles?|ilustrados?)|novelas? (?:gr[aá]ficas?|polic[ií]aca[s]?|hist[oó]rica[s]?)|"
        r"[aá]lbum de (?:m[uú]sica|canciones)|pel[ií]cula (?:documental|de animaci[oó]n)|"
        r"corto[s]? documental(?:es)?|cortometraje[s]?",
        r"imprim\w*|ilustr\w*|impresi[oó]n|p[aá]ginas?|publica\w*|"
        r"escena[s]?|fotograf\w*|m[uú]sica|escuch\w*|"
        r"recetas?|edici[oó]n|grab\w*|film\w*|"
        r"cine|m[uú]sic\w*|canci[oó]n|rodaje|montaj\w*|"
        r"present\w*|tapa dura|encuadern\w*"
    ),
    "german_applied_product": (
        r"rucks[aä]ck\w*|reisetaschen?|ledergeldb[öo]rsen?|"
        r"uhrenarmb[aä]nd\w*|quarzuhren?|automatikuhren?|armbanduhren?|"
        r"ladekabel|solarladeger[aä]te?|handyladeger[aä]te?|"
        r"fahrradlichter?|fahrradhelme?|schutzbleche?|briefk[aä]sten?|"
        r"kaffeem[üu]hlen?|kaffeemaschinen?|bienenwachsfolien?",
        r"leder|handgefertigt|rei[ßs]verschluss|baumwolle|praktisch|"
        r"strom|usb|solar|tragbar|aufla\w*|lad\w*|licht|nutzen|"
        r"entwickel\w*|gemach\w*|edelstahl|hergestell\w*|"
        r"uhrwerk|wasserfest|gewicht|nachhalt\w*"
    ),
    "german_named_work": (
        r"kinderbuch|bilderbuch|gedichtband|kochbuch|"
        r"fotobuch|dokumentarfilm|kurzfilm|zeichentrickfilm|musikalbum",
        r"druck\w*|seiten|fotograf\w*|aufnahm\w*|filmteam|dreh\w*|"
        r"heraus\w*|illustrier\w*|erz[aä]hl\w*|ver[öo]ffentlich\w*|"
        r"rezepte?|ausgab\w*|druck|papier|"
        r"einband|autor\w*|musiker\w*|studio"
    ),
    "italian_or_portuguese_named_work": (
        r"libro (?:per bambini|di (?:cucina|poesie|ricette|fotografia)|illustrato)|"
        r"raccolta di poesie|cortometraggio|album musicale|"
        r"livro (?:infantil|de (?:receitas|poesia|fotografia)|ilustrado)|"
        r"longa.metragem|curta.metragem|filme document[aá]rio",
        r"ilustr\w*|illustr\w*|p[aá]gin\w*|stampa|impress\w*|"
        r"pagin\w*|cucin\w*|autor\w*|edi[çc]\w*|"
        r"regia|produ[çcz]\w*|riprese|leitor\w*|grava[çc]\w*|"
        r"lan[çc]ament\w*|receitas?|fotograf\w*"
    ),
}
template.RULES={k:tuple(map(rx,value)) for k,value in LANGUAGE_FORMS.items()}
template.DIRECT=rx(
    r"notre|mon|nos|mes|premier|nouveau|je veux|pour (?:financer|publier)|"
    r"nuestra|nuestro|mi|quiero|primer\w*|proyecto|"
    r"mein\w*|unser\w*|ich|wir|erst\w*|neu\w*|"
    r"nostr\w*|mi[oa]|vorrei|prim\w*|"
    r"noss\w*|meu|minha|quero|projet\w*|produ\w*|"
    r"desarroll\w*|public\w*|mont\w*|edit\w*"
)
existing=template.EXTRA_RISK.pattern
template.EXTRA_RISK=re.compile(
    existing[:-3] + r"|jeu de cartes|jeu d.aventure|jeux vid[eé]o|"
    r"mapa[s]?|cartograf\w*|casillas?|grille[s]?|tesse[lr]\w*|"
    r"juego[s]? de cartas|rol de mesa|jogos?|jog[aá]vel|tabuleiro[s]?|"
    r"livro.jogo[s]?|gioco|giochi|g[eé]n[eé]rateur|"
    r"kartenspiel\w*|rollenspiele?|abenteuerspiel\w*|kampagn\w*|"
    r"r[eé][eé]dition|reedici[oó]n|neuauflage|reimpress\w*)\b",re.I
)
if __name__=="__main__":
    template.main()
