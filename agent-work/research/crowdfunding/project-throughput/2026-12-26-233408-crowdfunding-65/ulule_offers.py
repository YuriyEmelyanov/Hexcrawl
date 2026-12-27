"""Recognize stated ordinary deliverables in original short creator previews.

The patterns require a positive stated deliverable. The archived category
does not determine any verdict. Any competing project/format language is
left for reading rather than using a blank or partial match as evidence.
"""
from collections import Counter
import json
from pathlib import Path
import re
import sys
import unicodedata

def cleaned(s):
    return re.sub(r"[^a-z0-9]+"," ", "".join(c for c in unicodedata.normalize("NFKD",s.casefold())
                  if not unicodedata.combining(c))).strip()

def pattern(s):
    return re.compile(r"\b(?:"+s+r")\b")

HOLD = pattern(
    r"jdr|jeu\w*|jouer|joueurs?|game\w*|gaming|speel\w*|bord\w*|board\w*|karten\w*|"
    r"rpg\w*|r[oô]le|rolist\w*|hex\w*|univers|map\w*|scenario\w*|strategie|enigm\w*|"
    r"figurine\w*|carte\w*|deck\w*|tabletop|tarot|donjon\w*|dragon\w*|"
    r"medieval\w*|wargame\w*|volet|cinquieme|quatrieme|troisieme|deuxieme|second\w*|"
    r"annul\w*|relanc\w*|nouvell?e? campagne|nouveau projet|pour continuer|dernier jour|"
    r"integral\w*|recueil|reedition\w*|tome\w*|vol(?:ume)? [1-9]|t shirt geek|"
    r"wizards?|sorcie\w*|grimoire\w*|magie|magique|aventure\w*|legende\w*|lore|fantas\w*|"
    r"adapta\w*|inspire d|coffret|contreparties? exclusives?|mensuel|num(e|ero)ro|"
    r"licence\w*|saison\w*|episode\w*|renouvel\w*|precommand\w*|interactive?|interactif|"
    r"kit ludique|assortiment|stl|diorama|cosplay|escape|fiction son\w*"
)

RULES = [
 ("audio.release",
  r"(?:mon|notre|leur|un|le) (?:tout |prochain |nouveau |premier )?(?:album de (?:jazz|chansons|rock|musique|folk|classique|rap|comptines)|disque de (?:jazz|chansons|rock|musique|folk|classique|rap|comptines))|(?:enregistrer|enregistrons|financer|sortir|creer|realisation|creation|enregistrement|production|financement|sortie) (?:(?:de |d |pour )?(?:mon|notre|un|du|le) )?(?:(?:tout |prochain |nouveau |premier )?(?:album|ep|clip|disque|cd musical|single musical))|(?:(?:mon|notre|leur) (?:prochain |nouveau |premier )?(?:clip|album|ep))|(?:nouvel album|premier album|premier ep|nuevo disco|primer disco|primer album|eerste album|eerste single)"),
 ("film.named",
  r"un (?:court |long |premier |nouveau )?(?:metrage|documentaire|court metrage|long metrage|courtmetrage|court film|film) (?:de|par|realise par) (?:[a-z]{2,} ){0,3}[a-z]{2,}|(?:un|notre|mon|son) (?:premier |nouveau )?film documentaire|(?:un|une|een) (?:court metrage|kortfilm|pelicula documental|documentaire historique)|(?:tournage|post production|financement) (?:de |d |pour )?(?:un |du |le |notre |mon )?(?:court metrage|long metrage|film documentaire)|un film sur (?:le climat|la nature|la danse|la musique|le sport|les animaux|la biodiversite)"),
 ("printed.narrative-or-nonfiction",
  r"(?:mon|son|le) (?:premier|nouveau) roman (?:de|par) [a-z]{2,}|un roman (?:de|par) [a-z]{2,} [a-z]{2,}|(?:un|le|mon|notre) premier livre (?:de recettes|de cuisine|de photos|de poesie|pour enfants)|(?:un|le|mon|notre) livre (?:de cuisine|de recettes|de photographies|de photos|jeunesse illustre|photo sur)|(?:un|une|le|la) (?:photo ?book|livret de recettes|revue litteraire|revue de poesie|magazine culturel|guide alimentaire|magazine musical)|(?:libro ilustrado|libro de recetas|roman de chevalerie|roman psychologique)"),
 ("live.dance-or-stage",
  r"(?:un|une|le|la|notre|premier) (?:spectacle (?:de danse|musical|choregraphique|de marionnettes)|creation (?:theatrale|choregraphique)|piece (?:de theatre|choregraphique)|festival (?:de danse|de musique|de jazz|de cinema|de court[s]? metrage[s]?))|(?:spectacle de danse|festival du film|comedie musicale) (?:au |en |de |a |pour |par )[a-z]{2,}|een dansvoorstelling|spettacolo teatrale|espectaculo de danza"),
 ("venue.explicit-purpose",
  r"(?:ouverture|inauguration|installation|creation|agrandissement|renovation) (?:(?:de|pour|du|d) )?(?:(?:notre|mon|la|le|un|une) )?(?:librairie|cafe librairie|boulangerie|micro fournil|cafe associatif|salon de coiffure|salon de the|restaurant bio|restaurant vegan|epicerie de village|epicerie bio|epicerie zero dechet|atelier de ceramique|atelier de couture)|(?:un|une|le|la|nouveau|nouvelle) (?:cafe librairie|librairie cafe|librairie jeunesse|cafe associatif|salon de the|salon de coiffure|restaurant vegan|atelier de couture|atelier de ceramique|coffee shop|bar a jus|epicerie zero dechet|micro fournil)|(?:la |le |un |une )premi(?:er|ere) (?:boulangerie|brasserie|librairie|distillerie|creperie|epicerie)"),
 ("product.named-retail",
  r"(?:marque|ligne|collection|gamme) de (?:vetements|bijoux|cosmetiques|chaussettes|bikinis|maillots|lingerie|jeans|pantalons|chemises|jupes|chaussures|souliers|chapeaux|pulls|sacs en cuir|sacs a main|t shirts|savons|shampoings)|(?:premier|premiere|nouveau|nouvelle|un|une|le|la|des) (?:savons? (?:naturels?|artisanaux?|solides?)|shampoings? solides?|lessive bio|dentifrice solide|deodorant naturel|bouteille reutilisable|paille en verre|huile d olive|cafetiere|montre connectee|brosse a dents|caves a vin|pantalon en lin|bijoux artisanaux|chemise en coton|jeu de draps en lin)|(?:bieres? artisanales?|vin bio|pain biologique|chocolats? artisanaux?|savonnerie artisanale|lunettes sur mesure|gourde reutilisable)"),
 ("community.concrete-project",
  r"(?:construction|renovation|rehabilitation) (?:de|d|du|pour) (?:l |la |le |un |une |notre )?(?:ecole|salle de classe|cantine scolaire|bibliotheque scolaire|centre medical|puits d eau|orphelinat)|(?:un|une|des|notre) (?:cantine scolaire|bibliotheque scolaire|mission d infirmieres|stage infirmier|course solidaire|voyage scolaire|voyage d etudes|stage humanitaire|jardin partage)|(?:tournoi|championnats?) (?:du monde |d europe |de france )?(?:de football|de boxe|de natation|de tir a l arc|de roller|de karate|de volley|d escalade)|(?:ecole de musique|centre equestre|stages? d equitation|camps? de vacances pour enfants)"),
 ("software.named-purpose",
  r"(?:une|notre|mon|premiere|nouvelle) (?:application|appli) (?:mobile )?(?:de recettes|de cuisine|de suivi du sommeil|pour apprendre les langues|pour suivre vos depenses|pour les consommateurs allergiques|pour trouver un logement|pour trouver un emploi)|(?:logiciel de facturation|gestion de la paie|site de recettes de cuisine|application de covoiturage|plateforme de covoiturage)"),
]
RULES=[(label,pattern(regex)) for label,regex in RULES]

def classify(row):
    title,pitch=cleaned(row["title"]),cleaned(row["pitch"])
    if HOLD.search(title+" "+pitch):
        return None
    applicable=[(code,hit.group(),field) for code,rx in RULES
                for field,value in (("pitch",pitch),("title",title)) if (hit:=rx.search(value))]
    if applicable and len({code for code,_,_ in applicable})==1:
        return applicable[0]
    return None

def main():
    source,out=map(Path,sys.argv[1:3])
    found=Counter()
    with out.open("w") as file:
        for row in map(json.loads,source.read_text().splitlines()):
            proof=classify(row)
            if proof:
                code,locator,field=proof
                row.update(status="excluded_explicit_non_target_offer",rule=code,
                           offer_locator=locator,offer_field=field)
                print(json.dumps(row,ensure_ascii=True),file=file)
                found[code]+=1
    print(json.dumps(found,indent=2))

if __name__=="__main__":
    main()
