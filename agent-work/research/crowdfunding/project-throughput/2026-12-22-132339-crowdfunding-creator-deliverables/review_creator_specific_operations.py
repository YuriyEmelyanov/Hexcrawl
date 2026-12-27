"""Recognize original proposals positively describing a non-game real-world operation."""
from review_genre_specific_deliverables import clean
from review_csv import MIXED_BUNDLE
from review_creator_specific_public_deliverables import HELD,rx


DEVICE=rx(r"\b(?:apps?|website[s]?|web (?:site|platform|service)|mobile (?:service|site|tool|"
          r"application)|applications?|browser (?:plugin|add[ -]on|extension)|"
          r"software|technology|hardware|services?|social network|"
          r"online (?:place|tool|marketplace|directory|platform|portal|service|store)|"
          r"toolkit|sensor|platform|program|data (?:service|platform)|"
          r"alert service|cloud (?:system|service)|computer program|internet (?:service|platform))\b")
MODE=rx(r"\b(?:users? can|on your (?:phone|mobile|smartphone|computer)|"
        r"for your (?:iPhone|phone|business|practice|school|household)|"
        r"smartphone|computer|phone|tablets?|smart devices|"
        r"online|the web|there is an app for|app store|"
        r"marketplace|browser|voice control|alerts|"
        r"account|social networking|community|multilingual|"
        r"sharing platform|can use|lets you|"
        r"hear|upload|download|Android|iOS|"
        r"payments?|appointments?|memberships?|"
        r"web server|an interface|push notification|"
        r"(?:user|member) profile|user accounts?|form submission|"
        r"website|app|application|email|tasks?|customers?|"
        r"search for|data (?:entry|collection|transmission)|"
        r"wireless|crowd[ -]source\w*|button|real[ -]time)\b")
ACTION=rx(r"\b(?:find|book|search for|connect with|order|buy|sell|track|report|record|share|"
          r"locate|edit|organize|join|print|show|manage|compare|apply for|send|reserve|"
          r"learn about|collect|learn|monitor|control|upload|plan|deliver|deliveries of|"
          r"rent|rent out|hire|list|schedule|check|view|post|"
          r"discover|submit|minimize|update|store|save|send|receive|point\w* to|"
          r"capture|create|teach|restore|recover|generate|recruit|speak|"
          r"match|connect|organise|host|access|recycle)\w*\b")
DOMAINS=(
  ("real_world_venues_or_transport",rx(
    r"\b(?:parking (?:space|places?|lot|permits?|garage)|"
    r"your car|your vehicle|book a flight|boarding passes?|"
    r"public transport\w*|truck drivers?|train arrivals?|"
    r"daily commute\w*|traffic (?:jams|alerts|conditions)|"
    r"flight status|local events|live music events?|"
    r"real[ -]world trip|airport shuttle|"
    r"rideshares?|share a ride|rides from|carpool\w*|"
    r"bike sharing|tickets? (?:to concerts|for concerts|for sporting events)|"
    r"concert tickets|hotel room\w*|car maintenance work|"
    r"vehicle registrations?|restaurant reservations?|"
    r"bike repair shops?|car rentals?|travel agents?|hotels? near you|"
    r"plumbers? near you|guest bookings?|vacation rentals?|"
    r"restaurant menus?)\b")),
  ("non_game_workflow_or_civic_activity",rx(
    r"\b(?:tasks at work|upcoming appointments|sales receipts?|"
    r"local (?:tradespeople|small business\w*|service providers?)|"
    r"art portfolios?|photography clients?|"
    r"design portfolios?|local charities|volunteer\w* near you|"
    r"donations? to charit\w*|hiring managers?|"
    r"job applicants?|local employers?|job applications?|"
    r"new job|more customers|online invoices?|business expenses?|"
    r"inventory of (?:items|products|supplies)|"
    r"onboarding new employees|export your contacts|"
    r"business networking|website for my company|"
    r"local community service|"
    r"your (?:students?|classmates?|employees|colleagues|residents)|"
    r"language teachers?|tutoring sessions?|"
    r"video tutoring|educational institutions|school supplies|"
    r"local libraries|local entrepreneurs|business licenses?|"
    r"public works department|city council members?|"
    r"emergency services|public safety notifications?|track construction|"
    r"electricity bills?|bookkeeping journals?|safeguard pets?|"
    r"lost (?:pet|dog|cat)|local shopping|your family photos)\b")),
  ("personal_practical_activity",rx(
    r"\b(?:actual medical|appointments with doctors|physical exercise|"
    r"fitness instructors?|family doctors?|pediatricians?|"
    r"weight training routines?|food allergies|"
    r"your doctor|your prescriptions?|doctor's prescriptions|"
    r"asthma symptoms|asthma attacks|caloric intake|"
    r"daily calorie consumption|meal planning|your favorite recipes|"
    r"home (?:water usage|electricity consumption|power consumption)|"
    r"plant (?:growth|watering|health)|grow your (?:plants|own vegetables)|"
    r"sprinkler system\w*|physical therapy|actual journaling|"
    r"recycling bins?|grocery deliveries?|grocery lists?|"
    r"fresh groceries|ingredients at home|cooking instructions|"
    r"coupon codes|discounts? on groceries|medication (?:schedule|reminders?)|"
    r"your daily medication|shoe sizes?|childcare (?:services|providers)|"
    r"babysit\w*|local daycare|date night plans|dating profiles?|"
    r"guitar practice|practice playing piano|wedding (?:guest list|venues|planners?)|"
    r"your (?:hairdresser|hair stylist|dentist)|hair salon appointments?|"
    r"create a resumé|upload your resume|maintain your garden|"
    r"food waste|public utilities|professional tutors?)\b"))
)


def on_offer_sentence(pitch,domain):
    for sent in rx(r"(?<=[?!\.])\s+|\n").split(pitch):
        for verb in ACTION.finditer(sent):
            match=domain.search(sent,verb.end(),min(len(sent),verb.end()+72))
            if match:
                return verb.group(),match.group()
    return None


def review(title,pitch,category=None):
    title,pitch=clean(title),clean(pitch)
    combined=title+" "+pitch
    if len(pitch)<36 or HELD.search(combined) or MIXED_BUNDLE.search(combined):
        return None,None
    format=DEVICE.search(pitch) or DEVICE.search(title)
    if not format or not MODE.search(pitch):
        return None,None
    if rx(r"\b(?:learn to make|tutorial on making|also teach|accompanying printed|"
          r"helps teachers designing their own|our third[ -]party product|"
          r"donate on our website|find out more|tell us what you think)\b").search(pitch):
        return None,None
    for name,domain in DOMAINS:
        if result:=on_offer_sentence(pitch,domain):
            return "E:creator_operations_"+name,f"{format.group()} | {result[0]} {result[1]}"
    return None,None
