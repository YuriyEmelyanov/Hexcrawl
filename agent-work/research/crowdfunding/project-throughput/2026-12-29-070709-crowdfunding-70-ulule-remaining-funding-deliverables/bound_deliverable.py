"""Recognize explicit non-game campaign deliverables in the author's own framing."""
import re
from format_rules import STRONG
from concrete_offer import propose
from named_offer import evidence as named
from explicit_scope import evidence as explicit
from funded_objects import evidence as funded

def compile_words(pattern):
    return re.compile(r"\b(?:"+pattern+r")\b")

# A mention of play in a film or public event can be incidental. Explicit
# tabletop, map and RPG offer terms trigger human review anywhere in the record.
REGIONAL_OR_PLAYABLE = compile_words(
    r"hexcrawl\w*|hexmap\w*|hexag\w*|regional maps?|cartograph\w*|carte de regions?|"
    r"roleplay\w*|rolist\w*|jeux? de roles?|jeux? de societe|jeux? de cartes|jeu de plateau|"
    r"jdr|ttrpg|rpg|gamebook|livres?[ -]jeux?|donjons?|dungeons?|figurines?|miniatures?|"
    r"cartes? de jeu|scenario[s]? de jeu|supplement de jeu|regles de jeu|"
    r"playable|jouable|wargames?|dnd|d20|rollenspiel|jeux? narratifs?|role playing|wargame"
)
ALIAS=compile_words(r"prolongation\w*|reapprovisionnement|relaunch\w*|seconde campagne|premiere campagne precedente|financement precedent|nouveau financement|refinanc\w*")
ACTIONS=compile_words(
    r"cette (?:campagne|collecte) (?:vise|finance|permettra|servira|est destinee|a pour but)|"
    r"le financement (?:vise|est destine|permettra|servira)|"
    r"c.est (?:un|une|mon|ma|notre) |nous (?:lancons|publions|financons|proposons)|"
    r"precommande\w*|prevente\w*|j.ai (?:cree|ecrit|compose|realise)|"
    r"l.argent (?:recolte|collecte)|votre (?:soutien|aide) (?:servira|permettra)|"
    r"manufactur\w*|fund\w*|pledge\w*|film (?:is|was)|"
    r"financer|publier|financiar|publicar|finanzier\w*"
)
COMBO = {
    "fixed_prose_or_comics": (
        r"roman (?:historique|policier|jeunesse|illustre|de sf|fantasy|d.aventures|d.amour|initiatique|de fantasy)|roman graphique|bande dessinee|recueil (?:de nouvelles|de poesie|de poemes)|livre d.illustrations|livre de cuisine|livre de recettes|livre[s]? pour enfants|livre[s]? de photographies|artbook|light novel|comic book|poetry book|cookbook",
        r"frais d.impression|imprimer|impression|exemplaires?|tirage|reliure|dedicac[eé]\w*|mise en page|couverture[s]? cartonn\w*|album broche|format broche|format relie|a5|a4|printing|press run"
    ),
    "fixed_recording": (
        r"album musical|album de [a-z]+|single musical|premier single|premier album|nouvel album|premier ep|nouvel ep|premier disque|nouveau disque|clip musical|clip video|podcast audio",
        r"pressage|mixage|mastering|enregistrement|micros?|montage sonore|studio|vinyles?|credit musical|pochette|disques? audio|podcast|mp3|wav"
    ),
    "fixed_filmed_work": (
        r"court[ -]?metrage|long[ -]?metrage|film de fiction|film documentaire|court documentaire|film d.animation|documentaire audiovisuel|serie d.animation|web[ -]?serie|video documentaire|short film|feature film|cortometraggio|cortometraje",
        r"tournage|montage|sous.titres?|post.production|acteurs?|comediens?|cam[eé]ras?|cachets|costumes|decors|projection|cameraman|director of photography|filming"
    ),
    "physical_live_performance": (
        r"piece de theatre|comedie musicale|spectacle de danse|spectacle de rue|spectacle de cirque|spectacle de marionnettes|festival d.avignon|festival de musique|festival de jazz|festival de theatre",
        r"cachets?|location de salle|decors|costumes|artistes|comedien\w*|representation\w*|spectateurs?|spectacle|repetition|sons et lumieres"
    ),
    "physical_named_premises": (
        r"salon de coiffure|restaurant|brasserie artisanale|epicerie|boulangerie|patisserie|chocolaterie|cafe associatif|salon de the|food.?truck|centre equestre|atelier de ceramique|atelier de poterie",
        r"locaux|cuisine|ameublement|travaux|renovation|bail|local commercial|materiel de cuisine|amenagement|four professionnel|eclairage|equipement de cuisine|materiel de cuisson|ouverture|reouverture|mobiliers?"
    ),
    "real_sports_or_travel_event": (
        r"mini.transat|rallye aicha des gazelles|rallye humanitaire|tro\w*ee roses des sables|tour du monde a velo|championnat de judo|championnat de karate|triathlon|4l trophy|course nautique|aventures humanitaires?",
        r"billet\w* d.avion|hebergement|frais d.inscription|carburant|transport|voilier|equipage|voyage|etapes|course|deplacement|velo|kayak|rallye"
    ),
}
COMBO={fam:(compile_words(a),compile_words(b)) for fam,(a,b) in COMBO.items()}
 
def evidence(headline, paragraphs, funding, rewards, normalize):
    story=[normalize(headline),*map(normalize,paragraphs)]
    costs=[normalize(s) for s in funding]
    offers=[normalize(s) for s in rewards]
    text=" ".join([*story,*costs,*offers])
    if REGIONAL_OR_PLAYABLE.search(text) or ALIAS.search(text):
        return None
    if offer:=propose([headline,*paragraphs],funding,rewards,normalize) or named(headline,paragraphs,funding,rewards,normalize) or explicit(headline,paragraphs,funding,rewards,normalize) or funded(headline,paragraphs,funding,rewards,normalize):
        return offer
    found=[]
    for family,(subject,detail) in COMBO.items():
        anchor=subject.search(story[0])
        if anchor:
            proof=next(((k,m.group()) for k,s in enumerate(costs[:24]) if (m:=detail.search(s))),None)
            if proof:
                k,m=proof
                found.append((family,0,k,anchor.group(),m,None))
                continue
            proof=next(((i,m.group()) for i,s in enumerate(offers[:24],1) if (m:=detail.search(s))),None)
            if proof:
                i,m=proof
                found.append((family,0,-1,anchor.group(),m,i))
                continue
        direct=next(((j,m.group()) for j,s in enumerate(story[1:12],1) if ACTIONS.search(s) and (m:=subject.search(s))),None)
        if not direct:
            continue
        proof=next(((k,m.group()) for k,s in enumerate(costs[:23]) if (m:=detail.search(s))),None)
        if proof:
            j,m=direct
            k,w=proof
            found.append((family,j,k,m,w,None))
    return found[0] if len(found)==1 else None
