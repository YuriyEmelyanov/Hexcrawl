"""Use independent positive production details in original Kickstarter blurbs."""
import json
from pathlib import Path
import sys

import direct_offer_clauses as scan
from scope_products import clean, words

# Role-playing, game, release-identity and map signals are preserved for review.
GUARD = words(r"table.?top|role.?play\w*|rp(?:g|gs|gmaker)|ttrpgs?|d&d|dnd|hex\w*|point.?crawl|"
              r"game\w*|play[ -]?tested|gm prep|game master|dungeon\w*|choose.your.own|branching story|"
              r"riddles?|puzzle books?|cartograph\w*|maps?|sandbox|terrain|miniatures?|dice|card deck|card sets?|"
              r"tarot|scenario\w*|interactive|virtual reality|augmented reality|"
              r"relaunch\w*|previous campaign|return\w* to kickstarter|(?:2nd|second|new) edition|sequel|reprint\w*|"
              r"companion app|playlist for|soundtrack of (?:our|the)\b|juegos? de rol|jeu de r[oô]le|rollenspiel")
BEGIN = words(r"new|first|original|second|third|debut|feature|full.length|short|upcoming|our|my|create|"
              r"limited|a|an|produce\w*|print\w*|record\w*|release\w*|making|make|published|"
              r"complete|finish|support|fund|launch|bring|pre.order\w*|publishing|writing")
FAMILIES = (
 ("fiction_for_reading", r"book of (?:poems|short stories|essays|poetry|folk tales)|historical novel|"
  r"mystery novel|literary novel|fiction novel|poetry chapbook|romance novel|debut novel|written memoir|"
  r"poetry (?:anthology|collection|book)|novella|coming.of.age novel|family history book|"
  r"short story anthology|children.s (?:book|picture book)|kids. book|young adult novel|horror anthology|"
  r"(?:drawn|illustrated|rhyming) picture book|graphic memoir|collection of (?:poems|short stories)",
  r"novelist|manuscript|literary|pages?|reader\w*|copies|hardcover|paperback|illustrat\w*|anthology|poems?|"
  r"poetry|autobiograph\w*|bookstore|reading|author\w*|prints?|narrat\w*|written|words",
  r"publish|nonfiction|fiction|poetry|children|art|comics"),
 ("fixed_comics", r"graphic novel|comic book series|anthology of comics|comic anthology|comic book anthology|"
  r"comic magazine|\d+.page comic book|\d+.page comic|single.issue comic|\d+.page graphic novella",
  r"pages?|panel\w*|ink\w*|illustr\w*|letter\w*|book|print\w*|variant cover|bookstore|cover\w*|"
  r"writer\w*|artist\w*|colorist|hardcover|paperback|chapter\w*|reader\w*",
  r"comics|publish|illustration|art"),
 ("documentary_film", r"documentary (?:feature|film|short|series|about|following)|"
  r"feature documentary|feature.length documentary|new documentary|docu.series|"
  r"documentary that (?:explores|follows|captures|examines|tells|chronicles)",
  r"footage|camera|produc\w*|film\w*|document\w*|interview\w*|"
  r"tells|follows|chronicle\w*|portrays?|screen\w*|evidence|trailer|"
  r"subjects?|histor\w*|independent|filmmaker|experienced|narrat\w*",
  r"film|documentary|journalism|photography"),
 ("linear_screen_fiction", r"\d+.minute short film|\d+.minute movie|student (?:film|short film)|"
  r"senior thesis film|sci.fi short film|horror short film|live.action short film|short horror film|"
  r"narrative short film|feature.length (?:film|thriller|comedy|drama)|"
  r"short comedy film|short drama film|animation short|stop.motion (?:short|film)|"
  r"animated short|short film|feature film",
  r"direct\w*|cast|actors?|film\w*|crew|scen\w*|starring|synopsis|production|"
  r"camera|character\w*|screenplay|screen\w*|festival|animation|filmed",
  r"film|documentary|shorts|television|animation"),
 ("episodic_screen", r"fictional web series|documentary web series|comedy web series|"
  r"animated web series|historical web series|comedy webseries|episode of our web series|"
  r"pilot episode|television pilot|comedic web series|narrative web series",
  r"cast|actors?|first season|screenplay|crew|script|episode\w*|comedy|"
  r"shooting|filming|produc\w*|screen\w*|watch\w*|character\w*",
  r"film|television|video|webseries|animation"),
 ("recorded_music", r"studio album|full.length album|debut album|[1-9][0-9]?.track album|"
  r"jazz album|gospel album|folk album|punk album|hip.hop album|symphony album|metal album|"
  r"studio ep|first ep|next album|independent album|live album|album of (?:original|new) songs|"
  r"album on vinyl|vinyl pressing|split ep|vinyl lp",
  r"instrument\w*|guitar\w*|music\w*|song\w*|releas\w*|pressing|record\w*|"
  r"track\w*|studio|vinyl|recording|mastering|mixing|cd|horns?|vocals?|jazz|piano",
  r"music|performance|publishing|film"),
 ("food_and_drink", r"bottling our|organic coffee beans|craft coffee|artisan bread|"
  r"fresh sourdough|artisan cheese|cold.brew coffee|fresh roasted coffee|"
  r"homemade hot sauce|vegan bakery|food truck catering|hot sauce company|"
  r"craft beer brewery|restaurant kitchen|commercial kitchen|craft brewery",
  r"tast\w*|flavou?r\w*|bake\w*|deliver\w*|organic|artis\w*|"
  r"ingredients?|serv\w*|cuisine|cook\w*|dishes|dining|bottl\w*",
  r"food|crafts"),
 ("original_stage_work", r"original stage play|original musical theatre|original one.act play|"
  r"one.person stage show|student theatre production|live stage production|"
  r"adaptation for the stage|world premiere of (?:a|our|my) (?:play|musical)|"
  r"solo dance performance|live dance showcase|ballet recital|theatrical production|"
  r"live music festival|classical music concert|community theatre production",
  r"actor\w*|stage|choreograph\w*|tickets?|audience|perform\w*|"
  r"musicians?|opera|singers?|live|theatre|venue|rehears\w*|lighting",
  r"theater|dance|performance|music|theatre"),
 ("studio_visual_collection", r"photographic exhibition|exhibition of photographs|"
  r"exhibition of paintings|series of original (?:oil|watercolo[u]?r) paintings|"
  r"collection of original artwork|portrait photography project|portrait photo series|"
  r"solo art exhibition|portfolio of photographs|collection of landscape photographs",
  r"canvas|gallery|print\w*|paints?|paper|exhibit\w*|artist|"
  r"watercolou?rs?|photograph\w*|portraits?|prints?|wall|hang\w*|visual",
  r"photography|art|crafts|publishing"),
)
RULES = [(name, words(concept), words(detail), words(category)) for name, concept, detail, category in FAMILIES]

def identify(row):
    title, pitch, tag = (clean(row.get(k)) for k in ("title","pitch","category"))
    full = " ".join((title, pitch, clean(row.get("profile_blurb")), json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)))
    if GUARD.search(full):
        return False
    if len(pitch.split()) < 8:
        return None
    choices=[]
    for group, thing, details, category in RULES:
        if not category.search(tag):
            continue
        named=thing.search(title)
        specified=thing.search(pitch)
        # One corroborating category and an independent scope detail in
        # author's description. A medium mentioned incidentally is held.
        if not named and (not specified or specified.start()>68 or not BEGIN.search(pitch[:specified.end()])):
            continue
        evidence=specified or named
        text=pitch if not specified else pitch[:specified.start()]+" "+pitch[specified.end():]
        detail=next((d for d in details.finditer(text) if d.group() not in evidence.group()), None)
        if detail:
            choices.append((group,"declared_output_and_independent_description",evidence.group(),detail.group()))
    return choices[0] if len(choices)==1 else None

if __name__ == "__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
