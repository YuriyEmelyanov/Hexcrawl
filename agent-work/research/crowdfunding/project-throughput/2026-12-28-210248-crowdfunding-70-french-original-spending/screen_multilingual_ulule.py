"""Reconcile multilingual Ulule creator notices through exact production and cost witnesses."""
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import re
import sys

from reconcile import record_identity, route
from ulule_production import RISK, RED_FLAGS, clean, word

# Independent witnesses for the named production and its actual planned expenditure.
# French material is covered by the separate, earlier original-budget stages.
FORMATS = {
    "en": {
        "film": (r"short film|feature film|documentary film|film documentary|documentary project|documentary about",
                 r"filming|shooting|camera equipment|post.production|cinematograph\w*|film editing|film crew|sound recording"),
        "recorded_album": (r"debut album|first album|new album|second album|first ep|debut ep|music album",
                     r"studio (?:recording|time)|recording studio|mixing and mastering|mastering|vinyl pressing|cd duplication|recording costs"),
        "print_work": (r"poetry collection|photography book|photo book|cookbook|comic book|graphic novel|illustrated book|picture book|children.s book",
                       r"printing costs|print run|printing|binding|isbn|shipping the books|copies of the book"),
        "local_venue": (r"new restaurant|community cafe|open a cafe|open our cafe|new bakery|food truck|school classroom|school library|community garden",
                        r"renovation|install|wood.fired oven|kitchen equipment|tables and chairs|classroom supplies|school supplies|plumbing"),
        "sport": (r"world championships|running marathon|cycling race|national championships",
                  r"travel costs|training equipment|entry fee|entry fees|flights and accommodation"),
    },
    "es": {
        "film": (r"cortometraje|largometraje|pelicula documental|proyecto documental|documental (?:sobre|que narra)",
                 r"rodaje|montaje de la pelicula|post.produccion|equipo de filmacion|equipo tecnico|alquiler de camara|dise[nñ]o sonoro"),
        "recorded_album": (r"primer disco|nuevo disco|segundo disco|primer album|nuevo album|primer ep|nuestro album|nuevo cd|grabar un disco",
                     r"estudio de grabacion|grabacion|mezcla|masterizacion|fabricacion de (?:los )?cd|prensado"),
        "print_work": (r"libro infantil|libro ilustrado|libro de poesia|libro de fotografias|novela grafica|nuestro comic|un comic|libro de recetas|revista cultural|publicar (?:mi|nuestra|la) novela",
                       r"impresion|tirada|imprenta|encuadernacion|isbn|distribucion del libro|envio de ejemplares"),
        "venue": (r"huerto comunitario|un restaurante|una cafeteria|panaderia artesanal|biblioteca escolar|un pozo de agua|sala de ensayo",
                  r"equipamiento de cocina|herramientas|materiales de construccion|semillas|equipos de riego|construccion|adecuacion del local"),
        "live_event": (r"festival de (?:cine|musica|danza|teatro)|concierto (?:de|en)|obra de teatro",
                       r"alquiler del local|alquiler de la sala|alquiler de equipo|sonorizacion|desplazamientos|honorarios|carteleria|ensayos"),
    },
    "it": {
        "film": (r"cortometraggio|lungometraggio|film documentario|documentario (?:sulla|sul|che racconta)|nostro film|primo film",
                 r"riprese|post.produzione|montaggio|attrezzatur\w* video|noleggio (?:delle )?telecamere|noleggio attrezzatur\w*|spese di produzione"),
        "recorded_album": (r"primo disco|nuovo disco|secondo disco|primo album|nuovo album|nostro album|primo ep|produzione di un disco",
                     r"registrazione|studio di registrazione|missaggio|mastering|stampa dei cd|stampa del cd|stampa del vinile|produzione del cd"),
        "print_work": (r"libro illustrato|libro per bambini|libro fotografico|libro di poesie|libro di cucina|pubblicare il libro|pubblicare (?:il mio|il nostro) romanzo|rivista culturale|romanzo grafico",
                       r"stampa del libro|tipografia|impaginazione|rilegatura|codice isbn|tiratura|spese di spedizione"),
        "venue": (r"orto (?:sociale|comunitario)|una biblioteca|una scuola|un ristorante|una panetteria|un laboratorio artigianale",
                  r"ristrutturazione|acquisto di attrezzatur\w*|materiali di costruzione|impianto elettrico|impianto idraulico|arredamento"),
        "live_event": (r"festival (?:di musica|teatrale|cinematografico)|spettacolo teatrale|concerto (?:dal vivo|di)|mostra fotografica",
                       r"biglietti|noleggio|costumi|allestimento|spese di viaggio|prevendita|trasporti|stampa|affitto"),
    },
    "nl": {
        "film": (r"korte film|afstudeerfilm|speelfilm|documentaire (?:over|waarin)|onze documentaire|een documentaire",
                 r"camer\w*|film\w*opnames|opnames|montage|filmapparatuur|filmlocatie|postproductie|geluidsapparatuur"),
        "recorded_album": (r"debuutalbum|debuut.alb\w*|eerste album|nieuwe album|nieuwe cd|eerste cd|onze cd|ons eerste album|nieuwe plaat",
                     r"studio.opnames|opnamestudio|studiotijd|opnamekosten|mixage|mastering|cd.persing|cd.s laten drukken|studiohuur|masteren"),
        "print_work": (r"prentenboek|kinderboek|fotoboek|kookboek|stripboek|gedichtenbundel|boeken uitgeven|eigen boek uitgeven",
                       r"drukkosten|drukkerij|oplage|vormgeving|boek drukken|isbn|verzendkosten|illustraties|laten drukken"),
        "venue": (r"buurthuis|buurttuin|schoolbibliotheek|buurtmoestuin|nieuw restaurant|mobiele koffiebar",
                  r"bouwmaterialen|renovatie|verbouwing|keukenapparatuur|apparatuur|tuingereedschap|aankoop van materialen|bouwkosten"),
        "live_event": (r"theatervoorstelling|muziekfestival|filmfestival|dansvoorstelling|fototentoonstelling",
                       r"zaalhuur|decorbouw|techniekkosten|promotiemateriaal|vloerhuur|locatiehuur|drukwerk|huur van|kostuums|voorstellingen mogelijk maken"),
        "sport": (r"wereldkampioenschap|nederlands kampioenschap|olympische spelen|wielerwedstrijd",
                  r"reiskosten|verblijfskosten|reizen|inschrijfgeld|sportmateriaal|training"),
    },
    "de": {
        "film": (r"kurzfilm|spielfilm|dokumentarfilm",r"dreharbeiten|filmausrustung|postproduktion|schnitt|kameramiete"),
        "print_work": (r"bilderbuch|kinderbuch|fotobuch|gedichtband",r"druckkosten|druckerei|druck des buches|auflage|isbn"),
        "venue": (r"orchideenlabor|gemeinschaftsgarten|schulbibliothek",r"bewasserung|baumaterial|beleuchtung|technik"),
    },
    "ca": {
        "film": (r"curtmetratge|llargmetratge|pel.licula documental",r"rodatge|equip de rodatge|postproduccio"),
        "print_work": (r"llibre infantil|llibre il.lustrat|llibre de poesia",r"impremta|impressio|tiratge"),
    },
    "pt": {
        "film": (r"curta.metragem|longa.metragem|filme documentario",r"filmagem|pos.producao|aluguer de equipamento"),
        "print_work": (r"livro infantil|livro ilustrado|livro de poesia",r"impressao|tiragem|isbn"),
    },
}
COST = {
    "en": r"costs?|funds?|fees?|payment|pay for|expenses?|rent|rental|cover|financ\w*|purchas\w*|buy|budget|hire",
    "es": r"costes?|costos?|gastos?|alquiler|comprar|compra|adquisicion|pagar|pagos?|cubrir|financ\w*|presupuesto|contratar|destin\w*",
    "it": r"cost\w*|spes\w*|affitto|noleggio|acquist\w*|comprare|coprire|pagare|finanzi\w*|budget|servir\w*|fondi",
    "nl": r"kost\w*|huur|huren|kopen|aankoop|dekken|financier\w*|begrot\w*|betal\w*|betalen|vergoed\w*|geld|euro",
    "de": r"kost\w*|miete|kaufen|anschaff\w*|bezahlen|finanzier\w*|budget|kostenpunkt",
    "ca": r"cost\w*|despes\w*|lloguer|pressupost|financ\w*|pagar|destin\w*",
    "pt": r"cust\w*|despesas?|aluguer|financi\w*|pagar|orcamento|compr\w*",
}
RULES = {lang: [(name, word(shape), word(cost)) for name, (shape, cost) in groups.items()]
         for lang, groups in FORMATS.items()}
COSTS = {lang: word(words) for lang, words in COST.items()}
AMOUNT = re.compile(r"\d[\d. ,]*\s*(?:€|eur\b|euros?\b)|€\s*\d")
EXTRA_RISK = word(r"role.play\w*|table.top|roleplaying game|board ?games?|game (?:terrain|design|rules)|playing cards|"
                 r"miniature games?|dungeons? and dragons|juegos? de (?:rol|mesa|cartas)|rol en vivo|mapa hexagonal|"
                 r"gioc\w* (?:di ruolo|da tavolo|di carte)|esplorazione su esagoni|"
                 r"bordspell?\w*|bordgames?|tafelrollenspel|kaartspellen?|rollenspiel\w*|brettspiel\w*|"
                 r"jogos? de tabuleiro|jogos? de interpretacao|jocs? de (?:rol|taula)|"
                 r"second campaign|relaunched|vuelve a lanzar|seconda campagna|nieuwe campagne voor hetzelfde|zweite kampagne")

def evidence(row):
    title, pitch = (clean(row.get(field)) for field in ("title", "pitch"))
    story = clean(row.get("campaign_description") or row.get("project_description"))
    uses = clean(row.get("campaign_uses") or row.get("project_uses"))
    reward = " ".join(clean(x.get("description")) for x in row.get("public_reward_descriptions") or [])
    all_text = " ".join((title, pitch, story, uses, reward))
    if any(flag.search(all_text) for flag in (EXTRA_RISK, RISK, RED_FLAGS)):
        return "hold", []
    lang = row.get("language")
    if len(story) < 140 or len(uses) < 30 or lang not in RULES:
        return "thin", []
    matches = []
    description = " ".join((title,pitch,story[:1200]))
    for name, work, specific_cost in RULES[lang]:
        offer = work.search(description)
        if not offer:
            continue
        for match in specific_cost.finditer(uses):
            vicinity = uses[max(0,match.start()-78):match.end()+78]
            if ((COSTS[lang].search(vicinity) or AMOUNT.search(vicinity)) and
                    offer.group() != match.group()):
                matches.append((name,offer.group(),match.group(),vicinity))
                break
    return "usable", matches

def manual_verdict(row, case):
    story = clean(row.get("campaign_description") or row.get("project_description"))
    uses = clean(row.get("campaign_uses") or row.get("project_uses"))
    title = clean(row.get("title"))
    pitch = clean(row.get("pitch"))
    if (clean(case["scope_cue"]) in " ".join((title,pitch,story)) and
            clean(case["expense_cue"]) in uses):
        return case


def run(root, sources, qa_path=None):
    config=json.loads((root/"stage-config.json").read_text())
    with gzip.open(root/"prior-replay-cache.json.gz","rt") as s:
        prior=json.load(s)
    assert (prior["base"],prior["previous"])==(config["base"],config["previous"])
    with gzip.open(root/"legacy-other-credited-native.json.gz","rt") as s:
        old=json.load(s)
    credited={int(k) for platform,k in prior["native_keys"] if platform=="Ulule"}
    credited.update(int(k) for k in old.get("Ulule",[]))
    seen=defaultdict(set)
    aliases=defaultdict(set)
    views=defaultdict(list)
    flagged=set()
    stats={}
    cases=json.loads((root/"ulule-judgments.json").read_text())
    manual_views=defaultdict(list)
    for path in sources:
        totals=Counter()
        with path.open("rb") as stream:
            sha=file_digest(stream,"sha256").hexdigest()
        for line_num,row in enumerate(map(json.loads,path.open()),1):
            if (row.get("status")!="retrieved" or not row.get("native_id") or not row.get("launch_utc")
                    or not (row.get("body_hash") or row.get("body_sha256"))
                    or not (row.get("archive") or row.get("previous_source"))):
                continue
            row["platform"]="Ulule"
            key,url=record_identity(row,path)
            if key[1] in credited:
                continue
            location=route(key,url)
            if not location[1]:
                continue
            seen[key].add((location,row["launch_utc"][:10]))
            aliases[location].add(key)
            state,matches=evidence(row)
            if state=="hold":
                flagged.add(key)
            if row.get("language") not in RULES:
                continue
            totals[state]+=1
            if len(clean(row.get("campaign_description") or row.get("project_description"))) < 140:
                continue
            fields=("platform","native_id","title","pitch","language","launch_utc","canonical_url","source_url",
                    "archive","offset","body_hash","body_sha256","previous_source")
            locator={k:row.get(k) for k in fields}|{
                "original_file":str(path),"original_file_sha256":sha,"original_row":line_num}
            views[key].append((locator,state,matches))
            if case:=cases.get(str(key[1])):
                # A capture without the author funding field supplies identity only.
                # All captures with a substantive funding field must support a manual exclusion.
                use_field=clean(row.get("campaign_uses") or row.get("project_uses"))
                if len(use_field)>=30:
                    manual_views[key].append((locator,manual_verdict(row,case)))
        stats[str(path)]={"sha256":sha,"rows_by_state":dict(totals)}
    qa = json.loads(qa_path.read_text()) if qa_path else {}
    output,holds,candidates=[],[],[]
    reasons=Counter()
    for key, items in views.items():
        first=items[0][0]
        if len(seen[key]) != 1 or len(aliases[next(iter(seen[key]))[0]]) != 1:
            reason="unresolved_native_source_identity"
        elif key in manual_views and all(case is not None for _,case in manual_views[key]):
            first,case=manual_views[key][0]
            if qa_path:
                output.append({**first,"rule":"ulule_multilingual_original_mapped_deliverable",
                               "verdict":"excluded","scope_evidence":case["finding"],
                               "locators":[case["scope_cue"],case["expense_cue"]],
                               "corroborating_source":case.get("public_reference")})
                continue
            reason="manual_input_check_pending"
        elif key in manual_views:
            reason="manual_witness_missing_from_one_or_more_originals"
        elif key in flagged:
            reason="possible_game_scope_or_relaunch"
        elif {m[0] for _,_,matches in items for m in matches}:
            classes={m[0] for _,_,matches in items for m in matches}
            if len(classes)>1:
                reason="multiple_original_outputs_require_check"
            else:
                first,state,matches=next((proof,status,hits) for proof,status,hits in items if hits)
                group,offer,cost,excerpt=matches[0]
                candidate={**first,"rule":"ulule_multilingual_original_"+group,"explicit_offer":offer,"dedicated_expense":cost,"budget_excerpt":excerpt,"verdict":"excluded"}
                candidates.append(candidate)
                reason=qa.get(str(key[1]),"awaiting_quality_check")
                if qa_path and str(key[1]) not in qa:
                    output.append(candidate)
                    continue
        else:
            reason="no_verified_single_deliverable_and_cost"
        reasons[reason]+=1
        holds.append({**first,"reason":reason})
    def data(rows):
        return "".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows)
    (root/"ulule-multilingual-candidates.ndjson").write_text(data(candidates))
    if qa_path:
        (root/"original-ulule-production-decisions.ndjson").write_text(data(output))
        (root/"ulule-multilingual-holds-00000.ndjson.gz").write_bytes(gzip.compress(data(holds).encode(),mtime=0))
    audit={"sources":stats,"languages":dict(Counter(items[0][0]["language"] for items in views.values())),
           "candidate_exact_launches":len(views),"machine_candidates":len(candidates),"manual_exact_witness_matches":sum(all(case is not None for _,case in copies) for copies in manual_views.values()),"quality_check":bool(qa_path),
           "accepted":dict(Counter(row["language"] for row in output)),"open_candidates":len(holds),"holds_reasons":dict(reasons)}
    (root/"original-ulule-production-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="sources"})

if __name__=="__main__":
    arguments=sys.argv[1:]
    qa_file=None
    if arguments[0]=="--qa":
        qa_file=Path(arguments[1])
        arguments=arguments[2:]
    root,*sources=map(Path,arguments)
    run(root,sources,qa_file)
