"""Credit closed, known Ulule campaigns only from the exact uncredited native queue."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit

def clean(value):
    decomposed=unicodedata.normalize('NFKD',str(value or '').casefold())
    return ' '.join(''.join(c for c in decomposed if not unicodedata.combining(c)).split())

def name(value):
    return ' '.join(re.findall(r'\w+',re.sub(r'\b(?:relaunch\w*|relance\w*|annul\w*|cancel\w*)\b',' ',clean(value))))

def route(value):
    return urlsplit(value or '').path.strip('/').casefold()

def read(path):
    return gzip.decompress(path.read_bytes()).decode() if path.suffix=='.gz' else path.read_text()

def lines(path):
    return [json.loads(x) for x in read(path).splitlines() if x.strip()]

# Signals describe an explicit deliverable, not just a platform category or general theme.
FORMATS={
 'film_production': r'\b(?:court[ -]?metrages?|long[ -]?metrages?|documentaires?|tournage (?:du|de ce|d.un|de notre|de mon) film|film de fiction|film d.animation|clip video|web[ -]?serie|video clip|short film|feature film)\b',
 'studio_recording': r'\b(?:album musical|album de musique|album de chansons|enregistrement (?:de l.album|d.un album|du (?:cd|disque)|en studio|des morceaux)|(?:pressage|fabrication|tirage|mastering) (?:des|du|de) (?:cds?|vinyles?|disques?)|(?:mixage et mastering|disque vinyle|premier album|deuxieme album|dernier album|enregistrement de (?:notre|mon|nos) (?:ep|morceaux|chansons))|recording studio|vinyl records?)\b',
 'live_stage':r'\b(?:piece de theatre|representation[s]? theatrale[s]?|compagnie de (?:theatre|danse)|(?:salle|compagnie|festival) (?:de spectacles?|theatrale|de theatre|de danse)|(?:festival|spectacle) (?:musical|de cirque|de rues?|de musique)|festival d.avignon|festival off|festivals? de marionnettes?|mise en scene|costumes de scene|theatre|choregraphie|comedie musicale)\b',
 'book_publication':r'\b(?:roman|bande dessinee|recueil (?:de poesie|de poemes|de nouvelles)|livre (?:de recettes|de cuisine|pour enfants|de photographies|photo|photographique|d.art|jeunesse)|ouvrage photographique|photobook|book of poems|book of recipes)\b',
 'food_production_or_service':r'\b(?:restaurant|boulangerie|patisserie|chocolaterie|epicerie|food[ -]?truck|micro[ -]?brasserie|brasserie artisanale|ferme|poulailler|maraichage|ruches|atelier de cuisine|coffee shop|bakery|cow milking)\b',
 'known_premises_and_services':r'\b(?:chantier|ecole maternelle|salle de (?:classes?|repetition)|centre equestre|local commercial|micro[ -]?creche|panneaux solaires|boitier (?:canon|nikon)|cabinet medical|clinique veterinaire|refuge pour (?:animaux|chiens)|tribune (?:du|de) (?:stade|terrain)|reparations? du toit|recuperateurs? d.eau)\b',
 'physical_gear_or_clothing':r'\b(?:machine a coudre|sacs? a main|tee[ -]?shirts?|t[ -]?shirts?|bijouterie|atelier de couture|presse a imprimer|chaussures?|vestes?|electronique embarquee|materiel de prise de vue|machine de decoupe|pet food|dog collars?)\b',
 'physical_expedition_or_sports':r'\b(?:marathon|triathlon|4l trophy|transat|traversee (?:de l.atlantique|en kayak)|tournoi (?:de football|de rugby|de judo)|championnat[s]? (?:de natation|du monde de|de france de)|club (?:de rugby|de football|de boxe)|ascension du mont blanc|jeux olympiques|jeux paralympiques|regate|course cycliste|paris dakar|humanitarian trip)\b',
 'exhibition_photography':r'\b(?:exposition (?:photo\w*|de photo\w*|photographique|de peintures?|de sculptures?|d.art|de dessins)|tirage[s]? (?:photo\w*|argentiques?)|reportage photographique|photoreportage|portraits photographiques)\b',
 'actual_travel_or_aid':r'\b(?:projet humanitaire|mission humanitaire|voyage (?:humanitaire|solidaire)|enfants de la rue|construction (?:d.une ecole|d.un orphelinat|de salles de classe)|etudiants infirmiers|stage infirmier|distribution de fournitures scolaires|defraiement des deplacements|achat de medicaments|cooperations? humanitaires?|deplacement (?:en avion|en train)|sejour linguistique|randonnee a velo|periple a velo|voilier|sacoches de velo|tour du monde a velo|vtt itinérant|trekking)\b',
 'periodical_or_named_art_book':r'\b(?:revue litteraire|revue de poesie|numero (?:du|de notre) magazine|fanzine (?:de photo\w*|de poesie|de cinema|independant d.art)|bande dessinee|album jeunesse|livre illustre pour enfants|livre d.illustrations|album de bande dessinee|premier roman|roman (?:historique|jeunesse|policier|graphique)|edition papier du roman)\b',
 'public_premises_equipment':r'\b(?:renovation (?:du|de la) (?:batiment|local|bibliotheque|salle)|travaux d.amenagement (?:du|de la) (?:local|magasin|cuisine)|un lieu (?:culturel|associatif)|atelier (?:de sculpture|de poterie|de ceramique)|camping|rucher|restaurant solidaire|commerce de proximite|defibrillateur|materiel (?:de cuisine|de tournage|de prise de vue|photographique|agricole|scolaire|informatique))\b',
 'recorded_or_screen_media':r'\b(?:serie d.animation|dessin anime|stop[ -]?motion|documentaire (?:sonore|video|audiovisuel)|court[ -]?metrage|court[ -]?metrage d.animation|montage video|producteur audiovisuel|podcast|web[ -]?tv|emission de radio|independent film|film de fin d.etudes|film d.ecole|edition de dvd|premier dvd|deuxieme dvd|clip musical)\b',
 'custom_printed_or_consumable':r'\b(?:sacs? en toile|fabrication (?:de|des) (?:savons?|bougies?|bijoux|parfums?|vetements?)|sacs? a dos|chaussures?|souvenirs personnalises|bijoux faits main|nouvelle collection de (?:bijoux|vetements?)|cafe de specialite|gourmandises|production d.huile|plats a emporter|agriculture biologique|potager collectif|fabrication artisanale|ferme laitiere|materiel d.elevage)\b',
 'local_leisure_or_sports_venue':r'\b(?:escape game (?:grandeur nature|immersif|a [a-z]+)|parc de loisirs|atelier pour (?:les )?enfants|tournoi de jeux de societe|club de jeux de societe|salle d.escape game|site de loisirs|boite a livres|cafe ludique|parc de jeux|restaurant de jeux)\b',
}
# Allow a documented project format in the introduction to supply the noun in a short, concrete funding sentence.
BRIDGE_ACTIVITY=re.compile(r"\b(?:achat|acheter|acquisition|louer|location|defraiement|payer|paiement|tirage|impression|imprimer|fabrication|fabriquer|hebergement|billets? d.avion|montage|couts?|dons?|materiel|salaires|equipements?|renovation|travaux|renover|reservation|couture|production|logement|transport|enregistrement|mixage|embauche|deplacements?|costumes?|approvisionnement|instruments?|construction|outils?|formation|printing|paying|renting|rent|equipment|supplies)\b")
FUND_LINK=re.compile(r"\b(?:financ\w*|budget\w*|nous (?:permet\w*|aider\w*|serv\w*)|fonds|argent|contribution|collecte|preventes|souscription|aide|grace a vous|objectif|couts?|frais|utilis\w*|support|backer|raised|pledges?|contributions?)\b")
FORMATS={k:re.compile(v) for k,v in FORMATS.items()}
TRANSACTION=re.compile(r"\b(?:financ\w*|budget\w*|ach[ae]t\w*|payer|pay(?:ment)?|location|louer|achat|amenag\w*|renov\w*|travaux|acquisit\w*|fabriqu\w*|fabricat\w*|impression|imprimer|pressage|product\w*|distribut\w*|publier|publication|realis\w*|enregistr\w*|edition|frais|depens\w*|cout\w*|precommand\w*|material|expenses|rental|rent|build|print|equipment|workshop|venue|\d+ eur\w*)\b|\d\s*€")
MIXED=re.compile(r'\b(?:jeu[x]? (?:de roles?|de societe|de plateau|de figurines)|(?:tabletop|table top) (?:games?|roleplaying)|ttrpg|rpg|game master|dungeon\w*|donjon\w*|hex(?:crawl|agone|agonal)\w*|carte[s]? hex\w*|aventure[s]? jouable[s]?|livre[ -]jeux?|jouez? au role|dnd|d&d|jdr|jdrs|shadowdark|pathfinder|role[ -]?play\w*|rolist\w*|worldbuilding|cartographie (?:de monde|de regions?)|gamebook|bonus (?:scenario|aventure|cartes de jeu)|kit (?:de jeu|de scenario))\b')
ALIAS=re.compile(r'\b(?:relaunch\w*|relance de la campagne|nouvelle campagne|nouveau lien|reprise de la campagne|notre precedent\w* campagne|nueva campana|this is a relaunch|previous kickstarter)\b')

def date(value):
    try:
        return datetime.fromisoformat(value).date().isoformat()
    except (TypeError,ValueError):
        return None

def matching(paragraphs, formats):
    for i, original in enumerate(paragraphs):
        n = clean(original)
        if len(n)<26 or not TRANSACTION.search(n):
            continue
        for group, pattern in formats.items():
            obj=pattern.search(n)
            if obj:
                yield group, i, obj.group()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository',type=Path)
    parser.add_argument('workspace',type=Path)
    parser.add_argument('--propose', action='store_true')
    args=parser.parse_args()
    p=args.workspace
    config=json.loads((p/'inputs.json').read_text())
    def file(ref):
        return args.repository/ref.replace('/','__')
    source=file(config['cursor_ref'])
    assert sha256(source.read_bytes()).hexdigest()==config['cursor_sha256']
    ids=set(json.loads(source.read_text()))
    assert len(ids)==config['expected_queue']
    holds=defaultdict(list)
    by_route=defaultdict(set)
    by_title=defaultdict(set)
    for i,row in enumerate(lines(file(config['hold_ref'])),start=1):
        key=int(row['native_id'])
        holds[key].append((i,row))
        by_route[route(row['canonical_url'])].add(key)
        by_title[name(row['title'])].add(key)
    credited=set()
    for ref in config['credit_refs']:
        for row in lines(file(ref)):
            if row.get('platform')!='Ulule':
                continue
            key=int(row['native_id'])
            credited.add(key)
            by_route[route(row['canonical_url'])].add(key)
            by_title[name(row['title'])].add(key)
    assert not ids.intersection(credited)
    assert set(holds)-credited==ids
    success, deferred, candidates=[],[],[]
    attempts=lines(p/'captures.ndjson')
    assert len({r['native_id'] for r in attempts})==len(attempts)
    overrides_path=p/'manual.json'
    decisions=json.loads(overrides_path.read_text()) if overrides_path.exists() else {}
    used_overrides = set()
    for c in attempts:
        ident=c['native_id']
        assert ident in ids
        def hold(reason):
            deferred.append({'native_id':ident,'reason':reason,'http_status':c.get('http_status'),
                'source_url':c.get('source_url'), 'evidence_detail':c.get('failure')})
        if c.get('http_status')!=200 or c.get('failure'):
            hold('public_original_unavailable')
            continue
        locators=holds[ident]
        if len(locators)!=1:
            hold('multiple_archived_identity_rows')
            continue
        line,h=locators[0]
        r,t=route(c.get('canonical_url')),name(c.get('title'))
        if not r or not t or r!=route(h['canonical_url']) or t!=name(h['title']) or date(c['launch_utc'])!=date(h['launch_utc']):
            hold('route_title_or_launch_date_conflict')
            continue
        if by_route[r]!={ident} or by_title[t]!={ident}:
            hold('possible_cross_id_alias')
            continue
        if not c['finished'] or not ('2010-01-01'<=date(c['launch_utc'])<'2026-12-04'):
            hold('not_closed_or_outside_scope')
            continue
        fields=c['fields']
        funding=fields['description_funding']['paragraphs']
        desc=fields['description']['paragraphs']
        title_pitch=clean(c['title']+' '+c['pitch'])
        about=[title_pitch]+desc
        together=clean(' '.join(about+funding+[str(v or '') for v in c['reward_titles']]))
        if ALIAS.search(together):
            hold('explicit_prior_or_relaunch_campaign')
            continue
        override=decisions.get(str(ident))
        if MIXED.search(together) and not override:
            hold('scope_requires_rpg_or_mixed_offer_review')
            continue
        witnessed=list(matching(funding,FORMATS))
        if not witnessed and not override:
            for i, original in enumerate(funding):
                n=clean(original)
                if len(n)<32 or not (FUND_LINK.search(n) and BRIDGE_ACTIVITY.search(n)):
                    continue
                for group,pattern in FORMATS.items():
                    about_hits=[j for j,v in enumerate(about[:21]) if pattern.search(clean(v))]
                    if not about_hits:
                        continue
                    target=pattern.search(clean(about[about_hits[0]]))
                    witnessed.append((group,i,target.group()))
                if witnessed:
                    break
        if not witnessed and not override:
            hold('no_funding_paragraph_with_explicit_format')
            continue
        result=[]
        for group,i,object_ in witnessed:
            pattern=FORMATS[group]
            about_hits=[j for j,s in enumerate(about) if pattern.search(clean(s))]
            if not about_hits:
                continue
            result.append((group,i,about_hits[0],object_))
        if not result and not override:
            hold('funded_deliverable_not_corroborated_by_description')
            continue
        if not override and not args.propose:
            hold('no_verified_scope_disposition')
            continue
        if override:
            result=[(override['scope'],override.get('funding_para'),override['about_para'],override['matched_format'])]
            used_overrides.add(str(ident))
        for description in result[:1]:
            group, i, j, object_=description
            if override:
                assert (i is None or funding[i]) and about[j]
            def extract(original, find):
                if len(original)<=380:
                    return original
                if find.casefold() in original.casefold():
                    start=max(0, original.casefold().find(find.casefold())-85)
                    return original[start:start+380]
                return original[:380]
            row={'platform':'Ulule','native_id':ident,'title':c['title'],'canonical_url':c['canonical_url'],
                'launch_utc':c['launch_utc'],'verdict':'excluded','rule':group,'scope_evidence':object_,
                'source_url':c['source_url'],'body_sha256':c['body_sha256'],'outcome':{'finished':c['finished'],'goal_raised':c['goal_raised'],'is_cancelled':c['is_cancelled'],'status':c['status']},
                'archive_row_ref':{'path':config['hold_ref'],'line':line},
                'funding_witness':{'field':fields['description_funding']['source_field'],'paragraph_1based':i+1,'text':extract(funding[i],object_)} if i is not None else None,
                'corroborating_witness':{'field':fields['description']['source_field'] if j else 'exact creator title and pitch','paragraph_1based':j if j else None,'text':extract(about[j],object_)}}
            candidates.append(row)
            success.append(ident)
    assert len(success)==len(set(success)) and set(success).issubset(ids)
    assert len(candidates)+len(deferred)==len(attempts)
    assert used_overrides.issubset(decisions)
    def write(name,obj):
        (p/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
    (p/'decisions.ndjson').write_text(''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in candidates))
    (p/'candidate-verdicts.tsv').write_text(''.join(f"{r['native_id']}\t{r['rule']}\t{r['title']}\t{(r['funding_witness'] or r['corroborating_witness'])['text']}\n" for r in candidates))
    write('deferred.json',deferred)
    write('remaining.json',sorted(ids-set(success)))
    audit={'attempted':len(attempts),'remaining':len(ids)-len(success),'old_credit_guard':len(credited),
          'new_reviewed':len(success), 'manual_ids_rejected_by_identity_guard':sorted(set(decisions)-used_overrides,key=int),'by_format':dict(Counter(r['rule'] for r in candidates)),
          'by_year':dict(Counter(r['launch_utc'][:4] for r in candidates)),
          'deferred_by_reason':dict(Counter(r['reason'] for r in deferred))}
    write('audit.json',audit)
    print(audit)

if __name__=='__main__':
    main()
