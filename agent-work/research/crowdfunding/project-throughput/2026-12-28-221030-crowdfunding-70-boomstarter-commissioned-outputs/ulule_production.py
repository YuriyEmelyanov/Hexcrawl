"""Credit identifiable Ulule tangible production with original narrative and funding use."""
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import html
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

from reconcile import replay, record_identity, route


def clean(text):
    text=html.unescape(re.sub(r"<[^>]*>", " ",text or ""))
    return " ".join("".join(c for c in unicodedata.normalize("NFKD",text.casefold()) if not unicodedata.combining(c)).replace("’","'").split())


def word(pattern):
    return re.compile(r"\b(?:"+pattern+r")\b")


RISK=word(r"hex\w*|jeu\w* de (?:role|societe|cartes|plateau)|jeu interactif|plateau de jeu|tabletop|rpg|"
          r"gamebook|livre dont vous etes|d&d|dnd|cartograph\w*|carte (?:du monde|regionale|pour le jeu)|"
          r"cartes a jouer|figurines? de jeu|univers interactif|jeu video|scenario de jeu|escape game|"
          r"murder party|fiction interactive|livre.jeu|atelier ludique|serious game|ludotheque|"
          r"jeu de piste|application ludique|terrain de bataille|narration collaborative|country hex")
BUDGET=word(r"financ\w*|budget|cout\w*|frais|depens\w*|collecte|fonds|argent|contribu\w*|"
            r"permettra|servira|pourra|investi\w*|participer|acheter|achat|payer|"
            r"location|indispensable|a hauteur|aide|produire|realiser|editer|remuner\w*|\d+ euros?")
RED_FLAGS=word(r"nouvelle edition du meme|republication|annulation|remplacer la premiere|"
               r"retrouvez la nouvelle campagne|collecte identique|autre page de collecte|"
               r"ancien financement|changement de page|relancement de la collecte")

# Permanent local equipment and event costs each support a concrete creator
# objective that can be inspected without deducing intent from category codes.
MEDIA = (
 ("single_recording",r"chansons?|morceaux|musiciens?|chanteur|studio|sons?|artistes?|ensemble|rythm\w*",
  r"(?:(?:enregistr\w*|produi\w*|sortie|realisa\w*|pressage|fabric\w*) .{0,55}(?:notre|mon|leur|un|du|premier|deuxieme|nouvel) (?:nouveau |premier |premiere |second |vrai )?(?:album|ep|cd|vinyle|disque)|(?:notre|mon|son) (?:nouvel|nouveau|premier|second|deuxieme) (?:album|ep|disque))",
  r"enregistr\w*|mixage|master\w*|pressage|studio|artwork|duplication|impression de jaquettes|cachet des musiciens|"
  r"composition|gravure du disque|fabrication du cd|prises de son"),
 ("short_or_feature_film",r"cinema|synopsis|realisateur|documentaire|cinematograph\w*|scenar\w*|acteurs?|comediens?|"
  r"monteur|lumiere|scenes?|tournage|images?|camera",
  r"court.metrage|long.metrage|film documentaire|court documentaire|film de fiction|serie documentaire|"
  r"documentaire de|premier film|film d.animation|notre film",
  r"tournage|af[f]?iches?|location de materiel|location d.une camera|cachets? des comediens|"
  r"post.production|location decors?|transport de l.equipe|costumes|montage|mixage|d[eé]fraiement|"
  r"projection|festival|etalonnage|techniciens|repas de l.equipe"),
 ("linear_print_distributed",r"livre|roman|album|littera\w*|recueil|auteur|edition|numero|poesie|lecteur\w*|enfants|pages",
  r"bande dessinee|roman graphique|roman historique|roman fantastique|"
  r"livre pour (?:enfants|la jeunesse)|livre jeunesse|album jeunesse|notre livre|mon livre|"
  r"editer (?:mon|notre|ce) (?:livre|roman|ouvrage)|publier (?:mon|notre|ce) (?:livre|roman)|"
  r"recueil de (?:poemes|poesie|nouvelles|temoignages)|carnet de voyage|revue photographique|photolivre",
  r"impression|publication|reliure|couverture|frais de port|illustrations?|tirage|"
  r"numerisation|graphiste|editeur|mise en page|correction|diffusion aux libraires|distribution|"
  r"catalogue|isbn|fabrication du livre"),
 ("located_event_stage",r"artistes?|musiciens?|comedien\w*|spectateurs?|danseurs?|mise en scene|salle|scenes?|public|"
  r"chorale|musique|representation|repetition|exposition|galerie|theatre",
  r"notre spectacle|notre (?:nouvelle |premiere )?(?:piece de theatre|production theatrale|"
  r"tournee musicale|representation|comedie musicale)|piece de theatre|festival de (?:musique|danse|theatre|cinema)|"
  r"concert de (?:jazz|musique|rock)|spectacle de (?:danse|cirque|marionnettes)|"
  r"exposition (?:de photographies|photographique|de peintures)|concert caritatif|cabaret burlesque",
  r"location|eclairage|cachets?|frais de communication|billetterie|impression|materiel de musique|"
  r"sonorisation|repetitions?|decor\w*|costumes|assurance|deplacements?|transport|affiches|programme|vernissage|"
  r"accrochage|encadrement|tirage|catering|logistique"),
 ("discrete_community_work",r"commune|village|ville|habitants|benevoles|associa\w*|artisan\w*|scolair\w*|"
  r"ecole|locaux|quartier|centre social|public|familles|formation",
  r"atelier de couture|atelier de ceramique|atelier de poterie|jardin partage|jardin collectif|bibliotheque scolaire|"
  r"epicerie solidaire|cantine solidaire|distribution (?:de repas|de fournitures scolaires)|"
  r"amenagement (?:de la bibliotheque|de notre local|d.une salle de classe)|reparation du toit de l.ecole|"
  r"construction (?:de latrines|de toilettes|d.un puits|d.une bibliotheque|d.une salle de classe)|"
  r"recyclage des dechets",
  r"fournitures|amenag\w*|mat[ée]ri\w*|plantes|semences|livres|outillage|"
  r"etageres|livraison|location|equiper|renovation|meubles|plomberie|toiture|installation|isolant|"
  r"machines?|structures?|etablis|parcelles|composteur|cuvettes"),
 ("food_handcraft",r"recettes?|ingredi\w*|locale?s?|bio|consommation|clients?|fabrication|artisanal\w*|"
  r"production|cuisson|cuire|prepar\w*|chocolat|juste prix|pate|cuisine|agriculteur",
  r"boulangerie artisanale|patisserie artisanale|brasserie artisanale|microbrasserie|"
  r"restaurant solidaire|biscuiterie|chocolaterie|boutique de produits locaux|epicerie (?:fine|bio)|"
  r"fromagerie|conserverie|food truck|torr[eé]faction|bar a jus|traiteur vegan|traiteur vegetal",
  r"four|main d.oeuvre|materiel de cuisine|ustensiles|refrigerateur|local|livraison|amenag\w*|"
  r"cuisine professionnelle|premiere production|achat des ingredients|achat de farine|conditionnement|"
  r"emballages?|fabrication|frais d.installation|equipements?|ingredients|produits frais|banque alimentaire|frais de transport"),
)
RULES=[(k,word(a),word(b),word(c)) for k,a,b,c in MEDIA]


def test(row):
    story=clean(row.get("campaign_description") or row.get("project_description"))
    uses=clean(row.get("campaign_uses") or row.get("project_uses"))
    title=clean(row.get("title"))
    pitch=clean(row.get("pitch"))
    if len(story)<120 or len(uses)<30:
        return None
    full=" ".join((title,pitch,story,uses,*(clean(x.get("description")) for x in row.get("public_reward_descriptions") or [])))
    if RISK.search(full) or RED_FLAGS.search(full):
        return False
    if not BUDGET.search(uses):
        return None
    out=[]
    for group, production,item,spend in RULES:
        main=(item.search(title+" "+pitch+" "+story[:2200]))
        operation=next((x for x in production.finditer(story) if main and x.group()!=main.group()),None)
        cost=spend.search(uses)
        if main and cost and operation:
            out.append((group,main.group(),operation.group(),cost.group(),uses[max(0,cost.start()-35):cost.end()+48]))
    return out[0] if len(out)==1 else None


def main(repo, prev, output, *sources):
    _, reviewed=replay(repo,prev)
    with gzip.open(output/"legacy-other-credited-native.json.gz","rt") as s:
        history={int(n) for n in json.load(s).get("Ulule",[]) if str(n).isdigit()}
    reviewed |= {("Ulule",n):None for n in history}
    seen, state, matches, risky = defaultdict(set),{},defaultdict(dict),set()
    stats={}
    for path in sources:
        totals=Counter()
        for pos,line in enumerate(path.open(),1):
            row=json.loads(line)
            if row.get("status")!="retrieved" or not row.get("native_id") or not row.get("launch_utc"):
                continue
            row["platform"]="Ulule"
            key, url=record_identity(row,path)
            if key in reviewed:
                continue
            if not (row.get("body_hash") or row.get("body_sha256")):
                continue
            if not row.get("archive") and not row.get("previous_source"):
                continue
            identity=route(key,url)
            if not identity[1]:
                continue
            seen[key].add((identity,row["launch_utc"][:10]))
            state.setdefault(identity,set()).add(key)
            totals["eligible"]+=1
            if proof:=test(row):
                totals["matched"]+=1
                matches[key].setdefault(proof[0],(path.name,pos,row,proof))
            elif proof is False:
                risky.add(key)
        with path.open("rb") as f:
            stats[str(path)]={"sha256":file_digest(f,"sha256").hexdigest(),"counts":dict(totals)}
    found=defaultdict(list)
    withheld=Counter()
    for key,candidates in matches.items():
        identity=seen[key]
        if len(identity)!=1 or len(candidates)!=1 or key in risky or len(state[next(iter(identity))[0]])!=1:
            withheld["conflicting_scope_or_identity"]+=1
            continue
        path,pos,row,(rule,obj,activity,cost,excerpt)=next(iter(candidates.values()))
        fields=("platform","native_id","title","launch_utc","canonical_url","source_url","archive","offset","body_hash",
                "body_sha256","previous_source","batch_position")
        found[rule].append({**{k:row.get(k) for k in fields},"frame":path,"frame_row":pos,"rule":"ulule_funded_production_"+rule,
                            "offer":obj,"creator_activity":activity,"cost":cost,"budget_excerpt":excerpt,"verdict":"excluded"})
    with (output/"original-ulule-production-decisions.ndjson").open("w") as stream:
        for records in found.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(72)
    audit=dict(frames=stats,eligible_native_ids=len(seen),accepted={k:len(v) for k,v in found.items()},
               holds=withheld,samples={k:rng.sample(v,min(15,len(v))) for k,v in found.items()})
    (output/"original-ulule-production-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
