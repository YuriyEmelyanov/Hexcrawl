"""Generate positive non-hex screening candidates from specified expenditures and a named activity."""
import json
from pathlib import Path
import re
import sys

from ulule_delivery_evidence import dehtml, RISK
from review_structured_rewards import MIXED

FORMS = {
    "documented_travel_logistics": (
        r"\b(?:voyage humanitaire|s[eé]jour (?:linguistique|scolaire|humanitaire)|voyage (?:scolaire|solidaire)|"
        r"journalistes?|reportage|tourn[ée]e musicale|[eé]quipe cycliste|[eé]quipe de rugby|"
        r"association .{0,80}(?:solidarit[eé]|orphelinats?|humanitaire)|"
        r"volontaires? .{0,45}(?:associati|humanitaire)|stages? (?:d[’']|en )athl[eé]tisme)\b",
        r"\b(?:billets? d[’']avion|billets? TGV|trasferta|biglietto aereo|location d.un bus avec chauffeur|"
        r"billetes? de avi[oó]n|plane tickets|round.trip flights?)\b",
        r"\b(?:h[eé]bergement|logements?|nuits?|pernottamento|repas|alojamiento|accommo?dation)\b",
    ),
    "fixed_cinema_budget": (
        r"\b(?:documentaire|court.m[eé]trage|long.m[eé]trage|web.s[eé]rie|pel[ií]cula|cortometraje|"
        r"short film|feature film|documentary)\b",
        r"\b(?:cam[eé]ras?|location .{0,28}mat[eé]riel|c[aá]maras?|location de projecteurs|"
        r"micros?|micr[oó]fonos?|camera rentals?|lighting equipment)\b",
        r"\b(?:tournage|acteurs?|com[eé]diens?|filmaci[oó]n|grabaci[oó]n|rodaje|"
        r"[eé]talonnage|prestataires techniques|cinematograph\w+|filming|film crew)\b",
    ),
    "studio_music_budget": (
        r"\b(?:premier album|premier ep|nouvel album|album (?:de musique|de chansons|solo|de jazz)|"
        r"chansons originales|rock band|debut album|first album|orchestration)\b",
        r"\b(?:mixage|master(?:ing|isation)|pressage de (?:cd|vinyle)|mezcla|mixing)\b",
        r"\b(?:studio|enregistrement|pistes?|titres? originaux|morceaux|canciones|recording)\b",
    ),
    "editorial_print_budget": (
        r"\b(?:romans?|livre[s]? .{0,20}(?:enfants|jeunesse|photographique|recettes)|"
        r"BD|bande dessin[eé]e|manga|photobook|biographie|th[eè]se|recueil (?:po[eé]tique|de contes|de textes))\b",
        r"\b(?:impression|imprimeur|tirage|print run|imprenta)\b",
        r"\b(?:frais (?:de port|d[’']exp[eé]dition)|\d{2,5} exemplaires|correctrice|relecture|papier|maquett\w+|"
        r"reliure|couverture|binding|paperback)\b",
    ),
    "exhibition_manufacture": (
        r"\b(?:exposition photographique|photographies? expos[eé]es?|galerie de photographies|"
        r"portfolio de photos|exposer .{0,25}mes (?:photos|photographies)|photo(?:graphy|graphic) exhibition)\b",
        r"\b(?:tirages? (?:d[’']art|photographiques?)|papier photo|imprimer les photos|tirage des photos|"
        r"printed photographs?)\b",
        r"\b(?:cadres?|encadr\w+|fineart|montage|chassis|galerie|exposer|gallery|framing)\b",
    ),
}
FORMS = {k: tuple(re.compile(e, re.I) for e in names) for k,names in FORMS.items()}
FOCUS = re.compile(r"financ\w+|frais|budget|fonds|coût|aide|d[eé]penses|invest\w+|"
                   r"dons|compren\w*|servir\w*|objectif|contribu\w*|pall?iers?|"
                   r"costs|expenses|fund\w*|costi|gastos|financi\w+|tarifs?", re.I)

def find(r):
    if r.get("status") != "retrieved":
        return []
    about = " ".join(dehtml(r.get("project_description")))
    funding = " ".join(dehtml(r.get("project_uses")))
    corpus = " ".join([r["title"], about, funding, *(x["description"] for x in r["public_reward_descriptions"])])
    if not FOCUS.search(funding) or RISK.search(corpus) or MIXED.search(corpus):
        return []
    result = []
    for label,(medium, first, second) in FORMS.items():
        name = medium.search(r["title"] + " " + about[:4200])
        a,b = first.search(funding),second.search(funding)
        if name and a and b and max(a.end(),b.end()) - min(a.start(),b.start()) <= 550:
            witness = funding[max(0,min(a.start(),b.start()) - 45):max(a.end(),b.end()) + 85]
            result.append((label,name.group(),witness))
    return result

with open(sys.argv[1]) as source,Path(sys.argv[2]).open("w") as out:
    for r in map(json.loads,source):
        results=find(r)
        if len(results)==1:
            label,name,span=results[0]
            print(json.dumps({"native_id":r["native_id"],"title":r["title"],"source_url":r["source_url"],
                              "rule":"creator_budget_named_"+label,"budget_locator":"A quoi va servir le financement ?",
                              "medium":name,"funding_witness":span},ensure_ascii=False),file=out)
