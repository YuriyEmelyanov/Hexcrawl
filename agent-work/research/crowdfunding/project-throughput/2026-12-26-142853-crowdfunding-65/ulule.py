"""Find specifically declared real-world offers in the guarded Ulule corpus."""
import json,re,sys
from collections import Counter
from pathlib import Path
terms={
 "Enregistrement musical identifié":r"premier single|sortie de (?:notre|mon|leur) album|album (?:acoustique|de chansons|de musique)|nouvel album|second album|pressage (?:du|de notre) disque|enregistrement (?:d['’]un|en studio)|sortie (?:de l['’]ep|du premier ep)|clip (?:officiel|vidéo|musical)|cd (?:de musique|audio)|album de jazz",
 "Production audiovisuelle identifiée":r"projet de documentaire|réalisation (?:du|d['’]un|de notre|de mon) documentaire|film (?:documentaire|de fin d['’]études|de fiction|d['’]animation)|festival (?:du film|de cinéma)|film indépendant|série documentaire|reportage (?:vidéo|photographique|documentaire)|série télévisée|réalisation d['’]un film",
 "Spectacle vivant":r"comédie musicale|concert (?:de musique|acoustique|de rock|classique)|spectacle (?:de théâtre|de cirque|humoristique|vivant|de rue)|festival (?:de théâtre|de danse|de cirque|de concerts|de chanson|de musiques)|pièce (?:comique|contemporaine)|compagnie de (?:théâtre|danse)|salon (?:du livre|des arts)|festival d['’]avignon",
 "Édition identifiée":r"recueil (?:poétique|de poésie|de nouvelles|de recettes|de textes)|roman (?:historique|policier|graphique)|livre (?:de pâtisserie|de voyage|illustré|d['’]art|jeunesse|de poésie|de cuisine|sur la musique|de croquis)|magazine (?:indépendant|féminin|culturel|musical)|publication (?:du|d['’]un) roman|revue (?:culturelle|littéraire|de poésie)|carnet de voyage|guide de recettes|livret pédagogique",
 "Restauration et agriculture":r"brasserie artisanale|bière artisanale|food.?truck|boulangerie (?:artisanale|bio|de quartier)|pâtisserie (?:artisanale|végétale)|salon de thé|épicerie (?:solidaire|bio|vrac|de quartier|fine)|restaurant (?:végétarien|végétal|végane|solidaire)|café (?:associatif|culturel)|fromagerie (?:artisanale|fermière)|ferme (?:maraîchère|urbaine|pédagogique|bio)|maraîchage (?:bio|biologique)|production (?:de miel|de légumes)|micro.?brasserie|marché (?:bio|de producteurs)|potager (?:collectif|urbain)|camion (?:pizza|restaurant)|bûche de noël|panier (?:de légumes|gourmand)|biscuiterie",
 "Activité artisanale":r"céramique (?:artisanale|contemporaine)|bijoux (?:en argent|faits main|artisanaux)|maroquinerie (?:artisanale|française)|atelier (?:de sérigraphie|de maroquinerie|de tissage|de menuiserie|d['’]ébénisterie)|savons (?:artisanaux|surgras)|bougies (?:parfumées|artisanales)|meubles (?:en bois|recyclés)|produits (?:cosmétiques|ménagers)|cosmétiques (?:bio|naturels)|production de vêtements|vêtements (?:éthiques|recyclés)|chaussures (?:artisanales|écoresponsables)|sacs (?:en cuir|en toile)|linge de maison",
 "Infrastructure et accompagnement":r"jardin (?:collectif|solidaire|thérapeutique)|centre (?:d['’]hébergement|de rééducation|de formation)|maison (?:de santé|d['’]édition|de retraite)|bibliothèque (?:municipale|scolaire|associative)|atelier (?:de réparation|de recyclage)|salle (?:de musique|de concert)|studio (?:photo|de répétition)|dispensaire (?:médical|vétérinaire)|association (?:sportive|humanitaire)|voyage (?:scolaire|humanitaire)|formation (?:professionnelle|musicale)|micro.?crèche|club (?:de rugby|de football|sportif)|championnat (?:de france|de france)|stérilisation des chats|protection des animaux",
}
protect=re.compile(r"\b(?:animations? ludiques?|escape|jeux?|joueurs?|games?|rpg|rôlist\w*|gaming|fantas\w*|fiction interacti\w*|puzzle|énigmes?|histoires? dont vous|immersive|univers imaginaire|hex\w*)\b",re.I)
verb=re.compile(r"\b(?:financ\w*|cré\w*|pour|lanc\w*|sout\w*|premier|deuxième|sortie|aid\w*|ouvert\w*|projet|édit\w*|réalis\w*|produi\w*|album|spectacle|construct\w*|ouvr\w*|notre|nous|collection|nouveau|nouvelle)\b",re.I)
counts=Counter()
patterns=[(k,re.compile(r"\b(?:"+expr+r")\b",re.I)) for k,expr in terms.items()]
f=Path(sys.argv[1])
for line in f.read_text().split("\n"):
    if not line: continue
    r=json.loads(line)
    if protect.search(r["title"]+" "+r["pitch"]): continue
    for cat,rule in patterns:
        if (hit:=rule.search(r["pitch"])) and verb.search(r["pitch"]):
            counts[cat]+=1
            print(json.dumps({**r,"rule":cat,"matched_offer":hit.group(),"status":"excluded_explicit_non_target_offer"},ensure_ascii=False))
            break
print(counts,file=sys.stderr)
