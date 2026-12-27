"""Use original Ulule image descriptions alongside visible project and budget text."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

import reconcile
from ulule_delivery_evidence import EvidenceBody, RULES, COMMIT, RISK, dehtml, rx


class ImageEvidence(EvidenceBody):
    def __init__(self):
        super().__init__()
        self.alternatives = []

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        if tag == "img":
            attributes = dict(attrs)
            alternative = " ".join((attributes.get("alt") or "").split())
            if alternative:
                self.alternatives.append((attributes.get("data-image-id") or attributes.get("src"), alternative))


DIRECT_ACTION = rx(
    r"financement (?:participatif )?(?:servira|permettra|sera utilis[eé])|"
    r"financer(?:a|ont)?|imprimer|pressage|pour notre ouverture|"
    r"les fonds (?:serviront|seront)|co[uû]ts?(?: d[eu'])?|frais|"
    r"les dons (?:serviront|seront|permettront)|vous recevrez|contreparties?|"
    r"proceeds|funds will|pledge|pre.order|our budget|costs"
)
FACILITIES = {
    "food_service_premises": (
        r"restaurant(?:s)?|boulangeries?|p[aâ]tisseries?|caf[eé]s associatifs?|"
        r"caf[eé]s culturels?|[eé]piceries? (?:solidaires?|participatives?|bio)",
        r"four [àa] pain|r[eé]frig[eé]rateurs?|frigo professionnel|four (?:professionnel|[eé]lectrique)|"
        r"machine [àa] caf[eé]|am[eé]nagement (?:de la cuisine|du local)|"
        r"cuisine professionnelle|chambre froide|hotte d.aspiration|acheter le four|"
        r"laboratoire (?:de transformation|de production)"
    ),
    "specific_animal_care": (
        r"refuge (?:pour (?:animaux|chiens|chats)|animalier)|association de protection animale|"
        r"chiens? abandonn[eé]s?|chats? errants?",
        r"st[eé]rilis\w*|vaccin\w*|frais v[eé]t[eé]rinaires?|abris (?:pour chiens|pour chats)|"
        r"cl[oô]ture d.u refuge|cages de convalescence"
    ),
    "ordinary_competitive_sport": (
        r"[eé]quipe de (?:rugby|football|volley.ball|basket.ball)|club de (?:rugby|football|volley.ball|basket.ball)|"
        r"cyclistes? (?:sur route|amateur|professionnel)|club cycliste|équipe de handball",
        r"maillots?|inscription (?:au tournoi|au championnat|a la comp[eé]tition)|"
        r"chaussures de sport|achat de ballons|[eé]quipement (?:sportif|de notre [eé]quipe)"
    ),
    "physical_farm_infrastructure": (
        r"fermes? (?:mara[iî]ch[eè]res?|p[eé]dagogiques?|biologiques?)|"
        r"exploitation (?:agricole|mara[iî]ch[eè]re)|[eé]levage (?:de poules|bovin|caprin)|"
        r"installation (?:en mara[iî]chage|de notre ferme)",
        r"serres?|poulaillers?|syst[eè]me d.irrigation|achat (?:du tracteur|de semences)|"
        r"goutte [àa] goutte|outils agricoles|tracteurs?|plantations?"
    ),
    "tangible_school_infrastructure": (
        r"[eé]cole (?:primaire|maternelle|[eé]l[eé]mentaire)|[eé]l[eè]ves (?:de primaire|de maternelle)|"
        r"salle (?:de classe|d.alphab[eé]tisation)|orphelinat",
        r"pupitres?|tableau (?:blanc|noir)|toiture|salles de classe|"
        r"achat de fournitures|r[eé]novation (?:du toit|des sanitaires)|"
        r"uniformes scolaires|chaises pour les [eé]l[eè]ves"
    ),
    "physical_textile_release": (
        r"collection (?:de chaussettes|de chapeaux|de t.shirts?|de manteaux|de maillots|"
        r"de robes|de vestes|de sous.v[eê]tements)|"
        r"fabrication (?:de chapeaux|de chaussures|de sacs en cuir)",
        r"co[uû]t de fabrication|mati[eè]res? premi[eè]res?|ateliers? de couture|"
        r"tissu(?:s)?|impression textile|broder\w*|coton organique|fabrication fran[çc]aise"
    ),
}
FACILITY_RULES = [(name, rx(offer), rx(detail)) for name, (offer, detail) in FACILITIES.items()]
MIXED = rx(
    r"applications? pour jouer|aventure interactive|fiction interactive|jeu de piste|"
    r"cartes (?:[àa] jouer|de combat)|sc[eé]nario (?:d.aventure|interactif)|"
    r"livret de r[eè]gles|jeu.+(?:avec|gratuit)|simulation de r[oô]le"
)


def parse(text):
    parser = ImageEvidence()
    parser.feed(text or "")
    return parser.alternatives


def body(row, name, older_name):
    return row.get(name) or row.get(older_name) or ""


def sections(row):
    return (
        ("project_description", body(row,"project_description","campaign_description")),
        ("project_uses", body(row,"project_uses","campaign_uses")),
    )


def witness(row, section_data):
    alternatives={}
    visible={}
    for field, markup in section_data:
        visible[field] = " ".join(dehtml(markup))
        alternatives[field] = parse(markup)
    rewards = " ".join(
        " ".join([str(reward.get("title") or ""),str(reward.get("description") or "")])
        for reward in row.get("public_reward_descriptions") or []
    )
    header = row["title"] + " " + (row.get("pitch") or "") + " " + visible["project_description"][:1500]
    originals = "\n".join([header, *visible.values(), rewards, *(s for refs in alternatives.values() for _,s in refs)])
    risk_text = re.sub(r"\b(?:la France dans l.|en |dans l.|sur tout l.|de l.|l.)Hexagone\b", "", originals, flags=re.I)
    if RISK.search(risk_text) or MIXED.search(risk_text):
        return None, "scope_risk"
    for label, offer, corroboration in [*FACILITY_RULES, *RULES]:
        main = offer.search(header)
        for field in ("project_uses","project_description"):
            for image, alt in alternatives[field]:
                if not image or len(alt) < 70:
                    continue
                evidence = offer.search(alt)
                commitment = DIRECT_ACTION.search(alt)
                if main and commitment:
                    fact = next((m for m in corroboration.finditer(alt)
                              if not evidence or m.end() <= evidence.start() or m.start() >= evidence.end()),None)
                    if fact:
                        return {
                            "rule": "creator_image_and_visible_" + label,
                            "creator_visible_offer": main.group(),
                            "creator_image_offer": evidence.group() if evidence else None,
                            "independent_production_or_fulfilment_witness": fact.group(),
                            "creator_image_alt_excerpt": alt[:700],
                            "creator_image_ref": image,
                            "creator_image_field": field,
                        }, "named_offer"
                if evidence and commitment:
                    funds = visible["project_uses"]
                    fact = corroboration.search(funds)
                    if not fact or not DIRECT_ACTION.search(funds):
                        continue
                    return {
                        "rule": "creator_image_and_budget_" + label,
                        "creator_visible_offer": main.group() if main else None,
                        "creator_image_offer": evidence.group(),
                        "independent_production_or_fulfilment_witness": fact.group(),
                        "creator_image_alt_excerpt": alt[:700],
                        "creator_image_ref": image,
                        "creator_image_field": field,
                        "creator_visible_budget_excerpt": funds[max(0,fact.start()-120):fact.end()+120],
                    }, "named_offer"
    return None, "requires_more_evidence"


def run(root, baseline, destination, input_files):
    _, reviewed = reconcile.replay(root, baseline)
    pool={}
    conflict=set()
    audit=Counter()
    for path in input_files:
        for index, row in enumerate(map(json.loads, path.open()),1):
            audit["source_rows"]+=1
            if row.get("status") != "retrieved" or not row.get("native_id") or not row.get("launch_utc"):
                audit["source_missing"]+=1
                continue
            row["platform"]="Ulule"
            key, url = reconcile.record_identity(row,path)
            if key in reviewed:
                audit["historical_native_rows"]+=1
                continue
            if key in pool and pool[key][0] != reconcile.route(key,url):
                conflict.add(key)
            slot = pool.setdefault(key, (reconcile.route(key,url),{}))
            source_key=row.get("body_sha256") or row.get("body_hash") or str((path,index))
            previous=slot[1].get(source_key)
            if previous and len(previous[0].get("public_reward_descriptions") or []) >= len(row.get("public_reward_descriptions") or []):
                continue
            slot[1][source_key]=(row,path,index)

    decisions=[]
    with (destination/"image-witness-raw.ndjson").open("w") as out:
        for key,(_,versions) in pool.items():
            if key in conflict:
                audit["conflicting_routes"]+=1
                continue
            supported=[]
            for row, path, index in versions.values():
                evidence, status = witness(row, sections(row))
                if status=="scope_risk":
                    supported=[]
                    audit["held_scope_risk"]+=1
                    break
                if evidence:
                    supported.append((row,path,index,evidence))
            if not supported:
                continue
            row,path,index,evidence=supported[0]
            kept={name: row.get(name) for name in (
                "platform","native_id","title","launch_utc","source_url","canonical_url","language",
                "queue_position","batch_position","body_sha256","body_hash","project_source_fields","source_fields"
            )}
            kept.update(evidence,source_frame=str(path),source_frame_row=index,
                        status="excluded_explicit_non_target_offer")
            print(json.dumps(kept,ensure_ascii=False),file=out)
            decisions.append(kept)
    result={
        "counts":dict(audit),"native_campaigns_admitted_for_check":len(pool),
        "decisions_by_rule": dict(Counter(r["rule"] for r in decisions)),
        "input_frames":[str(path) for path in input_files],
    }
    (destination/"image-witness-audit.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(result,ensure_ascii=False,indent=2))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("baseline",type=Path)
    parser.add_argument("destination",type=Path)
    parser.add_argument("inputs",nargs="+",type=Path)
    opts=parser.parse_args()
    run(opts.repo,opts.baseline,opts.destination,opts.inputs)
