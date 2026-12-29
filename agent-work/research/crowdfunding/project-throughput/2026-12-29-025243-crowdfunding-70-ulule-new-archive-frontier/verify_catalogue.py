"""Credit source-preview records only where the offer identifies a bounded product."""
from pathlib import Path
import json,re
from collections import Counter
from catalogue import normal
p=Path(__file__).parent
proposals={}
for f in ("catalogue-proposed.ndjson","catalogue-specific-proposed.ndjson"):
    for r in map(json.loads,(p/f).open()):proposals[r["native_id"]]=r
BLOCK=re.compile(r"\b(?:jeu video|video games?|jeu de societe|boardgame|jeu de role|rpg|relance|relanzamiento|relaunch|ludique et immersif|livre interactif|multimedia|transmedia|campagne immersive|creer votre monde|worldbuilding|atlas|geographie imaginaire|cartograph\w*|livre jeu|jeu narratif|roll and write|regles|kit du maitre|mise en scene interactive|dnd|dungeons?|donjon|donjons|tabletop|baldur.{0,4}gate|champions of|solo adventure|land of [a-z]+ rpg|geek anthology|bundle|pack decouverte)\b")
RELEASE=re.compile(r"\b(?:edition|publie|publication|reli[eé]e?s?|dorures?|impression|couverture|bo[îi]te a souvenirs|fanzine|manga|volume|recueil|bandes? dessinees?|b[.]?d[.]?|compilation|en librairie|en pages|livres? de (?:photo|recette|cuisine|poesie)|lectrices?|lire|revisitee|lecteurs?|duologie|trilogie|saga litteraire|bob et bobette|jean lorrain|precommande d.un livre|roman|romans|broadway|boek|licenciado por|libro|poetry|journal culturel|livres? a paraitre)\b")
OBJECT=re.compile(r"\b(?:courts?.metrages?|longs?.metrages?|documentai\w+|web.serie|novela|roman(?:s)?|romantasy|bd|bande dessinee|artbook|manga|recueil|anthologie|fanzine|boulangerie|chocolaterie|epicerie|restaurant|livre[s]?|album photo|jeu de 7 familles|tarot divinatoire|oracle divinatoire|de (?:52|54|78) cartes|livro|fotoboek|libro|carnet de voyage|kinderboek|comic book|graphic novel|shirt|bijoux|vetements|vinyle|album musical|premier single|enregistr\w+|album de [a-z]+|debuutalbum|ep\b|\d+ chansons)\b")
clear=[]
holds=[]
for i,r in proposals.items():
    text=normal(r["title"]+" "+r["pitch"])
    if BLOCK.search(text) or i in {238738,218621,152874,221903,229586,219209,195640,198068,210407,200776,195104,190628,199297,213981,128426}:
        holds.append(i);continue
    k=r["rule"]
    if re.match(r"tome[s]? \d",r["matched_scope"]) and not RELEASE.search(text):
        holds.append(i);continue
    if k=="archived_offer_print_or_comic" and not OBJECT.search(text) and not RELEASE.search(text):
        holds.append(i);continue
    if k=="archived_offer_music" and not OBJECT.search(text) and not re.search(r"\b(?:chansons|musique|titre[s]?|enregistrement|groupe|album|concert|single[s]?|recording)\b",text):
        holds.append(i);continue
    if k=="archived_offer_in_person_sport" and not re.search(r"\b(?:participer|engage|mobiliser|aider|participant|qualification|athlete|cycler|cyclisme|velo|club|course|entrainement)\b",text):
        holds.append(i);continue
    r["verdict"]="excluded"
    r["source_url"]=r["canonical_url"]
    r["scope_evidence"]=r["matched_scope"]
    r["decision_kind"]="archived_creator_public_offer"
    del r["decision_status"]
    clear.append(r)
(p/"catalogue-accepted.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in clear))
(p/"catalogue-extra-holds.json").write_text(json.dumps(sorted(holds))+"\n")
print(len(clear),len(holds),Counter(r["rule"] for r in clear))
