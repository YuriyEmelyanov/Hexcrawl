"""Exact creator offer witnesses in languages beyond French."""
from financed_objects import word
from stated_purpose_scope import ROLE_RISK, EXTRAS

RULES = {
    "translated_or_original_printed_books": (
        r"libros? (?:de fotografia|ilustrados?|fisicos?|impresos?|de poesia)|"
        r"novelas? (?:historica|de ficcion|fantastica|grafica)|"
        r"libri fotografici|edizione cartacea|romanzo(?: storico| fantasy| grafico)?|"
        r"libro illustrato|gedrukte boeken|geillustreerd boek|prentenboek|kartonierte ausgabe|"
        r"illustrated (?:novel|poetry book|childrens book)",
        r"ejemplar(?:es)?|envio|firmad[oa]|impresion|impresos?|tapa dura|edicion fisica|"
        r"copia (?:cartacea|del libro|della rivista)|prima edizione|tipografia|stampa del libro|"
        r"copie firmate|libri fotografici|copertina|drukken|gedrukt|oplage|boek plus|ein exemplar|"
        r"(?:book|novel).{0,20}(?:paperback|hardcover)|signed copy"),
    "physical_consumer_good": (
        r"camiseta[s]? (?:ecologica|reciclada)|ropa (?:sostenible|ecologica)|una t-shirt (?:che sia|rigenerata|"
        r"in cotone)|tessuto[s]? riciclat[oia]|duurzame kleding|duurzame tas|herbruikbare tas|"
        r"handgemachte seife|taschen aus|schuhe aus|wiederverwendbare tasche|"
        r"reciclar.{0,30}tecidos|reusable (?:bags?|bottles?|food containers?)",
        r"fabricacion|algodon|camiseta[s]?|bolsa |envio|"
        r"tessuto|cotone|tracciabilita|made in italy|spedizione|produzione|"
        r"tas|katoen|verzending|recycling|versand|baumwolle|shirt|stoffen|"
        r"recycl\w*|fabric|cotton|leather|stitching|shipping"),
    "music_album_and_media_release": (
        r"primo album|nuovo album|nuovo disco|registrare un disco|segundo album|nuevo disco|"
        r"nuestro primer disco|nuestro primer album|grabacion de un album|vinyl album|"
        r"music album|neues album|neue platte|musikproduktion|een nieuwe cd|ons eerste album",
        r"cd fisico|disco firmado|vinilo|mezcla|canciones|stampa (?:cd|del disco)|"
        r"studio di registrazione|copia fisica|anche in vinile|herausgabe|vinylauflage|"
        r"aufnahmen|lp en vinilo|cd op|concert|album|digital only|album download"),
    "sport_travel_or_live_match_costs": (
        r"europei di (?:touch|calcio|rugby)|campionato europeo|"
        r"viaje (?:deportivo|a los campeonatos)|campeonato nacional de|"
        r"voetbaltoernooi|internationaal toernooi|sportwettkampf",
        r"trasporto|trasferta|allenatori|atleti|albergo|biglietti|"
        r"gastos de viaje|entrenam\w*|hotel|deportiv\w*|"
        r"inscripcion|reis\w*|sportuitrusting|ticketpreis"),
    "film_production_expenses": (
        r"cortometraje|largometraje|rodar un documental|cortometraggio|"
        r"lungometraggio|produzione di un film|kortfilm|onze documentaire|unser dokumentarfilm",
        r"rodaje|montaje|guion|reparto|festival de cine|grabacion|trailer|"
        r"riprese|sceneggiatura|regia|montaggio|eintrittskarte|filmstart|drehkosten|"
        r"ondertiteling|filmmateriaal"),
    "foreign_language_community_infrastructure": (
        r"la construccion de (?:una escuela|un pozo|un refugio)|"
        r"costruire (?:una scuola|un pozzo|un orto)|"
        r"ristrutturazione della (?:scuola|struttura|sede)|"
        r"verbouwing van (?:de school|het cafe|de boerderij)|"
        r"bouw van (?:het atelier|de schuur|een moestuin)|"
        r"renovierung (?:der schule|des community centers)",
        r"bambini|scuola|trasporto|materiali|muratori|lav[oó]ri|"
        r"materiales|la obra|costo|escuela|ayudar a|"
        r"materialen|scholen|gereedschap|bouw|baumaterial|dach|geb[aä]ude"),
}
RULES = {label:(word(subject),word(corroborates)) for label,(subject,corroborates) in RULES.items()}
OTHER = word(r"juego[s]? de (?:rol|mesa|cartas)|gioc[oh]i? (?:di ruolo|da tavolo|di carte)|"
             r"bordspellen|brettspiel|rollenspel|kartenspiel|hexmap|jeu[x]? de societe|board game")
DIRECT = word(r"voor onze|raccogliere|finanzi\w*|edizione|stampa|verkopen|nous souhaitons|campagne|"
              r"acquisto|voor het|ons doel|impresion|destinara|"
              r"proyecto|el objetivo|producci[oó]n|finanzierung|unterstutz\w*|"
              r"notre projet|for our (?:project|campaign)|funding")

def detect_international(loc, body):
    full = " ".join(body)
    if ROLE_RISK.search(full) or EXTRAS.search(full) or OTHER.search(full):
        return None
    hits = []
    for label, (subject, witness) in RULES.items():
        firsts = [i for i,t in enumerate(body) if subject.search(t) and
                  (loc[i][0] in {"title","subtitle","description_funding"} or
                   loc[i][0]=="description" and (loc[i][2] <= 4 or DIRECT.search(t)))]
        seconds = [i for i,t in enumerate(body) if witness.search(t) and loc[i][0] != "title"]
        for first in firsts:
            second = next((i for i in seconds if i != first and body[i] != body[first]), None)
            if second is not None:
                hits.append((label, first, second))
                break
    return hits[0] if len(hits) == 1 else None
