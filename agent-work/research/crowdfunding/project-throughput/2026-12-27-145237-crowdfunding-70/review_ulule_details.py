"""Credit source-disclosed funded deliverables from confirmed full Ulule campaign pages."""
from collections import Counter, defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

input_path,out,qa=map(Path,sys.argv[1:4])

def terms(expression):
    return re.compile(r"\b(?:"+expression+r")\b",re.I)

class TextOnly(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.chunks=[]
    def handle_data(self,data):
        self.chunks.append(data)
    def get_text(self):
        return " ".join(self.chunks)

def clean(value):
    parser=TextOnly()
    parser.feed(value or "")
    return " ".join(unicodedata.normalize("NFC",parser.get_text()).split())

protected = terms(
    r"rpg\w*|ttrpg\w*|jdr|jeu[x]? de r[oô]le|rôlist\w*|"
    r"table.?top|juegos? de rol|rollenspiel|"
    r"cartograph\w*|hex[ -]?(?:crawl\w*|map\w*|tile\w*|grid\w*)|hexagon(?:al|ale|aux|ales|es?) (?:board|tiles?|map|grid)|(?:cases?|grille|carte|plateau) (?:à |en |de )?hexagon\w*|point.?crawl|"
    r"donjons?|dungeons?|dnd|d&d|5e|d20|"
    r"scénario à jouer|meneurs? de jeu|maître de jeu|meneurs? d[’']une partie|"
    r"règles de campagne|fiches? des? personnages?|pions de jeu|"
    r"livres?.jeux?|jouez un personnage|lancer un dé|lancer les dés|"
    r"jeu de figurines|miniatures?|figurines?|livrets? de règles|"
    r"extensions? pour le jeu|escape game à la maison|"
    r"carte de campagne|carte de la région|grille régionale|"
    r"générer (?:des cartes|une région|des régions|le monde)|"
    r"narration interactive|décidez de la suite|tirage de lieux|"
    r"kit de jeu|univers à explorer|"
    r"jeu de plateau|jeux? de cartes|jeu d[’']aventure|jeux? de société|oracles? de (?:fleurs|[0-9]+ cartes)|cartes divinatoires|m[oö]rk borg|shadowdark|mausritter|glorantha|warhammer|wargam\w*|pathfinder"
)
shared_action = terms(
    r"coûts?|co[uû]tera|financement|financer|budget|fonds|collecte|"
    r"contreparties?|vos dons|vos contributions?|nous aider|investir|"
    r"devra servir|servira|permettra|nous voulons|nous allons|"
    r"nous proposons|je souhaite|prévoir|payer|paiement|tirage|"
    r"acheter|achat|location|réparti|répartition|"
    r"pré.commandes?|production|fabrication|impression|frais|"
    r"sera destiné|sera utilisée|consacr[eé]s|consacr[ée]|"
    r"prix|dépenses|récoltés|récoltée|collectés|"
    r"besoin de|nous manque|objectif|grâce à vous|participation"
)
rules = {
    "single real-world software workflow": (
        r"application mobile|plateforme numérique|site internet|site web|outil logiciel|application web"
        r"|application android|application ios|service de géolocalisation",
        r"paiement|réservation de (?:tables?|billets?|trains?|vols?|rendez.vous)|"
        r"gestion des stocks|interprétariat|données de transport|réparer le téléphone|"
        r"transfert de fichiers|traiter les factures|inventaire des produits|"
        r"gestion des factures|répertorier les magasins|"
        r"fiches? d.exercices de kinésithérapie|partager les horaires|"
        r"trouver des médecins|apprendre le français|livrer les repas|préparer des repas",
    ),
    "fixed social service or physical excursion": (
        r"école (?:primaire|publique|maternelle)|crèche|microcrèche|"
        r"bibliothèque municipale|distribution alimentaire|"
        r"portage de repas|cantine scolaire|voyage scolaire|"
        r"soutien scolaire|camp (?:d[’']été|sportif)|"
        r"expédition (?:en bateau|cycliste|à vélo)|"
        r"parcours (?:sportif|cyclable)|"
        r"festival de la solidarité|travaux de rénovation|monuments? historiques?",
        r"travaux|acquisition|véhicule|achat du matériel|"
        r"déplacements?|transport|enfants|élèves|bâtiment|"
        r"location de la salle|béton|toiture|chauffage|"
        r"équipement|logement|bénévoles|m²|kilomètres|"
        r"nuitées|cuisine|restauration|inscriptions|"
        r"éducation|formation|récoltes?|livraisons|"
        r"chantiers?|embaucher|animat\w*|déménag\w+",
    ),
    "fixed print edition": (
        r"romans?|bande dessinée|bd|manga|carnet de voyage|"
        r"livres?|album (?:bd|illustré|jeunesse)|"
        r"poésie|recueil de (?:contes|textes|photographies)|cahier d[’']exercices?|"
        r"revue|livret|tomes?|biographie|"
        r"illustrated books?|comic books?|novels?|graphic novels?|poetry chapbooks?",
        r"mise en page|imprimeur|imprim\w+|tirage|pages?|"
        r"exemplaires?|couverture|papier|éditions?|"
        r"édition|reliure|illustrations?|dessinateur|"
        r"lecteurs?|écrivain|autrice|auteurs?|"
        r"printing|paperbacks?|hardcover|print copies|"
        r"publication|volets?|impression|frais d[’']envoi|maquette éditoriale",
    ),
    "fixed film or magazine transmission": (
        r"court.métrage|long.métrage|moyen.métrage|film|"
        r"court métrage d[’']animation|série documentaire|film documentaire|"
        r"documentaire|série animée|web.série|reportage|"
        r"épisodes? de |magazine vidéo|"
        r"short films?|feature films?|documentary films?",
        r"tournage|montage|mixage|post.production|cinéma|"
        r"sonorisation|comédiens?|réalisation|cadreur|"
        r"location de caméras?|réalisateurs?|"
        r"fin du tournage|projection|cadrage|techniciens?|"
        r"écran|sous.titrage|étalonnage|"
        r"screening|camera|actors?|filmmak\w+|festival de films?",
    ),
    "recorded musical publication": (
        r"album|premier ep|ép|\bep\b|vinyles?|cd audio|"
        r"disque|compilation musicale|disco|singles?",
        r"pressage|enregistr\w+|musi\w+|mixage|mastering|"
        r"orchestre|piano|guitares?|en studio|studio d[’']enregistrement|"
        r"chanson\w*|album de [a-z]+|compos\w+|technicien du son|"
        r"tracklisting|tracklist|cd|classic vinyl",
    ),
    "public local business or physical service": (
        r"café|bar à jeux|salle d[’']escape|boutique|"
        r"local commercial|magasin|épicerie|restaurant|"
        r"brasserie|food.truck|pâtisserie|boulangerie|"
        r"salon de thé|coffee shop|salle d[’']escalade|"
        r"atelier (?:de |d[’'])?\w+|librairie|"
        r"commerce|ferme|jardin partagé|verger|"
        r"refuge|salle polyvalente|centre d[’']accueil|urgent care clinic",
        r"rénov\w+|aménagement|aménag\w+|acquér\w+|"
        r"mobilier|locaux|loyer|dépôt de garantie|travaux|"
        r"ouverture|inauguration|installation|immobilier|"
        r"équipement|véhicule|local|matériel|place commerciale|"
        r"sièges?|terrasse|comptoir|volets?|four professionnel|"
        r"location|accessibilité|fauteuils|portes?|bâtiment|façade|"
        r"rez.de.chaussée|permis|mètres carrés|pièces aménagées",
    ),
    "physical exhibition or live performance": (
        r"théâtre|spectacle|concert|opéra|comédie musicale|"
        r"chorale|compagnie de danse|exposition|galerie|"
        r"fête de quartier|tournoi sportif|tournoi de badminton|"
        r"tournoi de foot|concerts?|récital",
        r"salle|spectateurs?|troupe|location|représentation|"
        r"répétitions?|éclairage|sonorisation|costumes?|"
        r"billet\w*|décor\w*|défrayer|transports|"
        r"performances?|scène|mises? en scène|"
        r"rochers|franchir|km|cyclisme|athlètes?|"
        r"vernissage|présentation des œuvres|accrochage|tirages? photo",
    ),
    "explicit material or fabrication offer": (
        r"vêtements?|tee.shirts?|sweat.shirts?|chaussettes?|"
        r"bougies?|carnets?|posters?|bijoux|bracelets?|"
        r"papier à dessin|porte.clés?|sacs?|"
        r"sacs en cuir|savons?|chocolats?|fromage|"
        r"savons|céramiques?|miel|sirops?|"
        r"bières?|café(?:s)? en grains|légumes?|"
        r"matériel de vélo|accessoire de sport|tasses?|"
        r"costumes?|décorations? murales?|cartes? postales?|"
        r"étiquettes|mobilier design|impression photo|"
        r"couvre.lits?|coussins?|chaussures?|jouets en bois",
        r"fabriqu\w+|finition|artisan\w*|"
        r"press\w*|étiquettes?|cuir|carton|"
        r"impression|papier|cire|coton|"
        r"céramiqu\w*|végétal|métal|acier|"
        r"assembl\w*|bouteilles?|bois|recycl\w+|expédi\w+|"
        r"éditions? limitées?|grav\w*|imprim\w*|"
        r"ingrédients?|pré.commandes?|lait|lavable|bouteilles?|conditionnement",
    ),
}
compiled={kind:(terms(obj),terms(context)) for kind,(obj,context) in rules.items()}
stats=Counter()
groups=defaultdict(list)
rng=random.Random(606)
evidence_holds=out.with_name(out.name.replace("-decisions","-holds"))

with out.open("w") as stream,evidence_holds.open("w") as holds:
    for row in map(json.loads,input_path.open()):
        if row.get("status")!="retrieved":
            stats[row.get("status")]+=1
            continue
        description=clean(row.pop("campaign_description"))
        funding=clean(row.pop("campaign_uses"))
        title=row["title"]
        pitched=row["pitch"]
        if len(funding.split())<5 or len(description.split())<14:
            stats["insufficient_campaign_body_or_funding"]+=1
            continue
        body=f"{title} {pitched} {description} {funding}"
        if marker:=protected.search(body):
            stats["protected_tabletop_or_cartographic_context"]+=1
            row.update(status="withheld",reason="Full creator text contains a possibly relevant or mixed game/cartography feature.",scope_marker=marker.group())
            print(json.dumps(row,ensure_ascii=False),file=holds)
            continue
        for kind,(object_,detail) in compiled.items():
            obj=object_.search(funding)
            money=shared_action.search(funding)
            proof=detail.search(funding)
            if not money or not proof or proof.span()==money.span():
                continue
            if obj:
                if proof.span()==obj.span() or not (object_.search(description) or object_.search(title+" "+pitched)):
                    continue
            else:
                obj=object_.search(title+" "+pitched)
                if not obj:
                    for m in object_.finditer(description[:1500]):
                        start=max(0,m.start()-110)
                        stop=min(len(description),m.end()+130)
                        if detail.search(description[start:m.start()]+" "+description[m.end():stop]):
                            obj=m
                            break
                if not obj:
                    continue
            def context(match):
                text = match.string
                return text[max(0, match.start() - 70):match.end() + 85]
            row.update(status="excluded_explicit_non_target_offer",rule=kind,offer_witness=obj.group(),
                       funding_witness=proof.group(),funding_action=money.group(),
                       source_excerpt=context(obj), funding_excerpt=context(proof))
            print(json.dumps(row,ensure_ascii=False),file=stream)
            stats["adjudicated"]+=1
            groups[kind].append([row["native_id"],title,pitched,obj.group(),proof.group(),money.group(),
                                 description[:330],funding[:380]])
            break
        else:
            stats["offer_needs_additional_detail"]+=1
qa.write_text(json.dumps({"stats":stats,"rules":{k:len(v) for k,v in groups.items()},
                          "samples":{k:rng.sample(v,min(25,len(v))) for k,v in groups.items()}},
                         ensure_ascii=False,indent=2)+"\n")
