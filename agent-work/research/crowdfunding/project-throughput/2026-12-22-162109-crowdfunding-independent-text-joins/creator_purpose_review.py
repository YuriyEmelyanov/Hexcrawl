"""Generate candidate reasons from concrete creator-described uses across archive categories."""
from collections import Counter
import json
import re
from creator_local_language import records, make_row, regional, rpg
from creator_cache import root

formats = [
 ("children_literacy",("publishing/", "art/", "comics/"),
 r"\b(?:read[- ]along|bedtime (?:story|stories|reading)|tells? the story|story of|stories for|teaching kids|teaches? (?:your )?(?:kids|children)|story for (?:kids|children)|illustrated (?:story|stories|alphabet|book)|read to (?:your|their) (?:kids|children)|read aloud|early readers|beginning readers|literacy program|for (?:kids|children) ages? \d|learning to read)\b",
 r"\b(?:book(?:s| series)?|children|kids|story|alphabet|preschool|kindergarten|childhood|young readers|early learning|illustrations?)\b"),
 ("documented_nonfiction_reference",("publishing/", "photography/", "journalism/", "art/"),
 r"\b(?:travel guide|road guide|field guide|parenting guide|owner['’]s manual|oral histor\w+|memoir|autobiograph\w+|true story|book of interviews|book of portraits|illustrated (?:zombie|plant|flower|travel|gardening) guide|life story|handbook for|reporting on)\b",
 r"\b(?:publish|book|reader|author|chapter|printed|publication|recount\w+|personal|photographic|interviews?|document\w+|research|experience|photographs?|first[- ]hand|written|writing|pages?|stories|guide|tips|road|garden\w+|grow\w+|botanical|journey|plants?|local|illustrat\w+|raising|marriage|parenting|school|travel)\b"),
 ("repair_or_architectural_operation",("design/", "art/", "crafts/", "technology/", "food/"),
 r"\b(?:renovate|restore|refurbish|renovation of|restoration of|repairs? (?:to|on)|replace (?:our|the) (?:existing |damaged )?(?:roof|windows?|walls?|plumbing|floor|lights?)|convert (?:our|the|an?|this) [^.!,]{3,30} into)\b",
 r"\b(?:historic|building|original|house|venue|façade|facade|museum|church|community (?:center|centre)|foundation|old school|hotel|market|bakery|lighthouse|kitchen|church|studio|pastry|historic inn|hall|garden|community|exhibition space|restaurant|fire damage|facility|windows?|roof|brick|plumbing)\b"),
 ("dedicated_software_or_service",("technology/", "design/", "journalism/"),
 r"\b(?:create invoices?|send invoices?|issue invoices?|track (?:public (?:transport|transit)|packages?|expenses?|calories|sleep|workouts?|time spent|employee time|receipts?|payments?|grocery prices|food intake)|compare (?:flight|train|hotel|grocery|ticket|insurance) prices|book (?:appointments?|hotels?|flights?|restaurants?|parking|concert tickets?)|manage (?:your |their )?(?:bills?|invoices?|receipts?|inventory|employees?|staff schedule|taxes)|find (?:available )?(?:parking spots?|parking spaces?|electric charging stations?|public restrooms?|babysitters?|local doctors?|nearby pharmacies)|monitor (?:soil moisture|air quality|heart rate|water quality|blood glucose|energy consumption|blood pressure)|online [^,!.]{0,20}(?:dating|business networking|radio station)|record (?:patient data|workout routines?|gym workouts?|your expenses)|inventory management|business accounting|scan receipts?|automated bookkeeping|business invoices?|DSLR (?:autofocus|focus)|diagnose front or back focus)\b",
 r"\b(?:app|platform|service|detect|software|tool|sensors?|measure|test|business|online|website|monitor|orders|productivity|mobile|platform|Android|iOS|device|camera|lens|photography|economic|schedule|billing)\b"),
 ("local_media_or_performance",("film & video", "music", "art/", "dance","theater","journalism/","publishing/"),
 r"\b(?:screenplay about|radio (?:station|show|programme|program)|photographic exhibition|broadcast (?:station|show)|music festival|jazz festival|film festival|poetry festival|one[- ](?:woman|man|person) show|immersive (?:theatre|theater)|contemporary dance|portrait (?:exhibition|series)|artistic residency|public mural)\b",
 r"\b(?:present|perform|music|live|audience|listeners|screening|listen|exhibit\w*|gallery|venue|staged|playwright|rehears\w+|production|actors?|concerts?|artists?|photographs?|filming|studio|film|premiere|location|tickets?|city|show|local|tour|set in|about|building|opening|compos\w+|transmitt\w+|airplay)\b"),
 ("named_material_product_or_vehicle_service",("design/","technology/","fashion/","crafts/","art/"),
 r"\b(?:cuff ?links?|t[- ]shirts?|hoodies?|coffee mugs?|pet carriers?|shopping bags?|baby carriers?|cycling jersey|wetsuits?|watches?|key organizers?|instrument straps?|camera equipment|camera lenses|bicycle frames?|bike racks?|guitar pedals?|guitar strings|turntable|vinyl pressing|key fobs?|leather cases?|phone cases?|kitchen utensils|garden tools|raised beds?|solar chargers?|running shoes|vintage cars?|auto body shop|custom cars?|diy drone|magnetic charging cables?)\b",
 r"\b(?:clothing|peculiar |handmade|laser[- ]cut|wedding|collector['’]s|rewritable|woven|cotton|modular|carbon fiber|shatterproof|waterproof|wedding|manufacture|high[- ]capacity|selling|adjustable|knit|printed|favorite artist|artists?|fitting|fit|dye|wood|frame|Bluetooth|USB|wireless|repair|restore|restoration|size|made[- ]to[- ]order|monthly|subscription|groom|materials?|alpaca|leather|stitch\w+|sew\w+|stainless steel|silicone|shipping|heat treatment|prototypes?)\b"),
]

formats=[(n,c,re.compile(a,re.I),re.compile(b,re.I)) for n,c,a,b in formats]
hard_guard=re.compile(r"\b(?:hexcrawl|hexagonal (?:map|grid|tiles?)|rpgs?|ttrpgs?|rôle|rollenspiel|jdr|d20|5e|d\s*&\s*d|pathfinder|shadowdark|dnd|rpgmaker|roll20|osr|game ?masters?|campaign setting|adventure module|tabletop (?:games?|roleplaying)|tabletop|board[ -]?games?|card[ -]?games?|gameplay|miniature(?:s| set)|rulebooks?|character sheets?|dice|sourcebooks?|puzzles?|gamebooks?|interactive|trading cards?|role[ -]?play\w*|player characters?|storytelling game|playthrough|rpg adventures?|player handouts?|(print|pay)[ -]and[ -]play|campaign companion|stretch goals?|also includes? (?:\w+ ){0,3}(?:a game|a map|a setting))\b",re.I)

def main():
    hits=[]; audit={};counts=Counter()
    for k,data in records():
        if any(hard_guard.search(r[1]+" "+r[6]) or regional.search(r[1]+" "+r[6]) or rpg.search(r[1]+" "+r[6]) for r in data):continue
        for r in data:
            category=r[3]; pitch=r[6]; title=r[1]
            if len(pitch)<33 or len(pitch.split())<6:continue
            for name,prefix,offer,spec in formats:
                if not category.startswith(prefix):continue
                match=offer.search(pitch)
                if match is None:continue
                detail=spec.search(title+" "+pitch[:match.start()]+" "+pitch[match.end():])
                if detail is None:continue
                hits.append(make_row(r,"E:creator_describes_"+name,f"Creator names {match.group()!r}. Further identifying evidence is {detail.group()!r}."))
                audit[k]=pitch;counts[name]+=1
                break
            else:
                continue
            break
    out={"rows":hits,"audit":audit,"counts":counts}
    (root/"1621-creator-purpose-candidates.json").write_text(json.dumps(out,ensure_ascii=False))
    print(len(hits),counts)

if __name__=="__main__":
    main()
