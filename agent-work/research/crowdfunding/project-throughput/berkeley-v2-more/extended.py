"""Review only pending Kickstarter IDs using affirmative product evidence."""
import re
from review import KS, PROTECT, TO_STRONG, PHYSICAL_GAME, REJECT, tidy

RG = re.compile(r"""(?ix)\b(?:hex(?:[\s-]*(?:crawl\w*|map\w*|grid\w*|agon\w*|tiles?))|point[\s-]*crawl\w*|regional\s+maps?|west[\s-]*march\w*|table[\s-]*top|ttrpg|(?:d\s*&\s*d)|dnd|d20|rollenspiel|juegos?\s+de\s+rol|jeu[x]?\s+de\s+r[oô]le|game\s+master|dungeon\s+master|campaign\s+setting|miniatures?|dice|(?:map|encounter)\s+(?:pack|generator)|rpg\s+(?:zine|supplement)|osr|zine|sourcebook|playing\s+system|pen\s*(?:and|&)\s*paper|role[\s-]*playing\s+game)\b|[гх]екс|настольн|桌上角色扮演|テーブルトーク""")
FAMILIES = {
 'film & video':('film',r'\b(?:films?|filmmak\w*|movie\w*|documentar\w*|web[\s-]*series|screenplay|short\s+film|feature[\s-]*length|cinema\w*|film\s+festival|pilot\s+episode|film\s+production|animated\s+(?:short|movie|series)|stop[\s-]*motion)\b'),
 'music':('music',r'\b(?:albums?|record\w*|instrumental|music(?:al|ian|ians)?|ensemble|symphony|hip[\s-]*hop|metal\s+band|choir|hymns?|soundtrack|ukulele|touring|percussion|vocals?|singles?|sonata|studio\s+session|mastering|guitar)\b'),
 'food':('food',r'\b(?:products?\s+for\s+(?:cooking|baking)|edible|flavou?r|drinks?|eat\w*|kitchen|bottles?|pastry|lunch|farmers?\s+market|produce|desserts?|plant\s*based|sugar|fruit|vegan|chef|biscuits?)\b'),
 'fashion':('wearable',r'\b(?:garments?|tailor\w*|wardrobe|textile\w*|cotton|lingerie|leather|stitch\w*|linen|milliner\w*|belts?|towels?|fashion\s+(?:line|label)|menswear|womenswear|sunglasses|boot\w*|cosmetics|accessor\w*|sew\w*|skincare|denim|suit\w*|make[\s-]*up)\b'),
 'design':('physical-design',r'\b(?:furniture|folding\s+chair|sofa|tables?|luggage|leather\s+(?:bag|case)|phone\s+case|fit\s+(?:your\s+)?(?:iphone|ipad)|mat(?:tress)?\s+for\s+yoga|home\s+decor|modular\s+shelv\w*|bicycle|bike\s+rack|bags?|zipper\w*|safety\s+razor|camping\s+tent|knife\s+for\s+the\s+kitchen|carry\s+your\s+(?:keys|phone)|electric\s+scooter|ergonomic\s+(?:desk|seat|chair|handle)|charger|power\s+bank|teeth|knife\s+sharpening)\b'),
 'technology':('specific-device',r'\b(?:bluetooth|wireless\s+(?:speakers?|charging|charger)|microcontroll\w*|IoT|GPS\s+track\w*|battery|solar\s+charg\w*|USB|power\s+bank|digital\s+cameras?|wireless\s+audio|home\s+automation|headsets?|amplifier\w*|drones?|medical\s+device|artificial\s+limb|wheelchair|open[\s-]source\s+hardware|phone\s+case|hifi\s+audio|electric\s+(?:skateboard|bike)|fitness\s+app)\b'),
 'photography':('photography',r'\b(?:photo[\s-]*book|photographer|photography|photographic|fine\s+art\s+prints|camera\s+lens|portraits?|prints?\s+of\s+images?|landscape\s+images?|time[\s-]*lapse)\b'),
 'art':('art-object-or-show',r'\b(?:art\s+(?:gallery|exhibition|show|prints?|installation|studio)|oil\s+painting|watercolou?r\w*|fine\s+art|illustration\s+exhibit|photo\s+portraits?|artist\s+residency|public\s+art|sculpt\w*|paint(?:ed|ings?)|murals?|exhibitions?|gallery|portrait\w*|screenprints?)\b'),
 'crafts':('craft-product',r'\b(?:crochet\w*|needlework|textile\w*|sew\w*|knit\w*|weav\w*|woodturn\w*|candle\w*|home\s+decor|bead\w*|woodwork\w*|bracelet\w*|handcrafted\s+(?:soaps?|vases?|bags?|baskets?)|quilt\w*|ceramic\w*|jewell?ery)\b'),
 'theater':('stage-performance',r'\b(?:perform(?:ance|ers)|theat(?:er|re)\s+(?:company|show|festival)|comedy\s+show|puppet\s+show|puppetry|dramatic\s+performance|fringe\s+festival|stage\s+show|performance\s+arts?|performing\s+arts?|one[\s-]woman\s+show|play\s+(?:written|opens|premieres)|stage\s+play|actors?\s+and\s+director)\b'),
 'dance':('stage-performance',r'\b(?:dance\w*|choreograph\w*|ballet\w*|performance|performers)\b'),
 'comics':('comic-publication',r'\b(?:comic\w*|illustrated\s+(?:strip|comic)|graphic\s+(?:novel|memoir)|web[\s-]*comic\w*|manga\w*|comic\s+book\s+anthology)\b'),
 'journalism':('reporting',r'\b(?:documentar\w*|journalis\w*|newsroom|news\s+site|reporting|radio\s+show|broadcast|press\s+freedom|news\s+cover\w*)\b'),
}
FAMILIES={k:(code,re.compile(pattern,re.I)) for k,(code,pattern) in FAMILIES.items()}
BOOK = re.compile(r'(?i)\b(?:a\s+(?:fiction|popular\s+science|poetry|romance|science\s+fiction|fantasy|historical|crime|thriller|young\s+adult|memoir)\s+(?:novel|anthology|collection)|my\s+(?:(?:first|debut|second|new)\s+){0,2}(?:novel|memoir|autobiography|cookbook)|children[\x27’]s\s+(?:picture\s+)?books?|collection\s+of\s+(?:poems|illustrated\s+stories|short\s+stories)|(?:our|my|a\s+new|the\s+first)\s+(?:book\s+of\s+)?(?:poetry|recipes|biography)|a\s+(?:picture\s+book|memoir|novel|book\s+of\s+poems)|novel\s+(?:about|by|written|for|that|in\s+which)|non[\s-]*fiction(?:\s+book)?|cookbook|autobiograph\w*|memoir\w*|biograph\w*|poetry\s+collection|self[\s-]*help\s+book)\b')
VID = re.compile(r'(?i)\b(?:PC|Steam|GOG|Xbox|PlayStation|PS[345]|Nintendo|iOS|Android|Windows|Linux|game\s+console|video\s*games?|VR|virtual\s+reality|code\s+for\s+the\s+game|alpha\s+build|controllers?|keyboard\s+and\s+mouse|MMORPG|video\s+game\s+engine)\b')
VID_GAME = re.compile(r'(?i)\b(?:video\s*games?|games?|simulator|visual\s+novel|platformer|gaming|RPG|MMO\w*|shooters?|side[\s-]*scrol\w*|rogue[\s-]*like|puzzle|RPGMaker|demo)\b')

def evaluate(title, blurb, category, url):
    t,b=tidy(title),tidy(blurb)
    if not url or not KS.match(url) or len(t)<3 or len(b)<30 or len(re.findall(r'[^\W\d_]+',b))<5:
        return None
    c=(category or '').lower()
    root=c.split('/')[0]
    txt=t+' '+b
    if sum(ord(x)>127 and x.isalpha() for x in txt)>sum(x.isalpha() for x in txt)*.15:
        return None
    if not RG.search(txt):
        if c in ('games/video games','games/video-games') and VID.search(txt) and VID_GAME.search(txt) and not re.search(r'(?i)\b(?:table[\s-]*top|print[\s-]*(?:and|&)\s*[\s-]*play|board\s+game|card\s+game|physical\s+edition|campaign\s+companion|RPG\s+tool|for\s+game\s+masters?)\b',txt):
            return 'X:video-software'
        if root=='publishing' and BOOK.search(txt) and not re.search(r'(?i)\b(?:adventure\s+module|companion\s+rules|playable\s+maps?|rulebook|dice|world\s+building\s+(?:guide|tool))\b',txt):
            return 'X:express-book'
        if not PHYSICAL_GAME.search(txt) and not re.search(r'(?i)\b(?:game\s+rules|create\s+your\s+own\s+(?:world|map)|cartography\s+tool|map\s+editor|mapmaking|role[\s-]*play|(?:is|are)\s+(?:an?|our|the)\s+(?:fantasy\s+|strategy\s+)?games?)\b',txt):
            spec=FAMILIES.get(root)
            if spec and (spec[1].search(txt) or (root in REJECT and REJECT[root].search(txt))):
                return 'X:'+spec[0]
    return None
