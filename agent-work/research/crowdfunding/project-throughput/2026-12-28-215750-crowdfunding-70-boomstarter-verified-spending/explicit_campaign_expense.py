"""Close non-game projects when a concrete pledged cost matches the stated project."""
from positive_scope_formats import norm, words

PROTECTED=words(r"table.?top|role.playw*|ttrpg|rpg|game.?master|board game|video game|"
                r"card game|game design|hexcraww*|hex maps?|regional maps?|"
                r"encounter tables?|campaign guide|miniatures?|rpgmaker|"
                r"mapmakw*|sourcebook|interactive (?:game|story|novel|book)|"
                r"choose your own adventure|alternate campaign|relaunchw*")
FUNDING=words(r"the funds (?:we|will)|funds raised|your (?:pledge|contribution|donation|support) "
              r"(?:will|goes?|helps?)|funding (?:goes?|will|covers?)|money (?:raised|will go|will cover)|"
              r"financw* the |(?:we need|i need|we are raising|i am raising) "
              r"(?:funds|money|.{0,14} to)|help (?:me|us) (?:pay|cover|fund)|"
              r"breakdown of (?:costs|expenses)|budget (?:includes|breakdown)|the money goes")
COST_TERMS=[
 ("personal_travel_or_education_expense",
  r"student (?:film studies|internship|exchange|abroad)|"
  r"my (?:study abroad|university tuition|college tuition|graduate degree)|"
  r"my (?:masters degree|phd program|study abroad trip)|"
  r"tuition (?:for my|fees)|university scholarship|student research trip",
  r"tuition (?:fees|costs)|semester tuition|flight tickets?|airfare|lab fees|"
  r"housing fees|university (?:fees|tuition)|college tuition|school tuition"),
 ("live_tour_or_competition_expense",
  r"our (?:dance tour|theatre tour|european tour|music tour|ballet company|"
  r"sports team|marching band|dance troupe)|"
  r"national championship|international (?:sports competition|dance festival)|"
  r"participat\w* in (?:the|an?|our) (?:marathon|dance festival|choir competition)|"
  r"choral festival|athletic competition",
  r"registration fees?|pay (?:the|for) (?:bus|travel|flights|hotels)|"
  r"travel (?:expenses|costs)|flights and accommodation|rent(?:al)? of (?:the |a )?bus|"
  r"hotel (?:rooms?|costs)|bus rental|venue rental|transportation expenses|"
  r"hotel accommodations|performance fees"),
 ("animal_care_or_treatment_expense",
  r"animal shelter|animal sanctuary|veterinary treatment|vet bills?|"
  r"animal (?:rescue|rehabilitation)|rescue (?:a|our|my) (?:dog|cat|horse|puppy|kitten)|"
  r"(?:dog|cat|horse|puppy|kitten) needs (?:surgery|treatment|medical care)",
  r"vet bills?|veterinary (?:bills|surgery|expenses|costs|care)|"
  r"animal feed|food and veterinary care|spay and neuter|"
  r"medical treatment|cost of (?:the )?surgery|medication for"),
 ("physical_art_exhibition_expense",
  r"art exhibition|solo exhibition|gallery exhibition|photography exhibition|"
  r"public art (?:installation|exhibition)|exhibition of (?:my|our) (?:art|photos|paintings)|"
  r"public mural|community mural",
  r"gallery rent|renting (?:the|a) gallery|printing and framing|"
  r"costs of (?:the )?(?:frames|paint|installation|prints)|"
  r"canvas and paint|framing (?:the|our|my) (?:photos|prints|art)|"
  r"rental of (?:the|a) gallery|exhibition lighting|print and frame"),
 ("documentary_production_expense",
  r"documentary (?:film|about|project|feature)|short documentary|"
  r"independent documentary|documentary production|feature.length documentary",
  r"festival (?:submissions?|entry) fees|"
  r"(?:camera|equipment|lighting) rental|"
  r"license (?:archival footage|the music)|"
  r"pay (?:our|the) (?:editor|camera crew|film crew|sound mixer)|"
  r"rights to archival footage|subtitl\w* costs|travel for filming|"
  r"documentary post.production|color grading costs"),
]
USE=[(label,words(obj),words(cost)) for label,obj,cost in COST_TERMS]


def expense(row):
    title,pitch,story=map(norm,(row["title"],row["blurb"],row["story"]))
    joined=" ".join((title,pitch,story," ".join(row["rewards"])))
    if len(story)<280 or PROTECTED.search(joined):
        return None
    target=title+" "+pitch+" "+story[:450]
    examples=[]
    for rule,subject,cost in USE:
        obj=subject.search(target)
        if not obj:
            continue
        for anchor in FUNDING.finditer(story):
            clause=story[anchor.start():anchor.end()+190]
            match=cost.search(clause)
            if match:
                examples.append({"rule":"creator_explicit_cost_"+rule,"verdict":"excluded",
                                 "scope_evidence":{"stated_project":obj.group(),"cost_category":match.group(),
                                                   "budget_clause":clause[:220]}})
                break
    return examples[0] if len(examples)==1 else None
