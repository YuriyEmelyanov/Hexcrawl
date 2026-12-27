"""Resolve a saved campaign only when creator text specifies a distinct funded activity."""
from collections import Counter, defaultdict
from html import unescape
import argparse
import json
from pathlib import Path
import random
import re
import unicodedata

from concrete_deliverables import PROTECTED

LEXICAL_HOLD = re.compile(
    r"(?i)\b(?:jeu[x]? de r[oô]le\w*|jdr|juegos? de rol|giochi? di ruolo|gioco di ruolo|"
    r"spielregeln|livres? dont vous [êe]tes|r[oô]liste\w*|role.?playing|jeux? de plateau|"
    r"jeux? de soci[eé]t[eé]|carte[s]? (?:de campagne|hexagonales?|de donjons)|"
    r"cartographie|exploration de donjons?|ludoth[eè]que|ludique|livre interactif|"
    r"escape (?:game|room)|juego de mesa|jogos? de tabuleiro|wargaming|"
    r"game mechanics|game rules|game design|digital maps?|campaign map|dungeon master|"
    r"miniatur\w+|hex\w*|map[ -]?making|table top|pen and paper|r[oô]lism\w*|r[oô]liste\w*|"
    r"playing cards?|jeu[x]? d'aventure|jeu [eé]ducatif|livre.s? jeu[x]?|gamebook\w*|"
    r"jeu (?:otterwood|de cartes|de figurines)|cartes (?:de jeu|de r[oô]le)|"
    r"jeu (?:sera|comprend|contient|comporte|repose|permet)|joueurs? (?:peuvent|doivent)|"
    r"livre[s]?[- ]jeux?|interactive adventures?|actual play|virtual tabletop|"
    r"five e|fifth edition|dungeon crawl classics|old.school essentials|"
    r"g[eé]n[eé]rateur de cartes|mundo abierto|dados de rol)\b"
)
SENSITIVE_CATEGORY = re.compile(r"(?i)tabletop|playing cards|board games|live games|gaming hardware")
BUDGET = (
    r"(?:cette|la|notre|votre|v[oa]s|v[ou]tre[s]?|les|des|du|un[e]?|nos)?\s*"
    r"(?:collecte|crowdfunding|contributions?|campagne|financement|dons?|budget|fonds|"
    r"financer|co[uû]ts?|d[eé]penses?|montant|frais|argent|apport|cagnotte|"
    r"funding|pledges?|donations?|backers?|backing|funds|budget|"
    r"presupuesto|aportaciones?|recaudaci[oó]n|fondos)"
)
FR_ACTIVITIES = (
    ("reading_production",
     r"co[uû]ts? d.impression (?:du|des|de notre|de ce) (?:livre|roman|album|ouvrages?)|"
     r"impression (?:du|des|de notre|de ce|de l')\s*(?:roman|livre[s]?|album|ouvrage[s]?)|"
     r"financer l.impression|impression de (?:ce|mon|notre) (?:premier )?(?:num[eé]ro|livre|roman|recueil)|"
     r"r[eé]mun[eé]ration (?:de |des )?(?:l.auteur|l.illustratrice|l.illustrateur)|"
     r"frais (?:de maquette|d'[eé]dition|de reliure)|fabrication (?:du livre|des livres|du roman)",
     r"recueil de (?:po[eè]mes|nouvelles|po[eé]sie|contes)|roman (?:jeunesse|graphique|historique|policier)|"
     r"bandes? dessin[eé]es?|album (?:broch[eé]|illustr[eé]|jeunesse)|"
     r"livres? (?:pour enfants|de cuisine|de recettes|de po[eé]sie|de photographies)|"
     r"lecture [àa] voix haute|revue (?:litt[eé]raire|sp[eé]cialis[eé]e)|"
     r"num[eé]ro du magazine|douze nouvelles|\d+ exemplaires? (?:du|de ce|de notre) livre"),
    ("filming_costs",
     r"(?:location|louer|achat|acheter) (?:du |de |d[e']|des |d.un )?(?:mat[eé]riel technique|cam[eé]ras?|objectifs?|"
     r"micros?|mat[eé]riel (?:audiovisuel|de prise de son))|"
     r"(?:prise en charge|d[eé]fraiement) (?:des transports|de l.[eé]quipe|des com[eé]diens)|"
     r"(?:repas|h[eé]bergement|transports?) (?:des|pour les|pour nos) (?:acteurs|techniciens|figurants)",
     r"court.m[eé]trage|long.m[eé]trage|film (?:documentaire|de fiction|d.animation)|"
     r"clip (?:vid[eé]o|musical)|tournage (?:du|d'un|de ce) (?:clip|film|documentaire)|"
     r"acteurs? du film|sc[eé]nario du film"),
    ("sound_costs",
     r"ing[eé]nieur du son|mastering|masterisation|"
     r"pressage (?:du|de|d.un|des)|mis(?:e|es) en streaming|"
     r"(?:location|louer) (?:du|d.un|de) studio|"
     r"mixage (?:des|de|du)|droits (?:sacem|de reproduction m[eé]canique)",
     r"album (?:de chansons|musical|de jazz|de rock)|sortie (?:de notre|du|de l')\s*album|"
     r"(?:enregistrer|enregistr[eé]) (?:notre|mon|leur) (?:premier |deuxi[eè]me |nouvel? )?(?:album|ep)|"
     r"chansons (?:originales|in[eé]dites|fran[çc]aises)|groupe de (?:rock|jazz|musique|metal)|vinyle du (?:groupe|disque)"),
    ("travel_cost",
     r"(?:billets? d.avion|frais d.avion|aller.retour en avion|train de nuit)|"
     r"(?:assurance|visa[s]?) de voyage|"
     r"(?:location|achat|acheter) (?:de la|d'une|du|d'un) (?:camionnette|minibus|fourgon|v[eé]hicule)|"
     r"(?:transport|transports|billets?) (?:du|de l') (?:groupe|[eé]quipe|association)",
     r"s[eé]jour (?:[àa]|en|dans)|voyage (?:humanitaire|solidaire|p[eé]dagogique|en groupe)|"
     r"exp[eé]dition (?:en|dans|scientifique)|tourn[eé]e (?:en|dans|[àa])|"
     r"participer (?:au raid|au marathon|aux championnats)|"
     r"(?:travers[eé]e|d[eé]part) (?:en|[àa]|de la)|"
     r"organiser (?:un|le|notre) voyage|hebergement|h[eé]bergement|navette a[eé]roport"),
    ("repair_and_equip",
     r"(?:location|achat|financer|acheter) (?:du |d'un[e]? |de |de la |des )?(?:cuisine professionnelle|"
     r"vitrine r[eé]frig[eé]r[eé]e|r[eé]frig[eé]rateur|p[eé]trin|four professionnel|"
     r"camion.food.truck|machine [àa] caf[eé]|mati[eè]res premi[eè]res alimentaires|"
     r"machine [àa] coudre|m[eé]tier [àa] tisser|chalumeau de bijoutier|"
     r"bouteilles en verre|emballages (?:(?:alimentaires|recyclables|biod[eé]gradables)))|"
     r"(?:r[eé]novation|travaux) (?:de notre|de la|du|des) (?:boutique|cuisine|poulailler|[eé]curies?|boulangerie|refuge|verger)",
     r"artisan\w*|restaurat\w*|boulanger\w*|p[aâ]tiss\w*|brasseri\w*|boutique|"
     r"agricol\w*|offre culinaire|traiteur|repas|menu|pain|boissons|tissus?|bijoux|"
     r"sur commande|clients?|coutur\w*|gamme|cuir|d[eé]gustation"),

    ("production_audio", r"pressage (?:des |de |du )?(?:cd|vinyles?|disques?)|"
     r"mastering (?:des |de |du |et du )?(?:titres|chansons|mixage|disque|cd|album)|"
     r"enregistrement (?:de |des |du |d'un |en )?(?:titres|chansons|morceaux|disque|album|ep|studio)|"
     r"location (?:d'un|du) studio d.enregistrement|r[eé]mun[eé]ration (?:du|de l') ing[eé]nieur du son",
     r"chanson\w*|pistes?|chanteur\w*|chanteuse\w*|groupe|album|ep|disque|musical\w*|concert\w*|auteur.compositeur"),
    ("production_video", r"frais de tournage|location (?:de |du |des )?(?:cam[eé]ras?|mat[eé]riel de tournage)|"
     r"montage (?:du|de notre|d'un|de ce) (?:film|documentaire|court.m[eé]trage)|"
     r"[eé]talonnage (?:du|de ce|d'un|des) (?:film|images|rushs?)|"
     r"r[eé]mun[eé]ration (?:des acteurs|de l'[eé]quipe de tournage)|"
     r"post.production (?:du|de ce|d'un) (?:film|documentaire|court.m[eé]trage)|"
     r"sous.titrage (?:du|de ce|d'un) (?:film|court.m[eé]trage|documentaire)",
     r"film|cin[eé]ma|court.m[eé]trage|long.m[eé]trage|documentaire|fiction film[eé]e|tournage"),
    ("agriculture", r"achat (?:de |d[e']|des |du |d'une )?(?:semences|plants?|serres? mara[iî]ch[eè]res?|ruches|poules pondeuses|tracteur|mat[eé]riel agricole)|"
     r"(?:am[eé]nagement|construction) (?:de |du |d'un[e]? |des )?(?:poulaillers?|bergeries?|mielleries?|ruchers?|serres? mara[iî]ch[eè]res?)",
     r"r[eé]colt\w*|mara[iî]ch\w*|apicul\w*|[eé]levage|ferme|agricol\w*|potager|p[âa]turage"),
    ("animal_care", r"frais v[eé]t[eé]rinaires|soins v[eé]t[eé]rinaires|"
     r"(?:achat|payer) (?:des |de |de la )?(?:m[eé]dicaments|croquettes|nourriture pour les animaux)|"
     r"(?:achat|construction) (?:des |d'un |de )?(?:boxes?|enclos?) pour (?:les|des|nos) (?:animaux|chiens|chats|chevaux)",
     r"refuge|association|st[eé]rilisation|v[eé]t[eé]rinaire|adoption|cliniqu\w*|chiens?|chats?|animaux|chevaux"),
    ("stage_production", r"location (?:de |d[e']|du |des |d'une )?(?:salle|studio|plateau) (?:de r[eé]p[eé]tition|de th[eé][âa]tre|de concert)|"
     r"r[eé]mun[eé]ration (?:des|de nos) (?:musiciens|danseurs|com[eé]diens)|"
     r"location (?:de |des |du )?(?:d[eé]cors|costumes) (?:de sc[eè]ne|du spectacle)",
     r"spectacle|concert|danse|th[eé][âa]tre|sur sc[eè]ne|programmation|r[eé]p[eé]tition"),
)
EN_ACTIVITIES = (
    ("audio_release", r"(?:studio|vinyl pressing|mastering|mixing) (?:fees|costs|expenses)|"
     r"(?:press|produce|record|master|mix) (?:our|my|the|this) (?:\w+ )?(?:album|ep|vinyl record)|"
     r"\d+[ -](?:song|track) (?:ep|album)|(?:album|ep) (?:release|recording) (?:on |in |at )?\b",
     r"song\w*|vocal\w*|band|acoustic|guitar\w*|musici\w*|vinyl|studio|collectiv\w*|jazz|music|singer"),
    ("screen_release", r"(?:cover|pay for|fund|help with|finance) (?:our |the |this |my |partial |all )?(?:"
     r"post.production|location fees|film production|camera rental|film equipment|editing costs)|"
     r"(?:directed|produced|written) by [a-z]+ [a-z]+|(?:filmed|shooting) (?:in|on location in)|"
     r"\d+[ -]minute (?:short film|feature film|documentary|animated film)|"
     r"(?:documentary|film) (?:explores|chronicles|follows|documents|investigates)|"
     r"(?:post.production|shoot|screening|premiere) (?:of |for )?(?:the |our |my |this )?"
     r"(?:documentary|film|short|feature)",
     r"short film|feature film|independent film|animated film|documentary|film festival|cinematic release|production crew"),
    ("community_facility", r"(?:build|renovate|equip|refurbish|restore|reopen) "
     r"(?:a |an |our |the |this |their |my )?(?:\w+ )?(?:school (?:library|playground)|"
     r"community (?:kitchen|centre|center|garden|food pantry)|"
     r"animal shelter|wildlife hospital|wheelchair ramp|children.s hospital)|"
     r"(?:wheelchair|bathroom|kitchen) (?:accessibility|adaptation|installation) costs",
     r"students?|classroom|teachers?|families|accessib\w*|healthcare|volunteers?|"
     r"communit\w*|residen\w*|equipment|local|food|emergency|housing"),
    ("physical_offer", r"(?:make|build|create|produce|manufacture|designed|pre.order|"
     r"introducing|developed|buy|available in) (?:a |an |the |our |your |this )?(?:\w+ ){0,2}"
     r"(?:shoes|boots|jacket|wallet|headphones|microphone|bicycle|skateboard|"
     r"eyewear|backpack|bracelet|wristwatch|kettle|toothbrush|charger|phone case|"
     r"earbuds|open.ear headset|sunglasses|picture frame|knife sharpener|tumbler|"
     r"guitar|ukulele|harmonica|violin|espresso cup|paddleboard|sleeping bag|flashlight|"
     r"coffee grinder|handbag|parkas?|swimwear|\w+ urn)",
     r"(?:leather|stainless steel|\d+\s*(?:cm|mm|lbs|ml|ounces)|waterproof|"
     r"weatherproof|recycl\w*|vegan|handmade|handcrafted|wireless|woven|cotton|"
     r"hemp|ceramic|titanium|aluminium|aluminum|silicone|ergonomic|"
     r"reusable|batter\w+|bamboo|motor|breathable|wooden|plastic.free|foldable|washable)"),
    ("digital_non_game", r"(?:track|manage|organize|monitor|record|catalog|find|plan|book|order) "
     r"(?:your |their |my |our )?(?:household expenses|personal expenses|blood pressure|"
     r"blood sugar|medical records|medication schedules?|menstrual cycles?|"
     r"job applications?|appointments?|flight tickets|restaurant reservations?|"
     r"rent payments?|baby feeding|construction invoices?|calor\w*|tax returns|"
     r"electricity us(?:age|e)|water usage|parking spots?|parking spaces?)",
     r"app\b|android|iphone|ios|software|smartphone|mobile|service|download"),
)

def term(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)

BUDGETED = term(BUDGET)
FR = [(label, term(a), term(b)) for label, a, b in FR_ACTIVITIES]
EN = [(label, term(a), term(b)) for label, a, b in EN_ACTIVITIES]


def clean(value):
    return " ".join(unicodedata.normalize("NFKC", unescape(re.sub(r"<[^>]*>", " ", value or "")))
                    .replace("’", "'").split())


def facts(row, source):
    title, pitch = (clean(row.get(k)) for k in ("title", "pitch"))
    if not pitch:
        pitch = clean(row.get("blurb"))
    category = " ".join(row.get(k, "") or "" for k in ("category", "subcategory"))
    if not title or not row.get("canonical_url") or not row.get("launch_utc"):
        return
    if row["platform"] == "Ulule":
        if row.get("status") != "retrieved" or not row.get("body_hash"):
            return
        text = clean(row.get("campaign_uses"))
        desc = clean(row.get("campaign_description"))
        if len(desc.split()) < 50 or len(text.split()) < 12:
            return
        fields = [("campaign_uses", text)]
        scope = " ".join((title, pitch, desc, text))
        rules = FR + EN
    else:
        if (not row.get("story") and (len(pitch.split()) < 9 or len(pitch) < 60)) or SENSITIVE_CATEGORY.search(category):
            return
        fields = [("pitch", pitch), ("original_story", clean(row.get("story")))]
        notices = [clean(x) for x in row.get("alternate_offer_texts", [])]
        scope = " ".join([title, pitch, clean(row.get("profile_blurb")), fields[1][1],
                          *notices, *(clean(x) for x in row.get("rewards", []))])
        rules = EN
    for field, text in fields:
        if not text:
            continue
        for label, action, context in rules:
            match = action.search(text)
            if not match:
                continue
            remainder = text[:match.start()] + " " + text[match.end():]
            other = context.search(remainder) or context.search(title)
            if row["platform"] == "Ulule":
                other = other or context.search(pitch) or context.search(desc[:1250])
            if label == "physical_offer":
                product = match.group().casefold().split()[-1]
                if not re.search(r"\b" + re.escape(product.rstrip("s")) + r"s?\b", title, re.I):
                    continue
            if not other:
                continue
            if row["platform"] == "Ulule" and not BUDGETED.search(text):
                continue
            conflict = LEXICAL_HOLD.search(scope) or PROTECTED.search(scope)
            result = {k: row[k] for k in ("platform", "native_id", "title", "launch_utc", "canonical_url")}
            for key in ("source_url", "source_capture", "source_line", "source_row_in_line",
                        "archive_member", "source_csv_line", "native_evidence_url", "source_match",
                        "source_locator", "source_fields", "archive", "body_hash", "offset", "queue_position",
                        "category", "subcategory", "original_row_collection"):
                if key in row:
                    result[key] = row[key]
            result.update(status="hold_conflicting_scope" if conflict else "excluded_explicit_non_target_offer",
                          rule=label, evidence_field=field, purpose_phrase=match.group(), corroboration=other.group(),
                          evidence_context=text[max(0, match.start()-75):match.end()+115],
                          pitch=pitch, input_collection=source)
            if conflict:
                result["hold_signal"] = conflict.group()
            return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("inputs", nargs="+", type=Path)
    args = parser.parse_args()
    rng = random.Random(27317)
    counts, records, seen = Counter(), defaultdict(list), set()
    with (args.output / "activity-raw.ndjson").open("w") as decisions, (
        args.output / "activity-conflicts.ndjson"
    ).open("w") as holds:
        for path in args.inputs:
            for line in path.open():
                row = json.loads(line)
                label = path.parent.name + "/" + path.name
                counts[label] += 1
                key = (row.get("platform"), row.get("native_id"))
                if not all(key) or key in seen or row.get("reason"):
                    continue
                new = facts(row, label)
                if new is None:
                    continue
                if new.get("hold_signal"):
                    print(json.dumps(new, ensure_ascii=False), file=holds)
                    continue
                seen.add(key)
                group = (row["platform"], new["rule"])
                records[group].append(new)
                print(json.dumps(new, ensure_ascii=False), file=decisions)
    audit = {"/".join(g): {"size": len(rs), "sample": rng.sample(rs, min(len(rs), 35))}
             for g, rs in records.items()}
    (args.output / "raw-audit.json").write_text(json.dumps(
        {"input_counts": counts, "groups": audit}, ensure_ascii=False, indent=2) + "\n")

if __name__ == "__main__":
    main()
