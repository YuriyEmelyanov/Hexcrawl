"""Save reviewed native-alias relationships for the exact Ulule output."""
import json
from pathlib import Path

root = Path(__file__).parent
keep = {
    136778:"Deuxième tome de la bande dessinée Money Shot; les tomes voisins ont leur propre objet d’impression.",
    146165:"Troisième volet original de Money Shot, avec des exemplaires distincts des tomes 1, 2 et 4.",
    153509:"Le double programme d’édition propose Orphan et Starseeds 2, différents des titres des autres doubles programmes.",
    161667:"Le tome 2 d’Insania est distinct du tome 3.",
    174520:"Le financement porte sur le tome 2 de Road to Senthar. Les titres associés portent sur les tomes 1 et 3.",
    198558:"Les Côtes sanglantes est le deuxième roman. Le premier s’intitule L’Ordre de la Croix d’argent.",
    227354:"Le titre de la campagne et la box identifient le troisième tome et non le deuxième.",
    227403:"Le projet porte sur le dixième voyage d’un auteur documentant les 47 préfectures; Alt URL does not establish a shared launch.",
    196741:"La fiche désigne le tome 3; la campagne rapprochée porte sur le tome 2.",
    203704:"Forsaken Isles et Doomed Run sont des compléments identifiés séparément de la première édition française de Set A Watch.",
    27645:"Lancement de 2015: évaluation à mi-janvier et en juillet 2016. La collecte suivante de mai 2016 finance le cycle suivant, encore en cours de rapprochement.",
    187559:"Le quatrième album du Chat de Greg a ses propres caractéristiques d’édition.",
    176733:"La salve 4 de Love and Rockets désigne un ensemble publié séparément.",
    156615:"La salve 3 de Love and Rockets désigne un ensemble publié séparément.",
    138127:"Premier ensemble de l’intégrale Love and Rockets, distinct des salves suivantes.",
    160862:"Numéro initial du fanzine d’exploration du vivant, dont le numéro 2 a un titre différent.",
    157992:"Le deuxième album du Chat de Greg a ses propres caractéristiques d’édition.",
    73229:"Il s’agit de la quatrième édition de la course, la campagne précédente annonce la troisième.",
    50206:"La campagne couvre l’expédition 2017, et non les fouilles de 2018 ou 2019.",
    44689:"Campagne de vente du miel de la saison 2016, souscription ultérieure au projet de création du programme de ruches urbaines.",
    34612:"Tirage annoncé du tome 2 de Shinobi Iri, différent du troisième tome.",
}
hold = {
    38438:([27645],"Deux collectes financent des ateliers proches par la même opération. Identifier les actions financées et les dates."),
    132329:([111573],"Même titre de collection jeunesse; identifier les albums promis par chaque collecte."),
    227403:([122],"Les deux campagnes proposent des produits de voyage au Japon. L’objet exact de l’ancienne collecte n’a pas été retrouvé."),
    189110:([232772],"Même marque et protections de talon Krippit; confirmer les produits et dates avant décision."),
    203850:([145616],"Deux campagnes Hokus Pokus chez le même éditeur; comparer la liste des albums."),
    219654:([227294],"Même saga, les conditions des offres restent à rapprocher."),
}
out = []
for line in (root / "alias-candidates.tsv").read_text().splitlines():
    a,b,signal,d1,d2,t1,t2 = line.split("\t")
    a,b=int(a),int(b)
    if a not in hold:
        out.append({"native_id": a,"related_native_id": b,"signal": signal,"launch_dates": [d1,d2],
                    "titles": [t1,t2],"status":"distinct","basis":keep[a]})
out.extend({"native_id":i,"related_native_ids":p,"status":"hold","basis":r} for i,(p,r) in hold.items())
(root / "alias-evidence.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
