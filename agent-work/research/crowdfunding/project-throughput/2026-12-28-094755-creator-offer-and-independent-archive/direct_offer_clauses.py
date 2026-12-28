"""Credit short original archive pitches only when the creator states an exact action and product."""
import gzip
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import file_digest
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from scope_products import RISK, clean, words
from inventory_retained_creator_stories import known_inventory
from reconcile import replay

# A close verb/object construction identifies the outcome, then an independent
# role, publication form, fixed use, or concrete part of the production is
# required in the remainder of the pitch or in its title.
ASK=words(r"help (?:us|me|them) (?:to )?|we (?:will|plan to|need to|want to)|"
          r"i (?:will|want to|plan to|need to)|raising (?:money|funds) to|"
          r"(?:support|fund|finance) (?:my|our|the|this)|"
          r"(?:to )?(?:print|publish|release|record|shoot|film|build|open|install|"
          r"distribute|present|renovate|restore|manufacture|produce|deliver|equip|create|make|organize|organise|"
          r"hand.?craft) (?:my|our|this|a|the|an?|your|one|two|\d+)|"
          r"designed (?:to|for)|"
          r"(?:first|only|new|upcoming|latest|next) (?:ever )?|"
          r"(?:financer|publier|imprimer|realiser|produire|creer|lancer) (?:notre|mon|nos|une?|le|la)|"
          r"(?:financiar|publicar|imprimir|rodar|grabar|producir|lanzar) (?:nuestro|mi|una?|el|la)|"
          r"(?:ein|eine|meinen|unseren|unser|unsere) (?:erstes?|neues?)")
ADJACENT = words(r"goods for a cause|an app to discover|digital companion|virtual adventure|"
                r"online interaction|mobile adventure|interactive novel|game like|make your own adventure|"
                r"mystery hunt|virtual stories|our community platform|featuring our new|watch our short film|"
                r"new crowdfunding|another relaunch|a crowdfunding retry")
FAMILIES = (
 ("facilities_public_or_educational",
  r"community center|community centre|youth center|youth centre|food pantry|community fridge|"
  r"community garden|community kitchen|school garden|school library|classroom supplies|schoolhouse|"
  r"new classroom|music classroom|community bookstore|bike workshop|bike library|tool library|"
  r"childcare center|childcare centre|affordable daycare|pregnancy center|neighborhood library|"
  r"neighbourhood library|neighborhood park|free after school program",
  r"families|students?|children|kids|classroom|book\w*|gardening|urban|neighbou?rhood|rent|"
  r"community|educa\w*|equip\w*|teachers?|food|nutrition|shelter|tutoring|extracurricular|"
  r"trees?|learning|library|wheelchair|parent|after school|serve\w*",""),
 ("real_exhibition",
  r"personal exhibition|solo exhibition|art exhibition|photography exhibition|portrait exhibition|"
  r"documentary photography show|photo exhibit|photographic exhibit|public art exhibit|gallery show|"
  r"gallery exhibition|itinerant exhibition|photojournalism exhibition|public art installation|"
  r"installations? of sculptures?|sculpture for a public park|mural commissions?|street murals?",
  r"artist|photographer|gallery|venue|opening|sculptor|sculpture|statue|public|walls?|"
  r"visual|touring|culture|canvas|neighborhood|venue|framing|archival|photographs?|public art",""),
 ("original_linear_screen",
  r"feature film|indie film|short film|nonfiction film|documentary|animated series|webseries|web series|"
  r"short documentary|documentary series|animated short|animated musical|video documentary|film for children|"
  r"music video|film about|animation project|television pilot|documentary on",
  r"film(?:maker|ing)|footage|cast|screenplays?|actors?|direct\w*|produc\w*|cinema|"
  r"watch\w*|picture|post.production|videos?|cut|narrat\w*|crew|festival|episode\w*|"
  r"portrait|cinematograph\w*|starring",
  r"film|documentary|animation|short|series|television|video"),
 ("music_for_listening",
  r"debut album|second album|third album|new album|folk album|studio album|full.length album|"
  r"hip.hop album|new ep|debut ep|next album|gospel album|split record|first record|"
  r"7.inch single|new vinyl record|new vinyl pressing|live album|symphony album|recording of",
  r"mix\w*|studio|artist|sound|record\w*|pressing|cd\b|vinyl|songs?|tracks?|voice|guitar|jazz|music|"
  r"orchestra|piano|perform\w*|mastering|release|vocal|label|musician",
  r"music|performance|publishing|film"),
 ("noninteractive_editorial",
  r"memoir|poetry collection|short story collection|collection of poems|book of poems|children.s book|"
  r"historical novel|graphic novel|debut novel|romance novel|comic book series|photo book|cookbook|"
  r"novel for children|picture book|children.s picture book|collection of recipes|recipe book|"
  r"series of poems|art book|artbook|literary anthology|poetry anthology|new science fiction novel|"
  r"historical biography|oral history book|history book|school textbook|audio book|audiobook",
  r"author|story|read\w*|illustr\w*|book|print\w*|bind\w*|paper|page\w*|"
  r"written|writ\w*|series|first printing|edit\w*|writing|publisher|biograph\w*|"
  r"literary|cook\w*|photos?|photo\w*|artwork|fict\w*|characters|children|young readers",
  r"publish|comics|food|photography|art|photo|literature|print|nonfiction|journalism"),
 ("hospitality_and_food_production",
  r"coffee shop|tea shop|vegan bakery|food truck|restaurant|restaurant kitchen|kitchen equipment|"
  r"catering company|bakeshop|juice bar|food cart|family cafe|ice cream (?:shop|truck)|"
  r"grocery store|small brewery|microbrewery|brewing company|commercial kitchen|"
  r"roastery|neighborhood bakery|our first bakery|pizzeria|mobile bakery|coffee roaster|"
  r"cafe and restaurant|teahouse|community cafe",
  r"local|coffee|feed|kitchen|bake\w*|cook\w*|brew\w*|menu|recipes?|"
  r"fresh|food|mobile|neighborhood|lease|bread|customers?|cull?inary|dining|lunch|"
  r"indoor|seasonal|made in|loaf|farmers?|craft|artisan|organic",""),
 ("physical_skilled_repairs",
  r"harbor restoration|historic mill restoration|heritage railway|bike shop|sewing studio|furniture shop|"
  r"ceramics studio|pottery studio|watch repair shop|bicycle repair|frame workshop|"
  r"woodworking workshop|ceramics workshop|community print shop|printmaking studio",
  r"tools?|craft|equipment|historic|work\w*|local|materials|working|ceramic|bicycl\w*|"
  r"machine|tooling|materials|paint\w*|glass|wood|kiln|renovation|training|"
  r"repair|restoration|studio|built|furniture|print",""),
 ("local_physical_concert",
  r"concert series|one.man show|one.woman show|chamber opera|play at the|theatre production|"
  r"theater production|stage production|dance performance|dance theatre|new musical|"
  r"music festival|dance festival|theatre festival|folk festival|choral concert|circus tour",
  r"stage|perform\w*|audience|cast|tickets?|actors?|artis\w*|venue|theatre|"
  r"theater|dance\w*|music\w*|band|musicians?|lighting|present\w*|rehears\w*",""),
 ("human_charity_real_assistance",
  r"animal shelter|cat rescue|dog rescue|rescue center for (?:dogs|cats)|dog shelter|"
  r"cat shelter|wildlife sanctuary|wildlife rehabilitation|homeless shelter|soup kitchen|"
  r"free meals for|provide meals for|provide winter coats for|support the homeless|"
  r"build homes for refugees|after school meals",
  r"rescue|dogs|cats|animals?|foster|pets|volunteers?|homeless|local|families|food|"
  r"meals?|care|veterinary|intake|clean\w*|help\w*|communit\w*|adoption|supplies",""),
 ("french_linear_production",
  r"court.m[eé]trage|film documentaire|notre premier film|bande dessin[eé]e|"
  r"premier album|nouvel album|recueil de po[eè]mes|livre jeunesse|"
  r"pi[eè]ce de th[eé][aâ]tre|spectacle vivant|festival de musique",
  r"tournage|documentaire|illustr\w*|impression|exemplaires?|com[eé]dien\w*|"
  r"musicien\w*|chanson\w*|ecriture|lecture|voix|sc[eè]ne|concert|photos?|"
  r"livre|publication|theatre|acteur\w*|edition|d[eé]couvert\w*",""),
 ("spanish_or_german_linear_production",
  r"pel[ií]cula documental|cortometraje|primer [aá]lbum|nuevo [aá]lbum|libro infantil|"
  r"libro ilustrado|obra de teatro|festival de m[uú]sica|un documental sobre|"
  r"neues album|neuen kurzfilm|unser dokumentarfilm|mein kinderbuch|fotobuch|"
  r"mein neues buch|der erste roman",
  r"rodaje|equipo|m[uú]sica|canciones|impresi\w*|actores?|pel[ií]cula|cine|"
  r"fotograf[ií]a|niños|producci\w*|historias?|narr\w*|verlag|gedruckt|lesen|"
  r"druck\w*|ausstellung|aufnahme|musik|film\w*|illustr\w*|geschichte|konzert",""),
)
RULES=[(g,words(s),words(d),words(c) if c else None) for g,s,d,c in FAMILIES]


def identify(row):
    title,pitch,tag=[clean(row.get(k)) for k in ("title","pitch","category")]
    if len(pitch.split())<7:
        return None
    alternates=json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)
    if RISK.search(" ".join((title,pitch,clean(row.get("profile_blurb")),alternates))) or ADJACENT.search(pitch):
        return False
    clauses=list(ASK.finditer(pitch))
    if not clauses:
        return None
    choices=[]
    for group, product, detail,cat in RULES:
        if cat and not cat.search(tag):
            continue
        direct=next(((m,p) for m in clauses if (p:=product.search(pitch,m.end(),m.end()+52))),None)
        if not direct:
            continue
        trigger, item=direct
        evidence=next((x for x in detail.finditer(pitch) if x.end()<=item.start() or x.start()>=item.end()),None)
        if not evidence:
            evidence=next((d for d in detail.finditer(title) if d.group() not in item.group()),None)
        if evidence:
            choices.append((group,trigger.group(),item.group(),evidence.group()))
    return choices[0] if len(choices)==1 else None


def main(repo, prev, output, *sources):
    _,reviewed=replay(repo,prev)
    with gzip.open(output/"legacy-credited-native.json.gz","rt") as s:
        historic={str(n) for n in json.load(s)}
    historic|={str(n) for p,n in reviewed if p=="Kickstarter"}
    known=known_inventory(repo,prev)
    frames={}
    seen,urls,offers=defaultdict(set),defaultdict(set),defaultdict(dict)
    risk=set()
    for path in sources:
        totals=Counter()
        for pos,line in enumerate(path.open(),1):
            row=json.loads(line)
            native=str(row["native_id"])
            date=row.get("launch_utc") or ""
            if native in historic or not "2010-01-01"<=date[:10]<"2026-12-04":
                continue
            url=urlsplit(row["canonical_url"])
            if url.hostname not in ("www.kickstarter.com","kickstarter.com") or not url.path.startswith("/projects/"):
                continue
            key=url.path.casefold().rstrip("/")
            seen[native].add((key,datetime.fromisoformat(date.replace("Z","+00:00")).isoformat()))
            urls[key].add(native)
            totals["eligible_observations"]+=1
            if (proof:=identify(row)):
                offers[native].setdefault(proof[0],(path.name,pos,row,proof))
                totals["provisional_matches"]+=1
            elif proof is False:
                risk.add(native)
        with path.open("rb") as stream:
            frames[str(path)]={"sha256":file_digest(stream,"sha256").hexdigest(),"counts":dict(totals)}
    accepted=defaultdict(list)
    withheld=Counter()
    for key,candidates in offers.items():
        identity=seen[key]
        if len(identity)!=1 or len(candidates)!=1 or key in risk:
            withheld["conflicting_original_records_or_mixed_scope"]+=1
            continue
        path,date=next(iter(identity))
        if key not in known.get(date[:4],set()) or len(urls[path])!=1:
            withheld["native_census_membership_or_route_conflict"]+=1
            continue
        source,pos,r,(group,ask,offer,detail)=next(iter(candidates.values()))
        fields=("platform","native_id","title","launch_utc","canonical_url","category","source_capture","source_line","source_row_in_line")
        accepted[group].append({**{k:r.get(k) for k in fields},"frame":source,"frame_row":pos,"rule":"source_pitch_goal_explicit_"+group,
                                "creator_clause":ask,"concrete_funded_object":offer,"context":detail,
                                "original_pitch":r["pitch"],"verdict":"excluded"})
    rng=random.Random(741)
    with (output/"original-direct-clause-decisions.ndjson").open("w") as stream:
        for records in accepted.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    audit=dict(frames=frames,eligible_native_ids=len(seen),accepted={k:len(v) for k,v in accepted.items()},
               holds=withheld,samples={k:rng.sample(v,min(16,len(v))) for k,v in accepted.items()})
    (output/"original-direct-clause-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
