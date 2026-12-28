"""Recognize a complete named artifact or live admission in original rewards."""
import re
from original_deliverables import HOLD, clean, excerpt, pattern

FORMS=[
    ("linear_reading_publication",
     r"books?|novels?|memoirs?|graphic novel|poetry|illustrated (?:stories|edition)|self.help guide|cookbook",
     r"(?:signed|unsigned|autographed|digital|printed|paperback|hardback|hardcover) (?:physical )?(?:copies|copy|edition|version|book|novel|memoir|poetry collection)|"
     r"hardcover(?: copy)?|hardback(?: copy)?|paperback(?: copy)?"),
    ("linear_music_recording",
     r"albums?|eps?|records?|recording|songs|studio|musical project|music releases?",
     r"(?:digital|signed|unsigned|autographed|vinyl|CD|mp3) (?:copies|copy|edition|version|album|download|record)|"
     r"vinyl (?:lp|record|pressing)|signed CD|digital download of (?:the |our |my )?(?:album|ep|record)"),
    ("linear_film_production",
     r"films?|documentary|screenplay|short film|feature|short movie|movie|film festival",
     r"(?:signed|autographed|digital|screening|streaming|HD|DVD|Blu[ -]Ray|DVD[ -]R) (?:copies|copy|edition|version|film|download|stream)|"
     r"dvd|blu[ -]ray|screening (?:tickets?|admission)"),
    ("standalone_live_performance",
     r"theatre|theater|dance performance|dance project|playwright|play by|choreography|"
     r"live (?:show|performance|concert)|public performance|open[ -]air concert",
     r"(?:admission|tickets?|reserved seating) (?:to|for) (?:the |our |a )?(?:performance|play|show|concert|recital)|"
     r"(?:watch|attend|see) (?:the |our )?(?:show|rehearsal|play|performance)"),
    ("single_named_print_or_craft",
     r"(?:wall art|portrait|artwork|photographic|drawing|photograph|print series|painting series)",
     r"(?:signed|framed|professional|unframed|gicl[eé]e|archival) (?:art |photo |photographic )?prints?|"
     r"limited.edition (?:art |photo |photographic )?prints?")
]
RULES=tuple((name,pattern(kind),pattern(reward)) for name,kind,reward in FORMS)
EXTRA=pattern(r"(?:rules|games|map) (?:companion|bundle|included)|chapter unlocks?|"
              r"rulebooks?|modules?|creator toolkit|generator toolkit|companion game|"
              r"cross.media project|bonus (?:game|map|book of|miniature)|visual novels?|"
              r"dating sim|digital copy of (?:the )?game|gameplay|game developer|"
              r"playable (?:demo|prototype)|game engine")
STOP={"a","about","an","and","by","edition","for","from","in","of","on","original","the","this","to","with","volume"}
ACTION=pattern(
    r"we (?:aim|plan|want|hope|need|intend|are raising|get|are working) (?:for|to|on)|"
    r"i (?:want|need|hope|plan|intend|am raising) (?:for|to|on)|"
    r"funds? (?:will|goes?|for)|(?:the |our )?(?:campaign|project) (?:aims?|purpose|finances|goal|goal is)|"
    r"this (?:campaign|kickstarter) (?:will|is for|is to|raises|aims)|"
    r"your support (?:will|pays for)|money raised (?:will|goes?|for)|"
    r"we are making|we are creating|i am making|i am writing|"
    r"i (?:wrote|composed|recorded|am recording)|this (?:is|will be) (?:a|an|the|my|our)"
)

def project_words(title):
    core=re.split(r"\s(?:[-–—:/|]|by)\s|:\s*",title,maxsplit=1,flags=re.I)[0].casefold()
    words=re.findall(r"[a-z0-9][a-z0-9'’]+",core)
    while words and words[0] in STOP:
        words.pop(0)
    while words and words[-1] in STOP:
        words.pop()
    if not 2<=len(words)<=12 or not any(len(w)>=4 and w not in STOP for w in words):
        return None
    return words


def full_delivery_verdict(row):
    title,pitch,story=map(clean,(row["title"],row["blurb"],row["story"]))
    rewards=[clean(r) for r in row["rewards"] if len(r)>=20]
    words=project_words(title)
    if not words or not rewards or len(story)<100:
        return None
    phrase=pattern(r"[\s'’\-–—]+".join(re.escape(word) for word in words))
    content=" ".join((title,pitch,story,*rewards))
    if HOLD.search(content) or EXTRA.search(content):
        return None
    intro=f"{title} {pitch} {story[:850]}"
    checks=[]
    for rule,form,delivery in RULES:
        main=form.search(intro)
        if not main:
            continue
        selected=next((m for reward in rewards
                       if phrase.search(reward)
                       and (m:=delivery.search(reward))),None)
        if selected and (form.search(pitch) or ACTION.search(story[:3500])):
            checks.append((rule,main,selected))
    if len(checks)!=1:
        return None
    rule,main,selected=checks[0]
    safe={k:v for k,v in row.items() if k not in {"blurb","story","rewards"}}
    return {**safe,"status":"excluded_verified_original_funded_offer",
            "rule":"named_delivery_"+rule,"offer_evidence":excerpt(main,4),
            "reward_evidence":excerpt(selected,5)}
