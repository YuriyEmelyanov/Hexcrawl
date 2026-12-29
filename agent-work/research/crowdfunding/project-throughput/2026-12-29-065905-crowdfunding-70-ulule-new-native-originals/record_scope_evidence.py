"""Preserve material campaign distinctions as well as native-ID alias decisions."""
import csv
import json
from pathlib import Path

root=Path(__file__).parent
records={
    219656:("excluded",15,"Author describes generating exploration areas by drawing map cards and placing exploration and obstacle cards. Official edition photo shows orthogonal rows of rectangular cards. Ulule funded the base and two minis in Nov–Dec 2025; a later Kickstarter advertised a base box plus Desert of Oria. Keep the projects as distinct offers and preserve the geometry as scope evidence.",
             ["https://evolstories.com/produits/herosexplore/","https://evolstories.com/wp-content/uploads/2025/10/img_2026-04-05-09-40-40-176.webp","https://www.kickstarter.com/projects/qbjeu/herosexplore-core-box-and-the-desert-of-oria-expansion/faqs"]),
    206084:("hold",96,"Publisher describes a standalone Mörk Borg hack based on Pèlerines, with dangerous travel and adventure construction. Rules text, geometry and release of the specific crowdfunded edition remain unverified.",
             ["https://www.maisonnebuleuse.com/product/selene-oscure"]),
    211507:("hold",660,"French core book plus separately named supplements, notably Reliquaire (Feretory) and the French community book. Publisher confirms Feretory travel distances, road encounters and village types as supplemental rules; no proof that this edition sold a specific regional hex procedure or product. Campaign total cannot be allocated to one supplement by published tier data.",
             ["https://agate-rpg.blogspot.com/2025/10/mork-borg-decouvrez-la-quatrieme.html","https://agate-rpg.blogspot.com/2025/10/le-4-novembre-18h.html","https://freeleaguepublishing.com/shop/mork-borg/feretory/"]),
    211325:("hold",1004,"Agate offers a 5e-inspired solo adventure book and visual novel. Author paragraphs 1–2 explicitly describe simultaneous Kickstarter/Ulule offers with common stretch goals and mirrored rewards. Preserve the Ulule gross count and do not add a combined aggregate or weigh the full bundle without verifying campaign counters and regional hex scope.",
             ["https://dragons-jdr.blogspot.com/2025/06/?m=0"]),
    189586:("hold",319,"One joint French campaign for original Ironsworn core, Delve, and Starforged. No verified allocation of supporters to each. Regional hex procedures for the exact offered components have not been established.",
             ["https://fr.ulule.com/iron-sworn/","https://lefix.di6dent.fr/archives/le-participafix-du-mercredi-3-juillet/"]),
    205110:("hold",363,"Published setting supplement about Ecryme and Cephaly for the game master. It is not the core rulebook. Applied regional hex rules remain unverified.",
             ["https://www.philibertnet.com/fr/ecryme/183772-ecryme-les-secrets-de-l-ecryme-9791097434793.html"]),
    203888:("hold",411,"Campaign offers French Lex Arcana materials. The original quickstart confirms location- and scene-based travel in that adventure, without confirming a regional hex procedure for this French bundle.",
             ["https://studiogiochi.com/files/studiogiochi.com/2019/12/Lex_Arcana_Quickstarter_Set_English_Version_1.2.pdf#page=28"]),
    205282:("hold",119,"Author confirms a published historical-horror adventure of investigation in a small Jura community. Regional map applicability is unverified.",
             ["https://label-dcc.games/in-vino-veritas/"]),
    174932:("hold",297,"Mixed campaign for a tabletop RPG, independent gamebooks and tarot. Publisher still lists the RPG as forthcoming for 2026–2027. Do not equate printed gamebooks with released RPG procedures or allocate aggregate sponsorships.",
             ["https://alkonost-editions.com/"]),
    211032:("excluded",127,"Author's original sets the play in the player's imagination; narrative advances by answering questions assigned to standard-card draws. Original description paragraphs 7–10 gives the procedure, with no geographic movement mechanic in the financed proposal.",[]),
    206575:("excluded",66,"The offer comprises illustrations of 30 creatures and 20 characters for use as references or collectibles. Original description paragraphs 1–8 specifies the entire product.",[]),
}
frames={r["native_id"]:r for line in (root/"captures-snapshot.ndjson").open() if (r:=json.loads(line))}
out=[]
for ident,(status,expected,witness,external) in records.items():
    record=frames[ident]
    assert record["supporters_count"]==expected
    out.append({"native_id":ident,"platform":"Ulule","title":record["title"],"status":status,
                "gross_sponsorships":expected,"numeric_rating_eligible":False,
                "canonical_url":record["canonical_url"],"source_sha256":record["body_sha256"],
                "launch_utc":record["launch_utc"],"evidence":witness,
                "sources":[record["canonical_url"],record["source_url"],*external]})
(root/"regional-evidence.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
notes={
    220925:"Exact series, distinct issues #1/#2 versus #2/#3.",
    123539:"Distinct printed children's books, campaign labels show volumes 2 and 3 on their respective dates.",
}
pairs = list(csv.reader((root/"alias-candidates.tsv").open(),delimiter="\t"))
holds={int(a) for a,*_ in pairs if int(a) not in notes}
reason="Rapprochement de titre ou de route sans preuve de changement de campagne ou d’objet."
(root/"alias-evidence.json").write_text(json.dumps([
    {"native_id":int(a),"related_native_id":int(b),"match":kind,"dates":[d1,d2],"titles":[t1,t2],
     "status":"hold" if int(a) in holds else "distinct","reason":notes.get(int(a),reason)}
    for a,b,kind,d1,d2,t1,t2 in pairs
],ensure_ascii=False,indent=2)+"\n")
manual=root/"manual.tsv"
items=[line for line in manual.read_text().splitlines() if int(line.split("\t",1)[0]) not in holds]
items.extend(f"{ident}\t0\t-1\thold\t{reason}" for ident in sorted(holds))
manual.write_text("\n".join(items)+"\n")
