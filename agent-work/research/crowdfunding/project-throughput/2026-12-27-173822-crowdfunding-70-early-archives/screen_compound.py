"""Find funded non-RPG activities with corroborating offer and production evidence."""
import argparse
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import random
import re
import unicodedata

import reconcile

def normalized(text):
    return " ".join(unicodedata.normalize("NFKC", unescape(text)).split())

def pattern(s):
    return re.compile(r"\b(?:"+s+r")\b",re.IGNORECASE)

# A form and a production/circulation detail are independently required.
RULES = {
    "music_release": (
        r"studio album|full.length album|debut (?:album|ep)|(?:jazz|piano|choir|choral|folk|classical|hip.hop|rock|acoustic|gospel) album|"
        r"vinyl (?:record|album|pressing)|single on vinyl|original songs?|music album|music(?:al)? recording|recording of (?:music|songs)|"
        r"album de (?:musique|chansons|jazz)|disco de (?:música|canciones)|musikalbum",
        r"tracklisting|track list|tracks?|songs?|musicians?|orchestra|studio time|post.production|master(?:ing|ed)|"
        r"mix(?:ing|ed)|record(?:ed|ing)|press(?:ing|ed)|cds?|musique|chansons?|enregistr\w+|musicien\w*|"
        r"grabaci[oó]n|grabar|música|canciones|físico"),
    "screen_production": (
        r"documentary (?:film|feature|series)|feature.length (?:film|documentary)|"
        r"(?:student|independent|experimental|animated|animation|narrative|comedy|horror|drama|comedic) short film|"
        r"(?:short|feature) (?:film|documentary)|docu.series|animated series pilot|"
        r"(?:court|long).métrage|película documental|cortometraje|"
        r"dokumentarfilm|kurzfilm|document[aá]rio",
        r"film(?:ed|ing|makers?)|screenplay|production|producer|director|principal photography|"
        r"shots?|shoot(?:ing)?|cast|crew|scenes?|festival|editing|footage|"
        r"act(?:ors?|resses)|premier(?:e|ing)|story of|film de|réalis\w+|tourn\w+|scénario|"
        r"producción|rodaje|filmación|realiz\w+|documental|filmfestival|regie"),
    "print_reading": (
        r"(?:children.s|picture|photography|recipe|cooking|poetry|instructional) book|"
        r"cookbook|poetry (?:anthology|collection|chapbook)|photo ?book|illustrated memoir|"
        r"collection of (?:poems|recipes)|livre (?:de recettes|de poèmes|photo|pour enfants)|"
        r"(?:libro de (?:recetas|poesía)|libro infantil)|kochbuch",
        r"reading|readers?|printed|printed pages|publication|publish\w+|illustrat\w*|"
        r"poems?|poetry|recipes?|baking|cooking|photos?|photographs?|"
        r"recettes?|cuisin\w*|poèmes?|photos?|publier|imprim\w*|"
        r"leer|ilustr\w*|public\w*|impr\w*|fotograf\w*|rezept\w*"),
    "live_stage": (
        r"theatrical production|stage production|dance performance|dance festival|"
        r"ballet performance|chamber (?:concert|orchestra)|piano recital|"
        r"(?:theatre|theater|dance|orchestra|choir) festival|classical music concert|"
        r"festival de (?:danse|théâtre)|concert de (?:jazz|musique classique)",
        r"rehears\w*|premiere|theatre|theater|danc\w+|ballet|ensemble|orchestra|"
        r"musicians?|composer|director|choreograph\w*|audiences?|on stage|"
        r"costumes?|venue|tickets?|spectacle|scène|billetterie|chorégrap\w*"),
    "visual_exhibition": (
        r"photographic exhibition|photography exhibition|photo exhibition|art exhibition|"
        r"gallery exhibition|public art installation|street mural|exposition photo(?:graphique)?|"
        r"exposition (?:de peinture|d.art)|exposición (?:fotográfica|de arte)",
        r"gallery|museum|photograph\w*|exhib\w*|paint\w*|mural|artist|sculpt\w*|"
        r"display|curat\w*|portrait\w*|expo\w*|musée|galer\w*|peinture|pintura")
}
RULES = {label:(pattern(form), pattern(detail)) for label,(form,detail) in RULES.items()}
RISK = pattern(
    r"rpg\w*|ttrpg\w*|larp\w*|hexcrawl\w*|hex\s*[- ]?\s*(?:maps?|grid|agons?|crawl\w*)|"
    r"role.?play\w*|regi[óo]nal maps?|board.?games?|table.?top|dnd|dungeons?\s*(?:&|and|et)\s*dragons?|"
    r"adventure module|dungeon|sandbox|cartograph\w*|miniatures?|"
    r"jeu[x]? de r[oô]le|juegos? de rol|rollenspiel|jogo de rpg|giochi? di ruolo|"
    r"game masters?|dm screen|campaign setting|sourcebooks?|"
    r"(?:print|pick).and.play|"
    r"new edition|reprint\w*|previous campaign|relaunch\w*|stretch goal\w*|"
    r"adapt\w* (?:from|of)|based on|companion|bundle|interactive|playable|"
    r"games?|gaming|juegos?|gioco|videojuego|videogame|tabletop|"
    r"soundtrack|comics?|graphic novel|fan fiction")
AMBIGUOUS_FORM = pattern(r"combination of|part(?:ner|nering) with|cross.media|tie.in|multimedia|"
                         r"maybe|potentially|if applicable|considering making")
PURPOSE = pattern(
    r"my|our|this|first|new|next|original|independent|debut|bringing|fund\w*|support\w*|"
    r"creat\w*|produc\w*|work on|complet\w*|making|make|releas\w*|launch\w*|"
    r"help\w*|publish\w*|pre.order\w*|collect\w*|touring|record\w*|"
    r"nouveau|nouvelle|notre|mon|ce|premier|réalis\w+|produir\w+|soutien|aidez|"
    r"nuev\w+|nuestro|primero|apoya\w*|crea\w*|graba\w*|produc\w+|mi|este|"
    r"erstes|unsere|unser|neu\w*|mein|unterstütz\w*"
)

def recognize(row):
    title=normalized(row.get("title") or row.get("name") or "")
    text=normalized(row.get("pitch") or row.get("blurb") or "")
    combined=f"{title} {text}"
    sources=" ".join([combined,*[normalized(t) for t in row.get("alternate_offer_texts",[]) if t]])
    if not title or len(text.split()) < 7 or RISK.search(sources) or AMBIGUOUS_FORM.search(sources):
        return None
    if not (purpose:=PURPOSE.search(combined)):
        return None
    matches=[]
    for rule,(form,detail) in RULES.items():
        for item in form.finditer(combined):
            corroboration=next((x for x in detail.finditer(combined)
                                if x.end()<=item.start() or x.start()>=item.end()),None)
            if corroboration and (item.start() >= len(title) or corroboration.start() >= len(title)):
                matches.append((rule, item.group(), corroboration.group(), purpose.group()))
                break
    if len(matches)==1:
        return matches[0]
    return None

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("previous",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("inputs",nargs="+",type=Path)
    args=parser.parse_args()
    _,done=reconcile.replay(args.repo,args.previous)
    counts=Counter()
    samples=defaultdict(list)
    per_source=Counter()
    declined=Counter()
    pooled=set()
    rand=random.Random(5193)
    with (args.out/"compound-raw.ndjson").open("w") as wf:
        for path in args.inputs:
            for row in map(json.loads,path.open()):
                k,url=reconcile.record_identity(row,path)
                if k in done or k in pooled or not url:
                    continue
                if k[0]!="Kickstarter":
                    continue
                pooled.add(k)
                if not (match:=recognize(row)):
                    declined[str(path)]+=1
                    continue
                rule,form,detail,purpose=match
                source=row.get("source_url") or row.get("source_capture") or row.get("original_row_collection")
                locator=row.get("source_locator") or row.get("source_line") or row.get("source_csv_line")
                if not source or not locator:
                    declined["matches_without_original_locator"]+=1
                    continue
                evidence={**row,"title":row.get("title") or row.get("name"),"status":"excluded_explicit_non_target_offer","rule":rule,
                          "evidence_form":form,"evidence_detail":detail,"evidence_purpose":purpose,
                          "source_pool":str(path)}
                print(json.dumps(evidence,ensure_ascii=False),file=wf)
                counts[rule]+=1
                per_source[str(path)]+=1
                group=samples[rule]
                if len(group)<50:
                    group.append(evidence)
                else:
                    i=rand.randrange(counts[rule])
                    if i<len(group):
                        group[i]=evidence
    output={"unique_unreviewed_input":len(pooled),"by_rule":counts,"by_input":per_source,
            "declined":declined,"reproducible_qa_sample":samples}
    (args.out/"compound-audit.json").write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v for k,v in output.items() if k!="reproducible_qa_sample"},indent=2))

if __name__=="__main__":
    main()
