"""Find creator budgets that state the specific funded work in the platform's dedicated field."""
import argparse
import json
from pathlib import Path
import re

from review_structured_rewards import MIXED
from ulule_delivery_evidence import dehtml, RISK

SIGNATURES = {
    "filmed_production": (
        r"\b(?:frais (?:de|du) tournage|location (?:du|de) mat[eé]riel (?:de tournage|cin[eé]matographique)|"
        r"montage (?:et|du) (?:film|[eé]talonnage)|copie (?:du film|d.exploitation)|"
        r"location (?:d.une |de la )?cam[eé]ra|cachets? des com[eé]diens)\b",
        r"\b(?:court.m[eé]trage|long.m[eé]trage|documentaire|film)\b",
    ),
    "music_production": (
        r"\b(?:mixage et master(?:ing|isation)|enregistrement (?:de|du) (?:l.album|notre album|mon album|l.ep|l.opus|l'album)|"
        r"pressage (?:des? |du |en )?(?:cd|vinyles?)|heures? (?:de|en) studio d.enregistrement)\b",
        r"\b(?:album|musiciens?|chansons?|groupe de musique|disque|premier ep)\b",
    ),
    "editorial_production": (
        r"\b(?:impression (?:en couleur |du |de |d[e’']){1,2}(?:(?:mon|ma|notre|la|ce|cette|l.) )?"
        r"(?:livre|bande dessin[eé]e|[ée]dition|tome|manga|roman)(?: |$)|"
        r"impression de [\d\s\xa0]{2,9}exemplaires)\b",
        r"\b(?:roman|bande dessin[eé]e|manga|recueil|album jeunesse|artbook|livre de photographies|photobook)\b",
    ),
    "fixed_public_exhibition": (
        r"\b(?:tirages? photographiques?|tirage des photos|tirage des photographies|"
        r"t(?:irage|irages) des images|tirages d.art)\b",
        r"\b(?:exposition|galerie|vernissage)\b",
    ),
    "restaurant_or_bakery": (
        r"\b(?:four (?:[àa] pain|de boulangerie|professionnel)|"
        r"achat (?:d[e’'] )?(?:un |d.un |du |de |d.une )?(?:p[eé]trin|vitrine r[eé]frig[eé]r[eé]e|"
        r"fournil|chambre froide)|am[eé]nag\w+ (?:d[e’'] )?(?:du |de |d.un |de la |d.une |notre )?"
        r"(?:cuisine professionnelle|laboratoire de p[aâ]tisserie))\b",
        r"\b(?:boulangerie|restaurant|brasserie|p[aâ]tisserie|traiteur|fournil)\b",
    ),
}
SIGNATURES = {label: (re.compile(spend, re.I), re.compile(project, re.I))
              for label, (spend, project) in SIGNATURES.items()}


def propose(row):
    if row["status"] != "retrieved":
        return None
    about = " ".join(dehtml(row["project_description"]))
    funding = " ".join(dehtml(row["project_uses"]))
    rewards = " ".join(tier["description"] for tier in row["public_reward_descriptions"])
    if not about or not funding:
        return None
    whole = " ".join([row["title"], about, funding, rewards])
    if RISK.search(whole) or MIXED.search(whole):
        return None
    matches = []
    for kind, (spend, artifact) in SIGNATURES.items():
        anchor = spend.search(funding)
        subject = artifact.search(about)
        if anchor and subject:
            matches.append((kind, anchor, subject))
    if len(matches) != 1:
        return None
    kind, anchor, subject = matches[0]
    return {
        "native_id": row["native_id"],
        "title": row["title"],
        "source_url": row["source_url"],
        "rule": "creator_budget_verified_" + kind,
        "budget_locator": "A quoi va servir le financement ?",
        "dedicated_funding_witness": funding[max(0, anchor.start() - 85):anchor.end() + 140],
        "creator_description_witness": about[max(0, subject.start() - 75):subject.end() + 155],
        "funding_preview": funding[:650],
        "creator_preview": about[:415],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    with args.source.open() as source, args.out.open("w") as out:
        for line in source:
            if row := propose(json.loads(line)):
                print(json.dumps(row, ensure_ascii=False), file=out)


if __name__ == "__main__":
    main()
