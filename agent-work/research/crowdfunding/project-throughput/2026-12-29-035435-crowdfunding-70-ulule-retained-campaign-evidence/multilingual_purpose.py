"""Specific author deliverables in non-French project and funding fields."""
import re

RULES = {
    "feature_or_short_film": (
        r"pelicula (?:documental|de terror|de ficcion)|cortometraj\w*|largometraj\w*|pelicula (?:sobre|que cuenta)|kortfilm|horrorfilm|speelfilm|documentairefilm|cortometraggio|film documentario|film horror|lungometraggio|feature film|short documentary|documentary about",
        r"rodaje|montaje de la pelicula|postproduccion|alquiler de camara|actores del corto|camaras?|huur camera|locatiehuur|opnamedagen|montagekosten|filmlocatie|affitto attrezzatura|riprese|postproduzione|location per il film|comparse|shooting|post.production|location fees|filming",
    ),
    "fixed_book": (
        r"libro [a-z]+ de fotografia|(?:novela|libro) (?:grafica|historica|infantil|ilustrad\w+|autoedit\w+|de recetas)|historias de .{4,70} en (?:libro|papel)|fotoboek|prentenboek|kinderboek|verhalenbundel|stripboek|fotogra[fv]\w+ boek|libro (?:illustrato|di poesie|fotografico|per bambini|di ricette)|fumetti a colori|graphic novel|cookbook|children.s book|photo book",
        r"impresion|imprent\w*|encuadernac\w*|costo de edicion|printen|drukkerij|drukkosten|nieuw[e]? oplag[e]?|stampa|tipografia|stampare|stamp[ao] d[ei]l libro|binding|printing|print run",
    ),
    "audio_production": (
        r"(?:album|ep|cd|disco) (?:debut|de debut|de musica|de rock|de metal|de canciones|in studio|di brani|in vinile|musicale)|nuevo (?:disco|album)|nuovo (?:disco|album)|eerste (?:cd|album|single)|nieuw album|nueva grabacion|record (?:our|my) album|premier single",
        r"grabaci[oó]n|edicion d[ei]l disco|estudio de grabacion|masterizaci[oó]n|mezcla|mezclar las pistas|opnames in de studio|studio opname|mix kosten|persing van vinyl|registrazion\w*|arrangiament\w*|masterizzazione|affitto dello studio|stampa cd|mixing|studio rental|pressing the vinyl",
    ),
    "physical_music_event": (
        r"festival (?:di musica|de musica|musical|de cinema|de cine)|concierto (?:de|benefico)|spettacolo teatrale|voorstelling van (?:de dans|het theater)|musical (?:performance|theatre)|music festival|concert series|historisch theater|danstheatervoorstelling",
        r"alquiler del local|alquiler de los equipos|entradas|honorarios de los musicos|lavori di produzione|affitto del teatro|contrattual\w* gli artisti|palcoscenico|huur van de (?:zaal|locatie)|kaartjes|sound equipment|booking artists|rent the theatre|performer fees|travel for the musicians",
    ),
    "community_venue": (
        r"restaurant(?:e)?|salon de belleza|caf[eé]teria|panaderia|neveria|bakkerij|buurthuis|buurtwinkel|ouderencentrum|gemeenschapscentrum|horecazaak|kapsalon|ristorante| cucina sociale|spazio (?:culturale|espositivo)|panetteria|pubblic\w* biblioteca|community venue|retail shop|specialty coffee shop",
        r"equipamiento de cocina|reformas del local|alquiler del local|gastos de obra|mobiliario|verbouwing|verbouwen|laminaat|vloer|meubilair|huisvesting|huurkosten|ristrutturazione|rifacimento|impianto elettrico|arredo del locale|refurbish|fixtures and fittings|restaurant equipment|coffee equipment",
    ),
    "health_or_charity": (
        r"hospital|orfanato|campana medica|fundacion benefica|soccorso per|comunita di accoglienza|raccolta dagli alunni|opvanghuis|opvangcentrum|voedselbank|hondenasiel|veterinary care|children.s hospital|food bank",
        r"medicamentos|vacunas|comprar alimentos|ayuda escolar|suministros medicos|acquisto di medicinali|trasporto del cibo|cibo per|kindermaaltijden|aankoop medicijnen|dierenarts|verzorging van de honden|food parcels|buying medical equipment|medicines|buying meals",
    ),
    "clothing_or_consumer_product": (
        r"coleccion de ropa|marca de ropa|camisetas de algodon|coleccion de zapatos|marca de zapatillas|collezione di abbigliamento|linea di vestiti|scarpe artigianali|collezione di borse|lijn van kleding|duurzame kleding|duurzame handtassen|handgemaakte tassen|clothing collection|line of apparel",
        r"produccion de ropa|comprar las telas|fabricacion de las prendas|suministros de tejidos|confezione di|materie prime|acquisto dei tessuti|comprare tessuti|naaien|aankoop stoffen|kledingproductie|naaiatelier|garment manufacturing|sewing supplies|first production run|cost of fabric",
    ),
    "real_travel_or_education": (
        r"estudiantes de .{4,30} universidad|viaje (?:solidario|de estudios|escolar)|expedicion (?:cienti[fí]ca|alpinista)|campeonato nacional de|viaggio (?:solidale|scolastico|studio)|campionat[io] di|stage in het buitenland|schoolreis naar|vrijwilligersreis|humanitarian journey|volunteer trip|internship abroad",
        r"billetes? de avion|viajes y alojamiento|comprar material escolar|matricula|biglietti aerei|viaggio e alloggio|tasse scolastiche|vliegtickets|reiskosten|overnachting|schoolgeld|studiegeld|flight tickets|travel costs|tuition fees",
    ),
}
RULES={label:(re.compile(r"\b(?:"+title+r")\b"),re.compile(r"\b(?:"+cost+r")\b"))
       for label,(title,cost) in RULES.items()}

def evidence(about,funding,norm):
    story=[norm(p) for p in about[:22]]
    expenses=[norm(p) for p in funding[:22]]
    found=[]
    for label,(format_pattern,cost) in RULES.items():
        first=next(((i,m.group()) for i,text in enumerate(story) if (m:=format_pattern.search(text))),None)
        second=next(((i,m.group()) for i,text in enumerate(expenses) if (m:=cost.search(text))),None)
        if first and second:
            found.append(("localized_creator_" + label,first,second))
    return found
