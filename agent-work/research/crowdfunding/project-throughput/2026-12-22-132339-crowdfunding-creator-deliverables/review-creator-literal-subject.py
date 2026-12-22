"""Recognize original publishing, physical performance or videogame projects with concrete content."""
import re

from review_genre_specific_deliverables import clean
from review_csv import MIXED_BUNDLE
from review_creator_specific_public_deliverables import HELD,rx
from review_direct_software_execution import HOLD

BOOK=rx(r"\b(?:cookbooks?|memoirs?|novel(?:la)?s?|poetry books?|"
        r"poetry collections?|biograph\w*|e[ -]?books?|paperbacks?|hardcovers?|"
        r"photographic books?|photo[ -]?books?|picture books?|"
        r"printed books?|books?(?: about| of| for| on| that| to)?|"
        r"nonfiction|non-fiction|documentary|monograph|textbook|"
        r"workbook|instructional guide|guide to|guidebook|"
        r"comic strips?|graphic novels?|comic books?)\b")
SUBJECT=rx(r"\b(?:cancer (?:patients|survivors|treatment|diagnos\w*)|"
           r"my (?:childhood|upbringing|diagnosis|grandmother|mother's life|"
           r"father's life|grandfather|work as a|lived experience|family history)|"
           r"(?:lives|careers) of (?:women|teachers|actresses|artists|musicians|nurses|farmers)|"
           r"(?:personal |true )?(?:story|stories|account) (?:about|of) (?:my|our)\b|"
           r"based on (?:real[ -]life|true (?:story|stories|events)|my own experience)|"
           r"cop(?:e|es|ing) with (?:loss|depression|grief|infertility|anxiety|a serious illness)|"
           r"history of (?:a |the )?(?:recorded music|jazz|public transit|railroad|"
           r"baseball|women's rights|aviation|railway|football|the Olympics|"
           r"my (?:family|parents)|science|fashion|family|town|community|church)|"
           r"public transit|rail transport|metro stations|subway stations|"
           r"wedding photography|short essays on|portraits of local|"
           r"buying (?:a |your first )?(?:house|home|property)|"
           r"raising (?:children|a child|kid\w*|toddlers?|goats?|chickens?)|"
           r"(?:as a|teacher|school) (?:teacher|principal|counselor)|"
           r"teaching children to (?:read|write|speak)|"
           r"recipe\w* for|recipes (?:and|in|from|of)|"
           r"cooking (?:at home|vegetarian|for children)|"
           r"dairy[- ]free recipes?|cooking healthy|recipe collection|"
           r"beginners?'? guide to (?:knitting|woodworking|sewing|photography|gardening)|"
           r"organic garden(?:ing)?|growing (?:tomatoes|vegetables|herbs)|"
           r"woodworking projects|knitting patterns?|beginner sewers?|"
           r"wildlife photography|bird watching|bird[ -]watching|"
           r"financial literacy|personal finance|benefits of meditation|"
           r"meditation (?:exercises|practice|techniques)|"
           r"(?:clinical|personal) psychology|job search techniques|"
           r"modern medicine|academic research|scientific (?:research|principles)|"
           r"learning (?:to read|a new language|English)|"
           r"real case studies|interviews with (?:artists|workers|politicians|scientists|nurses)|"
           r"patients and families|teaching resources|college admissions|"
           r"self[ -]help|published journal|short stor(?:y|ies) by|"
           r"illustrated (?:history|biography)|"
           r"compiled poems|collection of (?:my )?poems|personal essay\w*|"
           r"essays on (?:history|journalism|architecture|education))\b")
LITERARY=rx(r"\b(?:rhym\w* (?:story|tale)|"
            r"young adult fiction|literary fiction|"
            r"children[’']s (?:historical fiction|picture book)|"
            r"romance fiction|urban fiction|historical fiction|"
            r"short stories and poems|anthology of short stories|"
            r"collection of short stories|chapters in|book of essays|"
            r"fictional short story|short fiction|poetry chapbook|"
            r"poems (?:and essays|and prose|I wrote|from my)|"
            r"independent literary journal|"
            r"crime thriller|psychological thriller|family biography|"
            r"family saga|reading aloud|bedtime stories|"
            r"heartbreaking (?:novel|memoir)|children's literacy)\b")
STAGE=rx(r"\b(?:a (?:new |stage |one[ -]act |two[ -]act |short )?play|"
         r"staged reading|new musical|theatre production|theater production|"
         r"fringe (?:show|performance|festival)|fully staged concert|"
         r"professional dancers|modern dance|dance show|"
         r"performing arts festival|live[ -]music festival|concert series)\b")
STAGE_FACT=rx(r"\b(?:premier\w*|staging|staged|playwright\w*|"
              r"performed|performer\w*|box office|crew|"
              r"musicians|storytelling on stage|cast|directed by|"
              r"choreograph\w*|funds for the theatre|theater rent\w*|"
              r"coming to Fringe|fringe nyc|FringeNYC|"
              r"venue|the theatre|the theater|rehears\w*|"
              r"on (?:stage|tour)|tickets?|for (?:our |a |live |the )?audiences?|"
              r"about|dramati\w*)\b")
DIGITAL=rx(r"\b(?:[23][ -]?d(?:imensional)? (?:action |adventure |side[- ]scrolling |"
           r"puzzle |arcade |puzzle/adventure )?(?:platformers?|shooters?|video games?)|"
           r"side[- ]scrolling (?:action |adventure )?(?:platformer|shooter|video game)|"
           r"first[ -]person (?:multiplayer |horror |space )?(?:shooter|video game)|"
           r"third[ -]person (?:action |racing |arcade )?(?:video game|shooter)|"
           r"multiplayer online battle arenas?|point[ -]and[ -]click adventure game|"
           r"pixel[ -]art (?:2D |adventure |puzzle )?(?:videogame|platformer)|"
           r"video[ -]game (?:for computers|prototype|development)|"
           r"(?:virtual reality|VR) (?:arcade|video game|shooter|platformer))\b")


def review(title,pitch,category):
    title,pitch=clean(title),clean(pitch)
    combined=title+" "+pitch
    if len(pitch)<37 or MIXED_BUNDLE.search(combined) or HOLD.search(combined):
        return None,None
    if re.search(r"\b(?:based on (?:the |our )?(?:book|old product)|"
                 r"publisher tie[ -]in|interactive (?:book|narrative)|"
                 r"theme (?:of |for )?(?:a |the )?(?:RPG|tabletop)|"
                 r"comes with an expansion|as an extra|old[ -]school roleplay)\b",combined,re.I):
        return None,None
    if (category.startswith(("publishing/","comics/","art/illustration")) and
            not HELD.search(combined)):
        book=BOOK.search(pitch) or BOOK.search(title)
        fact=SUBJECT.search(pitch) or LITERARY.search(pitch)
        if book and fact and book.group().lower()!=fact.group().lower():
            return "E:creator_literary_form_and_concrete_subject",f"{book.group()} | {fact.group()}"
    if category.startswith(("theater/","dance/","art/performance art")) and not HELD.search(combined):
        stage=STAGE.search(pitch)
        fact=STAGE_FACT.search(pitch)
        if stage and fact:
            return "E:creator_identifiable_live_stage_production",f"{stage.group()} | {fact.group()}"
    if category in ("games/video games","games/mobile games","technology/apps"):
        if (form:=DIGITAL.search(pitch)) and re.search(r"\b(?:game|experience|develop|players?|"
                                    r"levels?|graphics|animation|build|shoot|jump|action|adventure)\b",pitch,re.I):
            return "E:creator_identifiable_digital_game_form",form.group()
    return None,None
