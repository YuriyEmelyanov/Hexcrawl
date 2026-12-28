"""Resolve a public Ulule budget plus directly related native purchase tiers."""
from collections import Counter, defaultdict
from hashlib import sha256
import html
import json
from pathlib import Path
import random
import re
import sys

from adjudicate_retained_creator_stories import MIXED, TABLE, norm, words
from reconcile import CROWDFUNDING, read, replay

BUDGET = words(r"financ\w*|achat|acheter|acquisition|couts?|depenses|invest\w*|payer|"
               r"frais|budget|renov\w*|equiper|amenag\w*|installation|equipements?|"
               r"acquerir|prise en charge|somme|location|materiaux|materiel|travaux")
RISK_FR = words(r"jeux? (?:de societe|de plateau|de figurines|de cartes|de role)|meneur de jeu|"
                r"maitre du jeu|hexagonal\w*|livres? jeu|livre dont vous etes le heros|"
                r"campagne jouable|cartes de terrain|creation (?:de cartes|d.un monde)|"
                r"regles du jeu|scenarios? jouables?|notre jeu")
FORMATS = {
    "local_food_service": (
        r"boulangerie|patisserie|chocolaterie|epicerie|restaurant|cantine|salon de the|"
        r"cafe associatif|cafe culturel|food truck|brasserie artisanale|microbrasserie|fromagerie",
        r"four (?:a pain|professionnel|a pizza)|petrin|chambre froide|"
        r"equipement de (?:cuisine|brassage)|materiel de (?:brassage|cuisine|patisserie)|"
        r"travaux d.amenagement|amenagement du local|mobilier du restaurant|"
        r"vitrine (?:refrigeree|a patisserie)|machine a cafe|acquisition du local|"
        r"autoclave|cuve de brassage|plaque de cuisson|friteuse|camion amenage",
        r"repas pour (?:deux|quatre|une personne)|menu (?:complet|degustation|pour deux)|"
        r"dejeuner pour|diner pour|manger chez nous|bon pour (?:un repas|un menu|une degustation|une consommation)|"
        r"degustation de (?:nos|notre|produits|bieres?)|coffret de (?:bieres?|chocolats?)",
    ),
    "fixed_craft_workshop": (
        r"atelier de (?:couture|ceramique|poterie|reparation de velos|fabrication de meubles|"
        r"reliure|tissage|ebenisterie|impression artisanale)|atelier partage de couture",
        r"four (?:ceramique|de poterie)|tour de potier|machine a coudre|surjeteuse|poste de soudure|"
        r"metier a tisser|etabli de menuiserie|etabli de reparation|outils de menuiserie|"
        r"machine de decoupe textile|presse de reliure|materiel de poterie",
        r"(?:stage|atelier|cours|initiation) (?:de|en|a la) (?:couture|poterie|ceramique|tissage|reliure)|"
        r"reparation (?:de votre velo|d.un velo)|bol (?:en ceramique|fait main)|"
        r"piece en ceramique|cours d.ebenisterie",
    ),
    "sports_activity_in_person": (
        r"club (?:de football|de rugby|de boxe|de basket|d.escalade|de gymnastique|d.aviron)|"
        r"equipe (?:de football|de rugby|de basket)|ecole (?:de danse|d.escalade|de surf)|"
        r"salle (?:d.escalade|de boxe|de sport)|"
        r"tournoi (?:de football|de basket|de rugby)|"
        r"course a pied solidaire|randonnee cycliste|competition d.aviron",
        r"equipement sportif|maillots d.equipe|licences sportives|location du gymnase|"
        r"amenagement de la salle|materiel d.escalade|location du terrain|"
        r"achat de ballons|deplacement de l.equipe|location d.un stade|assurance sportive|"
        r"materiel de gymnastique|achat de rameurs",
        r"(?:seance|cours|stage|initiation) (?:de boxe|d.escalade|de surf|de danse|de rugby|de foot\w*|d.aviron)|"
        r"inscription (?:au tournoi|a la course)|licence sportive|entrainement collectif",
    ),
    "physical_farm_production": (
        r"ferme maraichere|exploitation agricole|maraichage|elevage de (?:brebis|poules|chevres)|"
        r"production (?:de legumes|de fruits|de fromage)|apiculture|rucher|verger associatif",
        r"serre (?:maraichere|agricole)|systeme d.irrigation|tractor|tracteur|plants d.arbres|"
        r"ruche\w*|achat de semences|filets de protection|poulailler mobile|filets anti.insecte|"
        r"cheptel|recolteuse|clotures? du troupeau|extracteur a miel|table de culture",
        r"fruits de saison|legumes de saison|panier (?:de fruits|de legumes|de produits fermiers)|"
        r"pots? de miel|visite (?:de la ferme|du rucher)|fromage (?:de brebis|de chevre)|"
        r"oeufs (?:frais|de la ferme)",
    ),
}
FORMATS = {label: tuple(words(pattern) for pattern in patterns) for label, patterns in FORMATS.items()}


def clean(value):
    return norm(re.sub(r"<[^>]*>", " ", html.unescape(value or "")))


def proof(row):
    title = clean(row["title"])
    text = clean(row.get("project_description"))
    uses = clean(row.get("project_uses"))
    tiers = [(r["id"], r["price"], clean(r["description"])) for r in row.get("public_reward_descriptions", [])
             if isinstance(r.get("price"), (int, float)) and r["price"] > 0 and r.get("description")]
    all_text = " ".join((title, text, uses, *(t[2] for t in tiers)))
    if not text or not uses or not tiers:
        return None, "missing_budget_description_or_paid_reward"
    if TABLE.search(all_text) or RISK_FR.search(all_text) or MIXED.search(all_text):
        return None, "interactive_or_mixed_scope"
    pairs = []
    for label, (outlet, item, deliverable) in FORMATS.items():
        anchor = outlet.search(title + " " + text[:1600])
        expense = next((match for match in item.finditer(uses)
                        if BUDGET.search(uses[max(0, match.start()-85):match.end()+100])), None)
        reward = next(((tier, price, match.group()) for tier, price, description in tiers
                       if (match := deliverable.search(description))), None)
        if anchor and expense and reward:
            pairs.append({"rule":"ulule_venue_budget_and_paid_delivery_" + label,
                          "creator_operation":anchor.group(), "budget_item":expense.group(),
                          "budget_offset_normalized":expense.start(), "reward_id":reward[0],
                          "reward_price_as_reported":reward[1], "reward_delivery":reward[2]})
    if len(pairs) == 1:
        return pairs[0], None
    return None, "no_single_budget_operation_with_paid_delivery"


def main(repo, previous, source, output):
    _, reviewed = replay(repo,previous)
    ref = CROWDFUNDING / "2026-12-27-181647-crowdfunding-70-ulule-reward-bulk/reward-read-cursor.json"
    cursor = read(repo / ref) if (repo / ref).exists() else read(source.parent / ref.name)
    observed = {}
    for path in sorted(source.parent.glob("reward-read-cursor-*.ndjson.gz")):
        for record in read(path):
            observed[int(record["native_id"])] = record
    assert observed, ref
    candidates = defaultdict(list)
    hold_reasons = Counter()
    read_rows = 0
    for line_number, line in enumerate(source.open(), 1):
        row = json.loads(line)
        read_rows += 1
        native = int(row["native_id"])
        prior_source = observed.get(native)
        if ("Ulule", native) in reviewed:
            hold_reasons["already_credited"] += 1
            continue
        if row.get("status") != "retrieved" or not prior_source or not row.get("body_sha256") or row["body_sha256"] != prior_source.get("source_sha256"):
            hold_reasons["unverified_against_published_frame"] += 1
            continue
        permitted_tiers = set(prior_source.get("original_reward_ids") or [])
        row["public_reward_descriptions"] = [tier for tier in row["public_reward_descriptions"]
                                             if tier["id"] in permitted_tiers]
        result, reason = proof(row)
        if reason:
            hold_reasons[reason] += 1
            continue
        candidates[result["rule"]].append({**{k: row[k] for k in ("native_id", "title", "launch_utc",
                            "canonical_url","source_url","body_sha256","project_source_fields")},
                            **result, "platform":"Ulule", "verdict":"excluded",
                            "source_row":line_number,"prior_source_cursor":str(ref)})
    audit = dict(published_frame=str(ref), published_cursor_native_ids=len(observed),
                 local_frame_sha256=sha256(source.read_bytes()).hexdigest(), local_frame_rows=read_rows,
                 input_scope=cursor.get("method"), hold_reasons=dict(hold_reasons),
                 candidates={k:len(v) for k,v in candidates.items()})
    rng = random.Random(2612)
    audit["samples"] = {k:rng.sample(v,min(18,len(v))) for k,v in candidates.items()}
    for name,value in (("ulule-operating-evidence-audit.json",audit),):
        (output/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")
    with (output/"ulule-original-budget-items-decisions.ndjson").open("w") as stream:
        for rows in candidates.values():
            for record in rows:
                print(json.dumps(record, ensure_ascii=False), file=stream)
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__ == "__main__":
    main(*map(Path,sys.argv[1:5]))
