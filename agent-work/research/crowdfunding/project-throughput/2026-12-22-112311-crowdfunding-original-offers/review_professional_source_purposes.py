"""Specific original consumer and practical software applications verified by creator wording."""
import re
from review_genre_specific_deliverables import clean, TABLETOP, RPG, NON_DELIVERABLE
from review_csv import MIXED_BUNDLE

def rx(x):
    return re.compile(x, re.I)

FORMAT=rx(r"\b(?:app(?:lication)?s?|sites?|website[s]?|web site|browser|platform|service|"
          r"software|hardware|kit|system|device|machine|"
          r"sensor|network|tool|portal|online|"
          r"business|wearable|prototype|technology|product|"
          r"charger|case|sensor|adapter|monitor|controller|circuit|"
          r"marketplace|store|channel|company|algorithm|instrument|"
          r"Bluetooth|USB|wireless|electronic|MVP|dashboard)\b")
GAME_USE=rx(r"\b(?:gamifi\w*|games?|gaming|mission generator|quest generator|"
            r"world generator|digital settings?|interactive stor\w*|"
            r"simulation for game|"
            r"fictional worlds?|board game convention|game studio)\b")
CONTEMP = (
 ("accounting_and_workflow",
  rx(r"\b(?:create invoices?|send invoices?|issue invoices?|"
     r"track invoices?|manage invoices?|cash flow management|"
     r"invoice processing|expense (?:reports?|tracking|management)|"
     r"track business expenses|bookkeeping|accounting (?:tool|software|service|system)|"
     r"hotel (?:bookings?|reservations?)|staffing agency|"
     r"employee (?:scheduling|onboarding|management|attendance)|"
     r"schedule (?:employees|shifts|appointments)|automated payroll|"
     r"portfolio management for investments|construction site management|"
     r"accounts receivable|manage (?:contracts|subcontractors|vendor payments?)|"
     r"manage inventory|point of sale|project management for "
     r"(?:construction|marketing|small businesses)|"
     r"time sheets|business expenses|charity fundraising platform)\b")),
 ("professional_experiences",
  rx(r"\b(?:booking (?:photographers|babysitters|flights|salon visits|"
     r"hotel rooms|gardeners|concerts)|find (?:doctors?|photographers|"
     r"licensed contractors|babysitters|stylist\w*|flights|plumbers|"
     r"hairdressers|"
     r"potential employers|employment|professional services)|"
     r"online support for (?:parents|students|teachers|terminally ill patients)|"
     r"job postings|post job vacancies|"
     r"apply for jobs|professional networking|"
     r"match (?:freelancers|caregivers|employers|volunteers)|"
     r"manage real estate|real estate listings|"
     r"website for (?:lawyers|nurses|teachers|bookkeepers|licensed realtors|"
     r"plumbers|local musicians|prospective students)|"
     r"online directory of (?:schools|doctors|childcare|employers)|"
     r"school communications|schedule lessons|"
     r"apply for grants|research (?:public records|grant funding)|"
     r"construction management|manage (?:a |an )?(?:restaurant|hotel))\b")),
 ("real_mobility_and_delivery",
  rx(r"\b(?:track (?:trains|flights|bus arrivals|bus routes|delivery vehicles?|"
     r"shipping container[s]?|public transit)|"
     r"food delivery|deliver (?:groceries|medication|prescriptions|meals|takeout)|"
     r"order (?:food|takeout|dinner|takeaways?|lunch|"
     r"food delivery|meals) (?:online|from|directly)|"
     r"track (?:a |your )?parcels?|"
     r"find a (?:parking spot|charging station|car parking space)|"
     r"real[ -]time parking|vehicle maintenance records?|"
     r"find (?:rideshare|vehicle parking)|"
     r"airport pickup|car[ -]?pooling|bus timetables|"
     r"package tracking|railway timetable|ride sharing app|"
     r"cycling route planner|plan (?:a |your )?(?:train|bus) travel|"
     r"gps tracking for (?:vehicles|cars|pets))\b")),
 ("health_communication_and_activity",
  rx(r"\b(?:monitor (?:your )?(?:heart rate|blood pressure|"
     r"glucose levels?|sleep cycle|fitness metrics)|"
     r"tracking (?:your )?(?:ovulation|medication|symptoms|"
     r"heart rate|blood glucose|physical activity)|"
     r"medication reminders?|connect patients with (?:physicians|doctors|nurses)|"
     r"make (?:dentist|doctor|medical) appointments?|"
     r"book a (?:doctor|medical) appointment|"
     r"manage (?:a |your )?(?:medical records|health records|doctor appointments)|"
     r"track (?:daily |your )?(?:workouts|blood sugar|heartbeat|"
     r"sleep patterns|health data|fitness data|symptoms|blood pressure)|"
     r"share (?:your )?(?:workout routines|diet plans|"
     r"fitness routines|exercise plans)|pedometer|"
     r"exercise tracker|nutrition tracker|calorie counter|"
     r"patient records|medical appointment booking|"
     r"schedule appointments with (?:your )?doctor|"
     r"consult a physician online)\b")),
 ("consumer_audio_and_photography",
  rx(r"\b(?:share (?:your )?(?:family photos|wedding photos|"
     r"photographic portfolio|playlists)|"
     r"edit (?:your )?(?:photographs|video footage|"
     r"photos|camera images|recorded audio)|"
     r"photo storage|photo sharing|video editing tool|"
     r"camera stabilization|camera shutter|microphone recording|"
     r"audio recording (?:interface|and playback)|"
     r"wireless audio streaming|"
     r"listen to (?:your )?(?:music library|vinyl records|podcasts?|audio books)|"
     r"manual focus (?:ring|adapter)|studio microphone|"
     r"extract audio from video|music streaming service|"
     r"share music playlists|play (?:your )?(?:vinyl records|favorite songs)|"
     r"backup (?:your )?(?:photos|music library)|"
     r"add captions to (?:video|photos)|video subtitles|"
     r"headphone amplifier|travel tripod|photographic lighting)\b")),
 ("home_and_engineering",
  rx(r"\b(?:recharge (?:your )?(?:phone|smartphone|iphone|ipad|battery)|"
     r"phone (?:charger|charging|mount|holder)|"
     r"mount (?:your )?(?:phone|camera|gopro|tablet|bike light)|"
     r"power (?:your )?(?:lights?|appliances|raspberry pi|"
     r"electric motors|thermostat)|monitor (?:indoor |outdoor )?(?:"
     r"temperature|water level|water quality|air quality)|"
     r"control (?:your )?(?:thermostat|lights|garage door|sprinklers|"
     r"ceiling fan|window blinds|hvac system)|"
     r"soil moisture sensor|water filtration|"
     r"check tire pressure|portable (?:phone charger|battery charger)|"
     r"water leak detector|wireless (?:thermometer|temperature sensor)|"
     r"soldering station|charge (?:your )?(?:battery|iphone|ipad|smartphone)|"
     r"mobile phone stand|pet tracking collar|"
     r"smart light switch|usb wall charger|"
     r"home automation system|"
     r"illuminate (?:your |the )?(?:room|house|driveway|pathway)|"
     r"indoor gardening|irrigation controller)\b")),
 ("real_publication_and_media",
  rx(r"\b(?:complete (?:the |our |my )?(?:film|documentary|movie pilot)|"
     r"premiere (?:our |my |the )?(?:film|documentary|short film)|"
     r"submit (?:the |our |my )?(?:film|documentary) to festivals|"
     r"exhibit (?:our |my |the )?(?:oil paintings|photographs|artwork)|"
     r"help (?:fund|produce|finish|release|complete) (?:our |my |this |the )?"
     r"(?:feature|short film|new album|film|documentary|music video)|"
     r"for (?:post[ -]production|film festival registration|film editing)|"
     r"produce (?:a |our |my |this )?(?:documentary|album|music video|short film|"
     r"photo(?:graphy)? book)|"
     r"publish (?:a |an |our |my |the )?(?:book of poetry|photobook|"
     r"romance novel|cookbook|memoir|poetry collection)|"
     r"first print run (?:of |for )?(?:my |our |this )?(?:novel|"
     r"memoir|cookbook|graphic novel)|"
     r"film equipment rental|shoot our (?:film|music video)|"
     r"filming on location|rent (?:a |the )?(?:small theater|studio for recording))\b")),
)

def classify(title,blurb,story,category):
    title,blurb=clean(title),clean(blurb)
    if not category or len(blurb)<30:
        return None,None
    direct=title+" "+blurb
    full=direct+" "+clean(story or "")
    if any(p.search(direct) for p in (TABLETOP,RPG,NON_DELIVERABLE,MIXED_BUNDLE,GAME_USE)):
        return None,None
    if re.search(r"\b(?:also (?:include|fund|provide|make|deliver)|comes with|stretch goal|"
                 r"pledge includes|bonus)\b[^.!?]{0,62}\b(?:rpg|game|"
                 r"board game|miniatures|hexcrawl|hex map|card deck|map generator)\b",full,re.I):
        return None,None
    heads=re.split(r"\n+|(?<=[.!?])\s+", (story or "")[:5500])
    for name,p in CONTEMP:
        if name=="real_publication_and_media":
            if category not in ("Film & Video","Art","Photography","Theater","Publishing","Comics","Music","Dance","Journalism"):
                continue
        elif category not in ("Technology","Design","Journalism","Art","Music","Photography","Food"):
            continue
        versions=[("description",blurb),*[(f"story paragraph {i+1}",clean(cl)) for i,cl in enumerate(heads) if FORMAT.search(cl) and len(cl)<=650]]
        for label,s in versions:
            match=p.search(s)
            if not match:
                continue
            if label!="description" and not re.search(r"\b(?:our|we|the project|I|help|"
                                                       r"this|is a|will|can|"
                                                       r"enables?|allows?|designed|"
                                                       r"created|creat(?:e|ing)|developing)\b",s,re.I):
                continue
            value=FORMAT.search(s) or FORMAT.search(direct)
            if value and match.group() and not GAME_USE.search(s):
                return "E:creator_"+name, {
                    "evidence_segment":label,
                    "product":value.group(),
                    "purpose":match.group(),
                }
    return None,None
