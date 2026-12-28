"""Find unambiguous original authored offers with an independent budget witness."""
import csv
import json
from pathlib import Path
import re
import sys
from ulule_production import clean

root=Path(sys.argv[1])
modes=[
    ("Non-interactive documentary or filmed report", r"film documentaire|court.m[eé]trage documentaire|documentaire audiovisuel|serie documentaire|reportage video|webdocumentaire|documentaire de (?:52|90) minutes", r"frais de tournage|frais de montage|lieu\w* de tournage|materiel de tournage|frais de post.production|materiel video|location d.une camera|achat d.un appareil photo|defraiement des comediens|montage video|sous.titrage"),
    ("Filmed fiction with an authored shoot",r"court.metrage|long.metrage|pilot[e]? de (?:la|notre|une) serie|film de fiction|serie televisee|web.serie|film d.animation|bande.annonce du film",r"location des lieux de tournage|lieu de tournage|materiel de tournage|frais de tournage|decor\w* et costume\w*|post.production|location de camera|defraiement des comediens|prises de son|chef operateur|repas de l.equipe|tournage et le montage|maquillage et coiffure|cachet des comediens"),
    ("Physical publication of specific narrative or visual art",r"recueil de (?:poesies?|poemes?|nouvelles)|album de photographies|livre de photographies|photo.livre|livre de portraits|roman historique|roman policier|roman autobiographique|carnet de voyage|beau livre photo|livre de recettes",r"frais d.impression|impression des livres|impression du livre|impression et reliure|cout d.impression|tirage de [0-9]+ exemplaires|imprimer [0-9]+ exemplaires|frais de mise en page|frais de correction|travail d.impression|impression du manuscrit|livres imprimes"),
    ("Recording and production of a music release",r"album de (?:jazz|chansons|rock|musique classique|metal|rap)|disque vinyle|premier album|nouvel album|second album|deuxieme album|ep de [0-9]+ titres|sortie de notre album|album solo",r"frais de mixage|frais de mastering|frais d.enregistrement|pressage des vinyles|pressage des cd|pressage du cd|mixage et mastering|location du studio|enregistrement en studio|duplication des cd|mastering de [0-9]+ titres|cachet des musiciens|mixage de l.album|pressage \+sdrm"),
    ("Physical arts event or performance",r"representation theatrale|compagnie de theatre|piece de theatre|spectacle de danse|spectacle de cirque|exposition photo|exposition de photographies|exposition de peinture|festival de musique|festival de theatre|festival de cirque|spectacle vivant|festival de cinema",r"location de la salle|location de salle|location d.une salle|location du theatre|location de la scene|frais de representation|remuneration des artistes|montage de l.exposition|tirages? photographiques?|cachets des|frais techniques du spectacle|billetterie|decor\w* et costume\w*|frais de deplacement des artistes|location de materiel de sonorisation"),
    ("Physical school journey or association trip",r"voyage scolaire|voyage de classe|voyage pedagogique|sejour linguistique|colonie de vacances|stage a l.etranger|sejour humanitaire|sejour solidaire|chantier humanitaire|trek solidaire|sortie scolaire|classe de mer",r"billets? d.avions?|billets? de train|frais de deplacement|frais de transport|logement et nourriture|location du mini.bus|location d.un minibus|transport en car|frais d.hebergement|paiement du logement"),
    ("Real competitive sport or race",r"championnat de france de|championnat du monde de|championnats de france d|raid automobile|semi.marathon|4l trophy|mini transat|tournoi international de|championnat national de",r"frais d.inscription|inscription a la course|participation a la course|location des poneys|deplacement\w* aux|location voilier|location de la voiture|preparation de la voiture|carburant|transport du bateau|assurance du bateau"),
    ("Production or physical outfitting of food premises",r"food truck|boulangerie artisanale|microbrasserie|ferme maraichere|ouverture d.un restaurant|ouverture d.un cafe|epicerie solidaire",r"materiel de cuisine|four professionnel|achat des ingredients|amenagement du local|valeur du camion|achat du camion|loyer du local|materiel frigorifique|materiel de brasserie|cuves de fermentation|refrigerateur|equipement de cuisine"),
    ("Actual school or communal infrastructure",r"salle de classe|bibliotheque scolaire|cantine scolaire|maison d.assistantes maternelles|centre d.accueil de jour|jardin partage|jardin pedagogique",r"mobilier scolaire|achat de mobilier|achat des meubles|tables et chaises|achat de semences|achat de plants|fournitures scolaires|mobiliers? pour enfants|achat de meubles de cuisine|budget des travaux"),
    ("Physical apparel prototypes or specific garment manufacture",r"collection de vetements|creation textile|marque de vetements|ligne de vetements|collection printemps.ete|collection automne.hiver|vetements de grossesse|vetements pour enfants",r"impression textile|achat de tissu|cout des prototypes|coupe et confection|prix du tissu|prototype de robe|matieres premieres made in france|materiel de couture|frais de confection|creation de patrons"),
]
rules=[(label,re.compile(r"\b(?:"+out+r")\b"),re.compile(r"\b(?:"+cost+r")\b")) for label,out,cost in modes]
guard=re.compile(r"\b(?:jeu de r[oô]le|jdr|ttrpg|hexcrawl|hexagones?|g[eé]n[eé]rateur de cartes|donjons? et dragons?|ludoth[eè]que|livre.jeu|livre dont vous [eê]tes|livre interactif|donjon & dragon|jeux de plateau|jeu de figurines|jeu d.aventure|accessoires de jeu|il s.agit d.un jeu|jeux de soci[eé]t[eé])\b")

rows={r["position"]:r for r in map(json.loads,(root/"ulule-itemized-candidates.ndjson").open())}
sources={}
for i,row in rows.items():
    for key,origin in row["sources"].items():
        sources.setdefault(origin["file"],{})[origin["row"]]=(i,key)
found={}
skipped=set()
for path, indices in sources.items():
    for pos, original in enumerate(map(json.loads,Path(path).open()),1):
        if pos not in indices:
            continue
        i,key=indices[pos]
        author=clean(original.get("campaign_description") or original.get("project_description"))
        budget=clean(original.get("campaign_uses") or original.get("project_uses"))
        name=clean(rows[i]["title"]+" "+rows[i]["pitch"])
        if guard.search(" ".join((name,author,budget))):
            skipped.add(i)
            continue
        options=[]
        for label,out,cost in rules:
            scope=out.search(name+" "+author[:1400])
            witness=cost.search(budget)
            if scope and witness:
                options.append((label,scope.group(),witness.group()))
        if options:
            found.setdefault(i,{})[key]=options[0]
if __name__=="__main__":
    with (root/"ulule-rule-candidates.tsv").open("w") as stream:
        writer=csv.writer(stream,delimiter="\t",lineterminator="\n")
        for i,proofs in sorted(found.items()):
            if len(proofs)==len(rows[i]["sources"]) and i not in skipped and len(set(proofs.values()))==1:
                writer.writerow((i,*next(iter(proofs.values()))))
