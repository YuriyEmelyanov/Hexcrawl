"""Recognize original, positively evidenced independent print or non-interactive media."""
import re
from review_genre_specific_deliverables import clean
from review_direct_software_execution import HOLD, rx
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE

GUARD=rx(r"\b(?:role[ -]?play\w*|rpg|game(?:s|play)?|gaming|cartograph\w*|"
         r"maps?|companion sourcebook|interactive|gamebook|atlas|puzzles?|worldbuilding|"
         r"choose your own|scenario generator|expansion rules|choose from|alternate endings|"
         r"adapt(?:s|ing|ation|ed) (?:of |from )?(?:a|our|my|the)|"
         r"folk horror role playing|foreword to the game|campaign setting)\b")
BOOK=rx(r"\b(?:novels?|novellas?|this book|my book|our book|a book|the book|"
        r"first book|second book|children[’']s book|picture book|memoirs?|"
        r"autobiograph\w*|biograph\w*|e[ -]?books?|illustrated book|poetry book|"
        r"coffee[ -]table book|board book|hardbacks?|paperbacks?|chapbooks?|"
        r"prose collection|comic books?|graphic novels?)\b")
AUTHOR=rx(r"\b(?:I (?:write|wrote|am writing|have written)|"
          r"we (?:wrote|are writing|wrote and illustrated|have written)|"
          r"writ(?:e|ing) (?:a|an|my|our|the|this) (?:\w+[ -]){0,3}(?:book|work of fiction|novel|memoir|poem)|"
          r"written (?:and illustrated )?by|co[ -]writ\w*|"
          r"illustrated (?:and written )?by|chapter\s+(?:one|two|three|\d+)|"
          r"pages? (?:of|long|in length)|publishing (?:my|our|the|this)|"
          r"original (?:fiction|prose|poetry)|poetry for|by the author|"
          r"new edition of (?:my|our|the)|release (?:my|our|the)|"
          r"(?:true|personal) story (?:of|about)|tells? the (?:real|true|personal) story|"
          r"print (?:the|my|our|this|an|in)|publish (?:the|my|our|this|an)|"
          r"based on (?:my|his|her|their) (?:own )?(?:life|memoir|autobiography)|"
          r"read[ -]aloud|bedtime story|for (?:young readers|early readers|kids|babies|toddlers)|"
          r"first[- ]person account|accounts of surviving|compil(?:ed|ing) (?:my|our|their)|"
          r"part of (?:a|the|our) (?:series|collection of (?:poems|stories))|"
          r"stories (?:and poems|for children)|rhym\w* (?:picture|poetry|tale)|"
          r"translation of|translated (?:from|into))\b")
VIDEO=rx(r"\b(?:short (?:movie|film)|feature film|independent film|"
         r"web series|webseries|webisodes?|video series|documentary|"
         r"film adaptation|tv pilot|filmed interviews?|video essays?|"
         r"live broadcast|television series|animated short)\b")
VIDEO_SPEC=rx(r"\b(?:audiences?|film festival|shooting|actors?|"
              r"screenplay|producer|directed by|performers?|cast|"
              r"starring|portrayed by|editing|camera|footage|"
              r"episod(?:e|es|ic)|story arc|first season|second season|"
              r"short film|non[ -]?fiction|cinema|perform(ed|ing) by|"
              r"document(?:s|ing) (?:the|how|life|a)|television|"
              r"(?:see|watch) (?:the|it|us|our)|available on YouTube)\b")
TV=rx(r"\b(?:adult (?:content|film)|nsfw|reward tiers? separate|comic (?:included|extra))\b")


def rule(title,pitch,category):
    title,pitch=clean(title),clean(pitch)
    combined=title+" "+pitch
    if len(pitch)<33 or any(pattern.search(combined) for pattern in (HOLD,MIXED_BUNDLE,CORE,GUARD,TV)):
        return None,None
    if category.startswith(("publishing/","comics/","art/illustration")):
        format=BOOK.search(pitch) or BOOK.search(title)
        signal=AUTHOR.search(pitch)
        if format and signal and (format.group().lower() not in signal.group().lower()):
            return "E:creator_original_authored_publication",f"{format.group()} | {signal.group()}"
    if category.startswith(("film & video/","journalism/video","art/performance art")):
        format=VIDEO.search(pitch) or VIDEO.search(title)
        signal=VIDEO_SPEC.search(pitch)
        if format and signal and (format.group().lower() not in signal.group().lower()):
            return "E:creator_original_noninteractive_media",f"{format.group()} | {signal.group()}"
    return None,None
