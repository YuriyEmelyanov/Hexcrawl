"""Apply high-specificity rules for direct creator offers in saved Kickstarter pitches."""
import argparse
import importlib.util
from pathlib import Path
import re

script = Path(__file__).with_name("native-creator-purpose-rules.py")
spec = importlib.util.spec_from_file_location("native_offers",script)
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)

SPECIFIC = [
    (
        "art_display_or_physical_installation",
        ("art/","photography/","design/","crafts/","art"),
        r"\b(?:kinetic sculpture|public sculpture|light installation|art installation|mural painting|public mural|"
        r"gallery show|portrait exhibition|solo exhibition|sculpture park|public art project|art show|"
        r"burning man installation|bronze sculpture|paint(?:ed|ing) murals?|installation sculpture|"
        r"interactive light installation|large[ -]scale installation|exposition photo|exposition de peintures|exposición fotográfica)\b",
        r"\b(?:paint(?:ed|s|ing)|canvas|bronze|steel|alumin\w+|LEDs?|"
        r"street art|portrait[s]?|at the gallery|create the|weld\w*|"
        r"exhibit\w*|outdoor exhibit|community center|artists?|murals?|"
        r"commission\w*|display(?:ing|ed)|walls?|illuminat\w*|"
        r"community park|lights?|photographs?|ouvrir|atelier|vernissage|sculpt\w+|installation project|"
        r"workshops?|medias?|photos?|public space|galleries|cleanup|volunteers?)\b",
    ),
    (
        "ordinary_textile_or_craft_deliverable",
        ("fashion/","design/","crafts/","art/","technology/"),
        r"\b(?:printed shirts?|t[- ]shirts?|jackets?|hoodies?|sock[s]?|leggings|gilets?|"
        r"sun[ -]?shirts?|woven scarf|bandana[s]?|flannel shirt|shirt dress|running vest|"
        r"linen bags?|leather bags?|canvas bags?|grocery tote|tote bags?|"
        r"necklaces?|bracelets?|earring[s]?|brooch|jewelry collection|ceramic mugs?|clay mug|"
        r"hand[ -]puppets?|woolen beanie|reusable bag|embroidered patches?|embroidery hoops?|bow[ -]ties?|"
        r"artist apron|eyeglass frames?|bespoke hats?|laptop sleeve|silk tie|scarf|leather wallets?)\b",
        r"\b(?:dyed|tie.dye|hemp|textile|artisan\w*|weav\w+|wool|cotton|stitch\w*|"
        r"screen.print\w+|organic yarn|loops|sewing|handmade|handcraft\w*|solid brass|"
        r"embroid\w+|apparel|moisture[ -]wick\w*|biodegrad\w*|recycl\w+|"
        r"certified organic|natural fib\w+|fabric|cashmere|merino|tanned leather|leather|"
        r"sterling silver|glass bead[s]?|ceramic|soft enamel|hard enamel|lino[ -]print|"
        r"press[ -]print\w*|wooden|copper|gemstone[s]?|upcycl\w+|porcelain|"
        r"plated brass|UV print\w*|reusable|dyed fabric|hand.sew\w*|crocheted|knitted|clothing)\b",
    ),
    (
        "ordinary_food_and_beverage_recipe_or_product",
        ("food/","food","crafts/","design/"),
        r"\b(?:hot sauce|salsa verde|loaves? of bread|sourdough bread|"
        r"roasted coffee|coffee beans|kombucha|organic tea|"
        r"artisan cheese|craft beers?|brewery|tap room|distillery|cold brew|"
        r"nut butter|vegan chocolat\w+|organic chocolate|barbecue sauce|"
        r"butterscotch|dessert[s]?|salad dressing|fruit jam|home.brew|"
        r"spice blends?|cooking classes|new recipes|cookery classes|flower honey|"
        r"cupcakes?|pickled [a-z]+|craft chocolat\w+|"
        r"sugar.free (?:soda|juice)|dairy.free ice cream|vegan ice cream|protein smoothies|"
        r"apple cider|cider mill|food catering|cooking lessons|vegan bakery)\b",
        r"\b(?:brew(?:ing|ed|ers?)|ingredients?|flavou?rs?|"
        r"recipes?|menu[s]?|brewery|raw honey|vegans?|vegetari[ae]n\w*|roast(?:ed|ing)|"
        r"local market|recipes?|equipment|commercial kitchen|ferment\w+|kitchen|fresh fruit|"
        r"gluten[ -]free|barrels?|low[ -]sugar|sour[d]?ough|caramel|peppers?|organic|"
        r"drinks?|food|agriculture|edible|coffee|cooking|tast(?:ing|es|y)|local farmers?|"
        r"vinegar|independent stores?|flour|spices?|sugar|produce|premium beans|"
        r"dair\w+|free range|coffee shop|certifi\w+|bak(?:ing|ed|ery))\b",
    ),
    (
        "fixed_prose_edition_in_other_languages",
        ("publishing/","comics/","art/"),
        r"\b(?:libro infantil|cuentos para ni[ñn]os|libro de poes[ií]a|"
        r"libro de cuentos|libro ilustrado|novela hist[oó]rica|mi primer libro|"
        r"minha primeira novela|meu primeiro livro|livro de poesias?|"
        r"cole[cç][aã]o de contos|livre jeunesse|livre illustré|recueil de nouvelles|"
        r"recueil de po[èé]mes|premier roman|roman d[’']amour|livre de cuisine|"
        r"bildband|buchprojekt|kinderbuch|poesiebuch|fantasyroman|kriminalroman|"
        r"meine geschichte|illustriertes buch|libro per bambini|albo illustrato|autopubblicazione)\b",
        r"\b(?:escrib\w+|ilustra\w+|historia\w*|realidad|p[áa]ginas?|publica\w*|"
        r"história|contos?|poemas?|pr[ée]vend\w+|autopublica\w+|edici[oóoe]n|edita\w+|"
        r"écrit\w*|illustr\w+|dessin\w+|auteur\w*|lect\w+|roman|"
        r"publica\w+|ouvrag\w+|imprim\w+|impre\w+|pagin\w+|"
        r"lesen|auflage|geschichten?|druck\w*|bücher[n]?|m[äa]rchen|verlag|"
        r"autoren?|autor(?:a|es)?|stampa|sceneggiat\w+|fantasia|traduzioni)\b",
    ),
    (
        "camera_and_photo_tool_specific_hardware",
        ("photography/","technology/","design/","film & video/","art/"),
        r"\b(?:lightbox|ring light|film camera|digital camera|lens adapters?|color filters?|"
        r"camera rig|camera dolly|camera slider|gimbal|action cam|"
        r"video lights?|strobe light|portable tripod|camera straps?|underwater housing|"
        r"flash diffuser|macro lens|portrait lens|action camera mount|"
        r"reusable film|projection lens|photo booths?|wide[ -]angle lens|camera filter)\b",
        r"\b(?:lens(?:es)?|DSLR|cameras?|cameramen|adapter|zoom|focal|aperture|"
        r"lightweight|waterproof|underwater|shutter|manual focus|full[ -]frame|filter[s]?|"
        r"mount|handheld|photograph\w+|projector|\d+\s*(?:mm|fps|hours|W)|"
        r"cinematograph\w+|filmmaker[s]?|in low light|studio quality|"
        r"film negative|video capture|trigger|gimbal|battery(?: life)?|lighting)\b",
    ),
    (
        "sports_activity_or_purpose_built_sports_gear",
        ("design/","technology/","sport/","fashion/","food/","crafts/"),
        r"\b(?:basketball hoop|baseball glove|soccer training|rugby boots|soccer cleats|"
        r"indoor cycling|hiking poles?|cycling jerseys?|rock[ -]climbing harness|"
        r"running socks?|ski goggles|running shoes?|swim goggles|ski poles?|"
        r"climbing shoes?|bodyboard[s]?|surf[ -]?boards?|stand.up paddle board[s]?|"
        r"football camp|yoga (?:class|studio|mat)|fitness center|"
        r"fitness class\w*|boxing gloves|tennis racket|golf clubs?|golf tees?|"
        r"golf balls?|training bike|exercise bike|sporting goods)\b",
        r"\b(?:tennis|swimming|cycling|bicycle|riding|clubs?|skiing|mountain|"
        r"recycl\w*|gym|classes?|instructor[s]?|students?|athlete[s]?|"
        r"training|footwork|flexib\w*|dimensions?|lightweight|carry|"
        r"fiberglas[s]?|protect\w+|workout[s]?|coach\w*|team|sports|"
        r"grip[s]?|adjust\w+|organic fiber|competition|golfers?|course[s]?)\b",
    ),
    (
        "fixed_print_music_book_or_collected_sheet_music",
        ("publishing/","music/","art/","crafts/"),
        r"\b(?:sheet music|guitar tablature|songbook|orchestral score|print(?:ed)? score|"
        r"vocal score|music workbooks?|learner[’']?s workbook|piano method book|"
        r"piano music book|printable piano lesson|musical notation)\b",
        r"\b(?:scores?|printed|tablature|lessons?|chords?|piano|guitar|recordings?|"
        r"arrangements?|songs?|transcriptions?|beginner[s]?|musicians?|"
        r"composition[s]?|music theory|instruments?|notation|learning|pdf|print|"
        r"solo piano|play along|pages?|recorded|compos\w+|guitarists?)\b",
    ),
    (
        "fixed_character_collection_catalogue",
        ("publishing/","comics/","art/"),
        r"\b(?:artist monograph|fashion monograph|gallery book|photographic memoir|"
        r"exhibition catalogue|exhibition catalog|printmaking catalogue|printed art portfolio|"
        r"illustration anthology|collection of (?:paintings|etchings|photographs|portraits|graphic art)|"
        r"archival photo book|printed portfolio|travel photography book)\b",
        r"\b(?:editions?|artist[s]?|drawing[s]?|photograph\w+|original art|print\w+|"
        r"pages?|essays?|museum[s]?|gallery|gallerie[s]?|book[s]?|artworks?|"
        r"monochrome|portraits?|paper|handmade|paintings?|gallery show|travelog\w*|"
        r"autograph\w*|signed|image[s]?|biograph\w+|sketch)\b",
    ),
]

native.PATTERNS = [(name, prefixes, re.compile(medium,re.I), re.compile(extra,re.I))
    for name,prefixes,medium,extra in SPECIFIC]

if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cache",type=Path)
    cli.add_argument("decided_ids",type=Path)
    cli.add_argument("output",type=Path)
    native.execute(cli.parse_args())
