"""Resolve a concrete fixed creative production from original role and reward design."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import random
import sys

from adjudicate_retained_creator_stories import NATIVE_FIELDS, MIXED, TABLE, GAME, norm, words
from reconcile import replay

ADDITION=words(r"interactive (?:experience|story|comic|novel|game)|game designers?|"
               r"book and (?:board |card |role.playing )?game|gameplay|"
               r"world[ -]build\w*|hex grids?|map (?:maker|making|editor|generator)|"
               r"choose your path|create (?:your|a) (?:region|world|setting)|"
               r"game rules|play the story|rpg|virtual world|branching story|"
               r"subsequent campaign|relaunch\w*|previous (?:kickstarter|campaign)")
CREATOR_ROLES = {
    "commissioned_comic_issue": (
        r"graphic novels?|comic books?|comics? (?:anthology|collection|series|issue|volume)|"
        r"bande dessinee|roman graphique|comic strip collection|manga anthology",
        r"inker|pencill\w*|panel layout|comic book artist|comic lettering|"
        r"letterers?|lettering|colors by|art by|layout artists?|finish the pages|"
        r"interior pages|illustrated by|manga artists?|case[s]? colorisees?",
        r"(?:pdf|digital) (?:of |copy of |version of )?(?:issue|volume|chapter)\s*\d|"
        r"comic (?:in print|in pdf|printed|download)|printed issue|print version of (?:issue|volume)|"
        r"(?:softcover|hardcover) (?:comic|edition|volume|copy)|"
        r"(?:signed |physical |printed )?copy of (?:issue|volume)\s*#?\d|"
        r"(?:pdf|digital) copy of the comic|graphic novel (?:copy|download|pdf)"),
    "fixed_numbered_publication_or_artbook": (
        r"poetry (?:chapbook|anthology|collection)|short stories|memoir|"
        r"literary journal|art book|artbook|photo book|photography book|"
        r"history of photography|portrait collection|nonfiction book|"
        r"anthologie de poesie|recueil de poemes|fotobuch|gedichtband|libro de poesia",
        r"page count|book binding|letterpress|paper stock|edition size|"
        r"covers by|foreword|copy editor|print[ -]run|printed and bound|"
        r"short stories by|edited by|\d+ pages|photo editor|editorial|"
        r"book design|printed photograph|story author|publication date",
        r"signed (?:edition|copy|book|print)|hardback|hardcover|paperback|"
        r"(?:physical|printed) copy|print edition|copy of the book|"
        r"photographic print|tirage signe|exemplaire dedicace|gedrucktes buch"),
    "fixed_stage_run_with_ticket": (
        r"(?:one.man|one.woman|solo) show|theatre production|theater production|"
        r"play premiere|a new (?:play|musical)|stage play|comedy show|"
        r"chamber opera|spectacle vivant|comedie musicale|piece de theatre|schauspiel",
        r"understudy|lighting designer|composer|choreography|costume designer|"
        r"director,|foyer|rehearsals?|box office|crew|"
        r"lighting design|venue hire|theatre festival|stage manager|debut performance",
        r"tickets? to (?:the|our) (?:show|performance|premiere|opening|play|musical|opera)|"
        r"tickets? for (?:the|our) (?:show|performance|opening night|preview)|"
        r"opening night tickets?|two tickets|invitation (?:to the|for the) premiere|"
        r"billet pour le spectacle|place pour la representation"),
    "closed_music_master_or_physical_record": (
        r"full[ -]length album|first (?:solo |studio )?album|new solo album|"
        r"debut(?: studio)? album|recording (?:our|my) album|"
        r"new ep|first ep|recording project|premier album|neues album|neue platte",
        r"mastering engineer|mastering|studio sessions?|mixing engineer|"
        r"audio tracks?|vocals by|sound recording|liner notes|album art|"
        r"session musicians?|recorded at|drum tracks?|studio recording|"
        r"pressing plant|tracking vocals|sound engineer|tracks recorded",
        r"vinyl (?:copy|edition|record|lp|of the album)|cd (?:signed|copy|version|edition|with)|"
        r"digital (?:album|download of (?:the|our|my) (?:record|album|ep))|"
        r"mp3 (?:album|download)|signed cd|cd and digital download|"
        r"disque vinyle|premier cd|handsignierte cd|schallplatte"),
    "finite_video_or_cinema": (
        r"short film|feature film|independent film|documentary|animated series|webseries|web series|"
        r"court.metrage|film documentaire|kurzfilm|largometraje|cortometraje",
        r"directed by|director of photography|camera operator|"
        r"sound designer|producer and director|costume designer|film editor|"
        r"principal photography|film crew|production crew|film school|"
        r"film composer|director and producer|special effects artist|"
        r"production designer|festival submission|location sound",
        r"(?:dvd|blu[ -]ray) (?:copy|edition|of)|screening tickets?|"
        r"copy of (?:the|our) (?:film|movie|documentary)|"
        r"private screening?|director.s cut|early screening|viewing link|"
        r"streaming (?:copy|link)|premiere tickets?|"
        r"lien de visionnage|projection privee|copia del documental"),
}
ROLE_AND_FULFILMENT = {
    "curated_photography_exhibition": (
        r"photographic exhibition|photography exhibition|photo exhibition|"
        r"photography show|gallery (?:exhibiting|exhibition)|exhibition of photographs|"
        r"exposition (?:photographique|de photographies)",
        r"gallery|curator|framing|gallery rental|print run|art exhibition|mounting|"
        r"prints?|digital photographs?|photo paper|minilab|cliche|vernissage",
        r"numbered print|signed print|photographic print|framed print|signed photograph|"
        r"archival photo|archival print|opening tickets?|exhibition catalog|tirage signe"),
    "physical_fine_art_edition": (
        r"giclee prints?|limited edition (?:art|series|poster|print)|original watercolou?r paintings?|"
        r"signed edition of prints?|letterpress (?:print|poster)|screenprinted posters?|"
        r"livre d.art|linogravure|lithograph",
        r"paper stock|ink colours?|\d+ colors|archival ink|print edition|frame dimensions|"
        r"limited run|gicl[ée]e|screen print|fine art paper|numbered|signed by the artist",
        r"giclee prints?|signed print|art print|framed print|limited edition print|"
        r"archival print|print on paper|numbered (?:print|poster)|artist.s proof|poster copy"),
    "spoken_noninteractive_release": (
        r"spoken word album|audio ?book|audio drama|radio drama|audio documentary|"
        r"recorded interviews|oral history collection|podcast series|"
        r"livre audio|livre sonore|version audio du roman|horbuch|audiolibro",
        r"recorded in|narrators?|sound recording|studio time|audio editing|"
        r"professionally (?:recorded|narrated)|episodes?|original story|audio producer|"
        r"reading by|interviews?|voices? by|narrated by|voice actors?",
        r"(?:digital|mp3) (?:download|copy|files?)|ad[ -]free (?:episodes?|podcast)|"
        r"episodes? in mp3|physical cd|all episodes|download of (?:the|our) (?:audiobook|audio drama)|"
        r"audio book (?:download|edition)|copie audio"),
    "black_and_white_sequential_art": (
        r"comic book|graphic novel|sequential art|comic strip|manga",
        r"(?:issue|volume|chapter)\s*#?\d|written and illustrated|volume one|issue one|"
        r"end of chapter|author and artist|lettering|interior art|drawn by|"
        r"comic strips?|inks by|cover art|written by|\d+ pages",
        r"pdf (?:copy|download|edition|version)|physical book|backers? (?:a copy|a pdf)|"
        r"paperback|printed copy|softcover|signed copy|hardcover"),
}
CREATOR_ROLES.update(ROLE_AND_FULFILMENT)
RULES={name:tuple(words(p) for p in terms) for name,terms in CREATOR_ROLES.items()}


def identify(row):
    title,pitch,story = (norm(row.get(key)) for key in ("title","blurb","story"))
    if len(story)<100:
        return None
    offers={name:(kind.search(" ".join((title,pitch,story[:500]))),role,deliverable)
            for name,(kind,role,deliverable) in RULES.items()}
    if not any(row[0] for row in offers.values()):
        return None
    tiers=[norm(tier) for tier in row.get("rewards") or []]
    alternate=" ".join(norm(text) for field in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts")
                       for text in row.get(field, []))
    all_text=" ".join((title,pitch,story,*tiers,alternate))
    if any(pat.search(all_text) for pat in (TABLE,MIXED,GAME,ADDITION)):
        return None
    accepted=[]
    for name,(format_hit,roles,deliverable) in offers.items():
        actor=roles.search(story)
        pledge=next((m for tier in tiers if (m:=deliverable.search(tier))),None)
        if format_hit and actor and pledge:
            accepted.append(dict(rule="original_creator_defined_linear_media_"+name, primary_offer=format_hit.group(),
                                 creators_production_context=actor.group(), original_reward_output=pledge.group()))
    if len(accepted)==1:
        return accepted[0]
    formats={record["rule"].split("_media_",1)[1] for record in accepted}
    if formats=={"black_and_white_sequential_art","commissioned_comic_issue"}:
        return next(r for r in accepted if r["rule"].endswith("commissioned_comic_issue"))
    return None


def main(repo, prev, corpus, output):
    _,reviewed=replay(repo,prev)
    with gzip.open(output/"legacy-credited-native.json.gz","rt") as s:
        history={int(n) for n in json.load(s)}
    verdicts=defaultdict(list)
    rejected=0
    population=0
    for line in corpus.open():
        row=json.loads(line)
        native=int(row["native_id"])
        if native in history or ("Kickstarter",native) in reviewed:
            continue
        population+=1
        proof=identify(row)
        if not proof:
            rejected+=1
            continue
        verdicts[proof["rule"]].append({**{k:row.get(k) for k in NATIVE_FIELDS},**proof,
                 "verdict":"excluded","reason":"In the original launch the creator's production work, named format and specific fulfilment tier all identify a fixed creative work outside regional hex scenarios."})
    with (output/"original-linear-media-decisions.ndjson").open("w") as stream:
        for records in verdicts.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(632)
    audit=dict(eligible_original_campaigns=population,unresolved_after_this_test=rejected,
               by_rule={k:len(v) for k,v in verdicts.items()},samples={k:rng.sample(v,min(25,len(v))) for k,v in verdicts.items()})
    (output/"original-linear-media-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
