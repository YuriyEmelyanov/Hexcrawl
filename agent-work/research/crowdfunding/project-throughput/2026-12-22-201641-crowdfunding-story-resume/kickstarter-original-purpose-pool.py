"""Resolve original archived Kickstarter story-and-reward commitments by native ID."""
import argparse
import ast
from collections import Counter, defaultdict
import csv
from datetime import datetime
import io
import json
from pathlib import Path
import re
import sqlite3
import zipfile
from importlib.machinery import SourceFileLoader

here=Path(__file__).parent
native=SourceFileLoader('offers',str(here/'171944_native_offers.py')).load_module()
SOURCE="https://github.com/jtman8/kickstarter-campaign-analysis/blob/4a5b15fe6baad8a697237f11039f95a7eb584a54/kickstarter_updated_with_scraping.csv.zip"
MEMBER="kickstarter_updated_with_scraping.csv"
PURPOSE=re.compile(r"\b(?:funds? (?:will|to|is needed to)|funding (?:will|to|for)|use (?:the funds|the money|your money|the proceeds)|"
                   r"raising (?:funds|money) (?:to|for)|(?:my|our|this|the) (?:project|campaign) (?:is|will|aims|needs)|"
                   r"need (?:funding|your help|to raise money)|please help us|want to (?:create|record|make|publish|produce|build|open)|"
                   r"help (?:fund|create|make|publish|produce|build|open)|for this (?:project|campaign)|"
                   r"so we can (?:produce|build|print|buy|open|make)|will be used (?:for|to)|the goal is (?:for|to))\b",re.I)
GUARD=re.compile(r"\b(?:hex(?:es|agons?\w*|[- ]grid|crawl\w*)|role[- ]?playing|game(?:s|play|r)?|RPG|playable|dungeon\w*|dragon[s]?|"
                 r"DMG|mapmaker|overland|world[- ]?building|fantasy maps?|maps? and terrain|miniatures?|dice|card decks?|choose your own adventure|"
                 r"reward has an adventure|rulebooks?|character sheet|regional maps?|venture system|storytelling game|interactive adventure)\b",re.I)
FAMILIES = [
 ("printed_reading_edition",r"\b(?:children[’']s book|picture book|novels?|memoirs?|autobiography|photobook|photo book|fiction book|graphic novel|comic books?|poetry collection|short story collection|literary journal|cookbook|recipe book|photographic book|pressing of a book|academic book|school textbooks?)\b",r"\b(?:signed copy|hardcovers?|hardbacks?|paperbacks?|copies of (?:this|the|my) book|digital copy of (?:the|my) book|printed edition|bookplate|signed edition|first edition|illustrated (?:book|pages)|book launch|book tour)\b"),
 ("performing_arts_production",r"\b(?:stage productions?|short film|feature film|documentary|musical production|play at the|theat(?:re|er) production|dance performance|stage performance|music videos?|live concert)\b",r"\b(?:premiere|film festival|screening|tickets|special thanks in (?:the )?credits|name in (?:the )?credits|signed movie poster|production credits|director of photography|screen credit|production art|rehearsal|playbill|programme|stage name)\b"),
 ("recording_session",r"\b(?:record (?:an|our|my|a) album|vinyl pressing|first record|debut albums?|new album|music album|studio album|full.length album|album recording|live album|studio EP|live studio recording)\b",r"\b(?:vinyl|pressing|CD|signed CD|digital download of (?:the|our) album|record sleeve|liner notes|early release|music downloads?|album art|concert tickets|music tracks?)\b"),
 ("food_and_venue",r"\b(?:food truck|neighbou?rhood café|pizzeria|our bakery|restaurant|home bakery|fermentation equipment|pizza oven|microbrewery|brewing equipment|coffee house|coffee shop|small batch coffee|artisanal chocolate|organic farm|market garden)\b",r"\b(?:exclusive tasting|tasting menu|loaf of bread|brewing tour|locally grown|bag of coffee|handmade chocolates?|coffee subscription|fresh pizza|steel oven|opening night|dinner for two|free meal|opening reception|case of beer|cooking class|vegetables|produce box|burger|coffee beans?)\b"),
 ("physical_art_and_venue",r"\b(?:art exhibitions?|art gallery|photographic exhibition|portrait series|art installations?|sculptures?|letterpress|fine art prints?|new pottery kiln|ceramic studio|ceramic workshops?)\b",r"\b(?:gallery exhibit|signed prints?|limited edition print|giclée|giclee|glazed|tour of the gallery|archival paper|actual painting|signed photograph|behind the scenes tour|handcrafted ceramic|screen print|photographic print|handmade poster|original painting)\b"),
 ("concrete_physical_hardware",r"\b(?:desktop CNC|camera mount|pocket telescope|bicycle trailer|wool jacket|electric skateboard|camping stove|portable solar panels?|wireless earbuds?|phone holder|compact keyboards?|motorcycle helmet|machine tools?|leather wallet|mini speaker|coffee grinder|camera lens|drinking bottles?|waterproof backpacks?)\b",r"\b(?:made from|steel|aluminum|cotton|power supply|size specifications|replacement parts|leather|stainless|manufactur\w+|waterproof|packaging|hardware specifications|choice of color|your own|serial number|prototype|milled)\b")
]
FAMILIES=[(name,re.compile(a,re.I),re.compile(b,re.I)) for name,a,b in FAMILIES]

def reward_text(payload):
    try:
        if len(payload)>90000:return ""
        return " ".join(x[1] for x in ast.literal_eval(payload) if isinstance(x,list) and len(x)>1 and isinstance(x[1],str))
    except (ValueError,SyntaxError,TypeError):
        return ""

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path); cli.add_argument('roster',type=Path); cli.add_argument('known',type=Path)
    cli.add_argument('output',type=Path); config=cli.parse_args()
    prior_ids=set(json.loads(config.known.read_text()))
    saved_pending=json.loads(config.roster.read_text())["rows"]
    pending={int(nid):year for nid,year,*_ in saved_pending if int(nid) not in prior_ids}
    native_rows=defaultdict(set)
    for db in ('1621-creator-cache.sqlite','171944-bitmorse-source.sqlite'):
        conn=sqlite3.connect(here/db)
        for k,dt,route in conn.execute('select k,dt,route from archives'):
            if k in pending and dt and route:
                native_rows[k].add((dt,route.split("?")[0].rstrip("/")))
        conn.close()
    counts=Counter()
    purpose_rows=[]
    with zipfile.ZipFile(config.source) as z, z.open(MEMBER) as f:
        reader=csv.DictReader(io.TextIOWrapper(f,encoding="utf-8-sig"))
        for ordinal,r in enumerate(reader,1):
            if not (r.get("id") or "").isdigit():continue
            k=int(r["id"])
            if k not in pending:continue
            counts["open_source_rows"]+=1
            header=r["name"]+" "+r["blurb"]
            story=" ".join((r.get("story_text") or "").split())
            if len(story)<100:continue
            counts["readable_open_stories"]+=1
            if len(native_rows[k])!=1:
                counts["no_unique_timestamp_and_canonical_route"]+=1
                continue
            dt,route=next(iter(native_rows[k]))
            if not "2010-01-01"<=dt<"2026-12-04" or int(dt[:4])!=pending[k]:continue
            rewards=reward_text(r.get("rewards") or "")
            if native.HOLD.search(header+" "+story+" "+rewards) or GUARD.search(header+" "+story+" "+rewards):
                continue
            counts['after_mixed_offer_guard']+=1
            # This pool is only for human inspection. Keep nearby creator sentences
            # and the original source locator; no category or word alone decides scope.
            context_candidates=[story[p.start():p.end()+220] for p in PURPOSE.finditer(story)]
            context_candidates.extend(re.split(r"(?<=[.!?])\s+(?=[A-Z])",story))
            look=re.compile(r"\b(?:I|we|our|my|create|deliver|build|manufactur\w*|launch|produce|install|release|publish|organize|found|record|shoot|sponsor|fund|open)\b",re.I)
            literal=re.compile(r"\b(?:appliance|tour|museum|photograph\w*|book\w*|print\w*|gallery|journal|report|community|program\w*|gym|festival|album|play|show|performance|film|venue|scholarship|kit|hardware|prototype|retail|fabricat\w*|store|app|website|clothing|train\w*|teach\w*|cook\w*|music\w*|restaurant|documentary|equipment|classroom|exhibition|recording|vehicle|software)\b",re.I)
            rich=[q for q in context_candidates if 45<=len(q)<=400 and look.search(q) and literal.search(q)]
            if not rich:continue
            summary=rich[1] if len(rich)>1 and rich[0][:80] in rich[1] else rich[0]
            purpose_rows.append(dict(platform="Kickstarter",native_id=k,title=r["name"],launch_utc=dt,launch_year=int(dt[:4]),canonical_url=route,source_url=SOURCE,source_locator={"member":MEMBER,"csv_record_ordinal":ordinal,"physical_last_line":reader.line_num,"fields":["id","name","launched_at","blurb","story_text","rewards"]},source_category=r["category"],outcome_as_reported=r["state"],pitch=r["blurb"],original_story_context=" ".join(summary.split()[:32])))
    unique={}
    uncertain=set()
    for r in purpose_rows:
        key=r["native_id"]
        if key in unique and (r["title"],r["canonical_url"])!=(unique[key]["title"],unique[key]["canonical_url"]):
            uncertain.add(key)
            continue
        unique[key]=r
    result=[r for k,r in unique.items() if k not in uncertain]
    counts["signed_matches"]=len(result)
    counts["multiple_archival_story_conflicts"]=len(uncertain)
    config.output.write_text(json.dumps({"rows":result,"counts":counts},ensure_ascii=False))
    print(counts)
    for i,r in enumerate(sorted(result,key=lambda r:(r["launch_year"],r["native_id"]))[:55]):
        print(i,r["native_id"],r["title"],"|",r["pitch"][:150],"|",r["original_story_context"])

if __name__=="__main__":
    main()
