"""Preserve the consistency review of named Ulule campaign pairs."""

import json
from pathlib import Path

root = Path(__file__).parent
keep = {
    227439:"Troisième numéro d’un journal. Le premier lancement date de 2025 et ne proposait pas ce numéro.",
    221871:"Volume 6 des Carnets de Juliette et Pauline. Le volume 5 est explicitement nommé et proposé séparément.",
    236513:"Le format manga et le numéro imprimé désignent le tome 4. Le lancement rapproché porte sur le tome 3.",
    218057:"Le quatrième volume est nommé dans le descriptif et dans l’objet d’impression. Les routes comparées portent sur les volumes 2 et 3.",
    203974:"Money Shot 4 correspond au quatrième tome de la série et à ses finitions. Les trois routes rapprochées correspondent aux tomes précédents.",
    201190:"Le titre édité, Greniers, diffère de Biorégions. Le texte identique est une présentation générique de la collection.",
    200080:"Salve 6 propose son trio d’albums, explicitement distingué par numéro des autres salves.",
    191200:"Salve 5 propose sa sélection d’albums et son édition numérotée, distincte des autres salves.",
    123385:"Le livre de l’illustrateur Erlé Ferronnière est intitulé Fées & Merveilles. Les deux autres descriptifs réemploient la formule de présentation pour des livres aux titres et offres différents.",
    199770:"Le budget finance l’impression de The Molly Maguires, tome 2. Les rapprochements visent le lancement initial et le troisième tome.",
    196215:"La présentation précise le titre du troisième tome, Petit-héros au Lac Long des Muandes. La route de 2019 correspond au livre initial.",
    193516:"Le financement porte sur la production de l’épisode 2, le lancement rapproché sur l’épisode 3.",
    194942:"Le financement propose les tomes 2 et 3. Le premier lancement porte sur l’album initial.",
    193790:"Le premier objet imprimé est une chronique illustrée des JO de 2024. Le second titre et ses contreparties concernent une chronique différente parue en 2025.",
    153862:"Cartes des critères heuristiques destinées aux professionnels UX, distinctes des cartes sur les biais cognitifs.",
    119614:"La restauration concerne la statue de Varaize. L’autre projet concerne des reliques conservées à l’abbaye de Bassac.",
    20948:"Le lancement finance le livre de règles et ses composants de 2014. La campagne de 2015 porte sur le produit de figurines, comme le précise son intitulé.",
}
holds = {
    120576:([63246],"Même nom du lieu, détail de la continuité d’identité insuffisant."),
    174099:([48323,111323,192905],"Titre générique; le nom du film ou de sa production n’est pas précisé."),
    200464:([178069],"Même titre de jeu d’oracle, correspondance d’édition incertaine."),
    175328:([183265],"Deux phases de la même série de cartes. La différence de produit reste à confirmer."),
    197512:([196729,198266],"Lots rapprochés d’éditions de tête. Comparer les volumes de chacun."),
    223306:([193058],"Comparaison du détail des deux intégrales Tibet à terminer."),
    226568:([206921],"Mêmes albums Franka proposés par éditions. La portée de l’offre reste à comparer."),
    230216:([193439],"Titre et objet musical proches; comparer les projets Libélula et Libelula Ryde."),
}
pairs = []
for line in (root / "alias-candidates.tsv").read_text().splitlines():
    a,b,signal,date_a,date_b,title_a,title_b = line.split("\t")
    pairs.append({"native_id":int(a),"related_native_id":int(b),"signal":signal,
                  "launch_dates":[date_a,date_b],"titles":[title_a,title_b],"disposition":"distinct",
                  "basis":keep[int(a)]})
for ident, (peers, reason) in holds.items():
    pairs.append({"native_id":ident,"related_native_ids":peers,"disposition":"hold","basis":reason})
(root / "alias-evidence.json").write_text(json.dumps(pairs,ensure_ascii=False,indent=2)+"\n")
