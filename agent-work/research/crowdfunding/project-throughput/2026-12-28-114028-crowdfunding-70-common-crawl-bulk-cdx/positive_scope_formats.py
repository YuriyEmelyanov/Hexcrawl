"""Recognize original, non-game real outputs using production and backer delivery."""
import re
import unicodedata

def words(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)

def norm(text):
    return " ".join(unicodedata.normalize("NFKC",text).replace("’","'").split())

def independent(regex,text,first):
    return next((m for m in regex.finditer(text) if m.group().casefold() not in first.group().casefold()),None)

FAMILIES=(
 ("conventional_fixed_movie",
  r"documentary (?:film|series|feature)|short documentary|full.length documentary|feature documentary|"
  r"narrative film|feature length film|feature film|independent film|short film|"
  r"student film|directorial debut|stop.motion animation|video series|feature film production|motion picture",
  r"director|cinematograph\w*|script\w*|actors|screenplay|shot|film crew|"
  r"editing|color correction|sound mixing|shooting|post.production|filmmaker[s]?|location fees|"
  r"principal photography|casting|voice acting|storyboard|documentary production",
  r"digital download|download of (?:the|our) (?:film|movie)|dvd|"
  r"(?:copy|link) of (?:my|our|the) (?:film|movie)|film credits|"
  r"movie credits|behind the scenes|access to the film|cinema screenings?|screening tickets?|"
  r"(?:access|to attend) .{0,55}(?:screening|premiere)|festival submission|"
  r"digital stream|screener|recording gear|lighting rentals?|sound edit\w*",
  r"film|cinema|video|animation|art|dance|journalism|theater|photography|publishing"),
 ("recorded_original_music",
  r"record (?:our|their|a|an|my|the) (?:first |new |debut |next )?(?:album|ep|record)|"
  r"(?:recording|producing|releasing) (?:my|our|an?|this|the) (?:first |new |debut |next )?(?:ep|album|record)|"
  r"debut album|studio album|full.length album|new solo album|"
  r"recording sessions|mastering the album|live album|press (?:on |to )?vinyl|vinyl album",
  r"songwriting|drummer[s]?|guitar\w*|keys and|band members|"
  r"musicians?|music production|sound engineer|paid musicians|"
  r"mastering|audio mix|recording studios?|studio time|"
  r"original tracks?|recorded|voice|singer[s]?|mixing",
  r"vinyl|ccd|cd|full album|mp3|wav|digital download|"
  r"download.*album|album .{0,45}release|physical copies|"
  r"pay the musicians|paying .{0,45}(?:printing|studio|musicians)|"
  r"listening party|physical record|cover artwork|shipping|record pressing",
  r"music|performance|art|film|theater|radio|dance|publishing|design"),
 ("printed_linear_story_or_nonfiction",
  r"illustrated (?:storybook|children.s book|picture book|novel|"
  r"book of (?:poems|stories)|novella)|picture book|graphic memoir|poetry chapbook|"
  r"children.s book|literary collection|comic book series|comic series|"
  r"comic book|one.shot comic|nonfiction book|graphic novel|self.help book|"
  r"book of short stories|fantasy novel|fiction book|historic memoir|"
  r"new cookbook|photography book|illustrated (?:family|art) book|a book of photographs",
  r"manuscript|first chapter|full.color|panel[s]?|letters? by|"
  r"illustrat\w*|proofread\w*|written by|narrat\w*|recipe[s]?|"
  r"research and writing|writer[s]?|editor[s]?|"
  r"author[s]?|translation|reading|publish\w*|chapters?|"
  r"artist[s]?|artwork|collected stor\w*|comics|kid\w*",
  r"illustrations will|print run|first edition printing|hardcover|hardback|"
  r"paperback|softcover|signed .*copy|a printed copy|a physical copy|"
  r"copy of.*(?:book|novel|comic)|comic print\w*|edition .*pdf|"
  r"epub|mobi|printed cop\w*|distribution|printed edition|printing costs|"
  r"printing the book|publishing costs|print and distribute",
  r"publishing|comics|art|photography|journalism|design|film"),
 ("build_or_install_a_specific_public_space",
  r"coffee shop|community kitchen|recording studio|a new (?:library|school|"
  r"gym|workshop|shelter|community garden)|food truck|restaurant|tea house|"
  r"community theater|new bakery|sandwich shop|repair the roof|"
  r"kitchen upgrade|tool library|community market|animal shelter|"
  r"historical building|gallery space|dance studio|laboratory equipment|"
  r"schools? with|training facilities|yoga studio",
  r"busines\w*|venue|served|serving|client\w*|patients?|build\w*|"
  r"kitchen|space|lease|equipment|supplies|retail|catering|"
  r"farmer\w*|plumb\w*|foundations?|develop\w*|rent\w*|install\w*|"
  r"woodwork\w*|septic|storag\w*|roof|new chairs|shelv\w*|"
  r"cooler|taps",
  r"project budget|our budget|cost breakdown|rent|"
  r"catering|cups of coffee|food tasting|meal for|"
  r"annual membership|open to the public|classes?|workshop tickets?|"
  r"ticket sales|equipment purchases?|funds will .{0,60}(?:cover|pay|buy)|"
  r"(?:your|the) (?:contribution|funding|donation) .{0,60}(?:pay|cover|buy)|"
  r"the money .{0,45}(?:walls|floor|construction|purchase|buy)|"
  r"what the money will be used for",
  r"food|design|theater|technology|crafts|art|music|photography|publishing|journalism"),
 ("household_or_street_device_hardware",
  r"laser engrav\w*|brushless electric motor|motorcycle racks?|"
  r"trailer hitch|garden cultiva\w*|solar panel|solar lantern|"
  r"(?:wireless|portable) (?:speaker|charger|monitor|battery)|"
  r"solar charger|car battery charger|transcription recorder|"
  r"solid state recorder|automatic watch|consumer camera|"
  r"electric guitar|digital camera|precision tools?|folding bike|"
  r"electric bike|smart bike lights?|wireless earbuds?|"
  r"pen plotter|desktop (?:plotter|cutter|printer)|"
  r"3d pen|3d scanner|3d printer|3d print filament|3d printing filament|"
  r"mobile robot|robot kit|electronic robot|electric skateboard|"
  r"smart wallet|water cooler|portable battery pack|coffeemaker|"
  r"water purification|insulated bottle|physical keyboard|"
  r"automatic (?:soap|food) dispenser|electric (?:coffee grinder|kettle)",
  r"prototype|circuit|battery|manufactur\w*|gear\w*|"
  r"charger|microcontroller|wireless|carbon|titanium|alumin\w*|"
  r"stainless steel|glass|mount\w*|silicone|clamp\w*|"
  r"precision|electric|part[s]?|machin\w*|assembled|"
  r"lens|resolution|motor[s]?|transmiss\w*|"
  r"lightweight|durab\w*|living room|lithium|li-ion|sensor",
  r"unit[s]?|early bird|pre.order|"
  r"production tooling|production costs|pcb|manufacturing|"
  r"receive .{0,45}(?:equipment|device|unit|speaker|kit)|"
  r"comes with|retail\w*|receive|model [a-z]+|supply|"
  r"your own|shipp\w*|order|off the suggested|backer special",
  r"technology|design|crafts|photography|art|sports"),
 ("subscription_or_service_without_play",
  r"news website|daily newspaper|independent newspaper|"
  r"local (?:newsroom|newspaper)|news magazine|investigative journalis\w*|"
  r"job search app|expense app|expense tracker|budget planner app|"
  r"fitness tracking app|medical booking app|cooking instruction app|"
  r"local weather app|local advertising app|"
  r"mobile app for (?:parents|students|teachers|customers|"
  r"cooks|listeners|cyclists)|"
  r"(?:smartphone|mobile|online) application for (?:coach\w*|"
  r"students|teaching|legal|housing|physicians|mobile shopping)",
  r"journalists?|reporter[s]?|advertiser[s]?|"
  r"customer[s]?|search\w*|check\w*|"
  r"readers?|users?|payroll|tracking|daily|workflow|"
  r"upload\w*|download\w*|submitt\w*|"
  r"schools?|retail\w*|monitor\w*|patient\w*|"
  r"consult\w*|hourly|software developer[s]?|staff\w*",
  r"subscription|ios|android|hosting|server|technical maintenance|"
  r"registration|open to the public|download|get the app|"
  r"early access|limited access|sponsor|monthly|press|"
  r"support our newsroom|new reporting|hosting fees",
  r"technology|journalism|publishing|design|education|photography|food"),
)
RULES=[(label,words(obj),words(work),words(deliver),words(category)) for label,obj,work,deliver,category in FAMILIES]
STRONG_PROMISE=words(r"we (?:will|plan to|need to|are going to|hope to|intend to|are creating|are making)|"
                     r"i (?:will|plan to|want to|need to|am making|am creating)|"
                     r"the purpose of this campaign|the (?:project|goal) is to|the money will|"
                     r"raising (?:money|funds) to|we want to|we are building|"
                     r"we are making|our project is|we.ve been working|we.ve created|"
                     r"we intend|your support|our goal|support us|please help")
MEDIA_RISK=words(r"adapt\w* (?:the|a|our) game|"
                 r"based on (?:the|a|our) game|rpg\b|game designer|interactive role|"
                 r"creator of .{0,18}rpg|game setting|map making|party game|"
                 r"played as|virtual tabletop|game and book|film and game")

def match(row):
    title,pitch,story=map(norm,(row["title"],row["blurb"],row["story"]))
    if not story or MEDIA_RISK.search(" ".join((title,pitch,story[:5000]," ".join(row["rewards"])))):
        return None
    original_offer=f"{title} {pitch} {story[:1300]}"
    body=story[:12000]
    pledge=" ".join(norm(x) for x in row["rewards"])
    results=[]
    for rule,object_pattern,work,deliver,category in RULES:
        if not category.search(row.get("source_category") or ""):
            continue
        target=object_pattern.search(original_offer)
        if not target:
            continue
        if target.start()>len(title)+len(pitch)+2:
            clause=original_offer[max(0,target.start()-130):target.end()+135]
            if not STRONG_PROMISE.search(clause):
                continue
        activity=independent(work,body,target)
        reward=independent(deliver,pledge+" "+body,target)
        if activity and reward and reward.group().casefold()!=activity.group().casefold():
            results.append((rule,target.group(),activity.group(),reward.group()))
    if len(results)==1:
        rule,target,activity,reward=results[0]
        return {"rule":"funded_original_"+rule,"verdict":"excluded",
                "scope_evidence":{"offered_object":target,"production_detail":activity,"delivery_detail":reward}}
    return None
