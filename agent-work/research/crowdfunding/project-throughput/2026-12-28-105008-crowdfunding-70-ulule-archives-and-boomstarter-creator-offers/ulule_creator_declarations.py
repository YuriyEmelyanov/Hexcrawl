"""Resolve a native campaign when the author delineates a specific purpose and means."""
from pathlib import Path
import sys
import ulule_production as base
from ulule_defined_formats import LANG_RISK

FAMILIES = (
 ("school_or_social_event",
  r"nous (?:organisons|partons|preparons|financons) (?:un |ce |une |notre )?(?:voyage|sejour|sortie|stage)|"
  r"participer a (?:ce|cet|cette|un|une) (?:raid|competition|championnat|festival|marathon|voyage)|"
  r"pour nous permettre de (?:participer|partir)|"
  r"notre participation au (?:championnat|raid|marathon|tournoi)|"
  r"l.objectif (?:est|de ce projet est) (?:de nous rendre|d.organiser)|"
  r"projet (?:de voyage|de sejour|d.echange) (?:scolaire|pedagogique|humanitaire|culturel)",
  r"etudiants?|lyceens?|equipes?|membres de l.association|eleves|"
  r"championnats?|sportifs?|cyclistes?|ecoliers?|benevoles|"
  r"etudiantes?|enseignants?|classes?|athletes?|association|"
  r"participants?|entraineur",
  r"billet\w*|train\w*|transport\w*|avion|logement|"
  r"hebergement|assurances?|voyag\w*|equip\w*|accompagn\w*|"
  r"nutrition|repas|stages?|inscription|reserv\w*|visites"),
 ("film_documented_by_creator",
  r"il s.agit d.un (?:film|court.metrage|long.metrage|documentaire)|"
  r"ce (?:film|court.metrage|long.metrage) est (?:un|une|le|la)|"
  r"je (?:souhaite|veux|voudrais|vais) (?:tourner|realiser|terminer) (?:un |mon |le )?(?:film|court.metrage|documentaire)|"
  r"nous (?:souhaitons|allons|voulons) (?:tourner|realiser|financer|terminer) (?:notre|le|un) (?:film|court.metrage|documentaire)|"
  r"la realisation (?:de ce|d.un|du) (?:film|court.metrage|long.metrage)|"
  r"pour la realisation (?:de notre|du|d.un) (?:film|court.metrage)|"
  r"pour le tournage (?:du|de notre|d.un) (?:film|court.metrage|documentaire)|"
  r"soutenir (?:mon|notre|le) (?:film|court.metrage|documentaire)",
  r"cadreur|acteurs?|comediens?|scripte?|scenariste|"
  r"realisat\w*|monteur|camera|film\w*|images|tournage|"
  r"performances|casting|filmee?s?",
  r"montage|sonorisation|studio|projection|dvd|support video|"
  r"ingenieur du son|votre nom au generique|scenes?|"
  r"prise de vue|budget|materiel de tournage|malette de son|"
  r"location de materiel|louer|frais de transport|venir voir|"
  r"distribuer le film|viewing|sous.titrage|copies"),
 ("printed_work_or_periodical",
  r"je (?:souhaite|veux|voudrais|vais) (?:imprimer|publier|editer) (?:mon|ce|un|le) (?:livre|roman|recueil|magazine)|"
  r"nous (?:souhaitons|voulons|comptons|allons) (?:imprimer|publier|editer) (?:ce|un|notre|le) (?:livre|recueil|roman|magazine)|"
  r"il s.agit d.un (?:livre|roman|recueil|magazine)|"
  r"l.impression de (?:notre|mon|ce) (?:livre|roman|recueil|fanzine)|"
  r"soutenir (?:la publication|l.edition|la parution) de (?:ce |mon |notre )?(?:livre|roman|recueil|magazine)|"
  r"une sortie papier de|financer l.impression (?:de notre|de ce|du) (?:livre|roman|journal)|"
  r"publication de notre (?:livre|roman|premier livre|premier magazine)",
  r"ecrivain\w*|lecteurs?|auteurs?|maquette|illustr\w*|"
  r"editorial|photograph\w*|pag\w*|couv\w*|texte|poemes?|"
  r"lecture|correc\w*|chapitres?",
  r"impression|exempl\w*|tirage|reliure|dedicac\w*|"
  r"distribution|lecteurs?|imprime\w*|librair\w*|"
  r"lire|livraison|envoi postal|lecture aux enfants|"
  r"vous recevr\w*|isbn"),
 ("clearly_listening_album",
  r"nous (?:voulons|allons|souhaitons|comptons) (?:enregistrer|sortir|presser|produire) (?:un|le|notre) (?:album|ep|cd|vinyle)|"
  r"je (?:veux|souhaite|vais) (?:enregistrer|sortir|presser|produire) (?:un|mon|le) (?:album|ep|cd)|"
  r"pour financer l.enregistrement (?:de|d.un|de mon|de notre|du) (?:album|disque|premier album|ep)|"
  r"la realisation de (?:notre|mon) (?:album|ep|disque)|"
  r"produire notre (?:nouveau|premier|deuxieme)? ?(?:album|disque)|"
  r"le pressage (?:de notre|de mon|du|d.un) (?:cd|disque|album|vinyle)|"
  r"aidez.nous a (?:enregistrer|produire|sortir) (?:notre|un) (?:album|ep|disque)",
  r"chanson\w*|musiciens?|guitar\w*|pian\w*|studio|mixage|"
  r"enregistr\w*|mastering|masterisation|chant\w*|sonor\w*|"
  r"orchestre|composition|tourn\w*",
  r"episode|envois?|vinyle|pochett\w*|"
  r"duplication|tirage|dedi\w*|disque|cd|"
  r"concert de lancement|frais de pressage|"
  r"finaliser l.album|frais de studio|payer les musiciens|exempl\w*"),
 ("hands_on_venue",
  r"ouvrir (?:ma|notre|une) (?:boutique|boulangerie|epicerie|galerie|fromagerie|brasserie|patisserie|cafe)|"
  r"ouvrir (?:notre|un|mon|le) (?:restaurant|cafe|atelier|bar a jus)|"
  r"acheter (?:un four|une machine a coudre|un nouveau four)|faire revivre (?:une|notre) (?:librairie|epicerie)|"
  r"pour (?:amenager|reparer|renover) (?:le local|notre magasin|notre boutique|la bibliotheque)|"
  r"creation (?:d.une|de notre|de ma) (?:boulangerie|epicerie|fromagerie|librairie|patisserie)|"
  r"l.ouverture (?:d.un|de mon|de notre) (?:atelier|restaurant|cafe|espace de travail)",
  r"cuire|equip\w*|cuisson|cuisi\w*|garniss\w*|"
  r"aliment\w*|artisan\w*|client\w*|produi\w*|fournisseur\w*|"
  r"realiser|organiser|install\w*|amenag\w*|visiteurs?|"
  r"plomberie|toiture|murs?",
  r"local|fournitur\w*|plomb\w*|achats?|installation|machines?|"
  r"porte|equip\w*|loyer|couture|maconnerie|four|cafe|"
  r"livraison|production|pole|caisse|fournee|travaux"),
 ("deliver_actual_aid",
  r"nous (?:allons|voulons|souhaitons) (?:distribuer|fournir|payer|acheter) (?:des repas|des colis|des fournitures|du materiel medical|des vetements)|"
  r"payer les (?:frais veterinaires|frais medicaux|soins|traitements)|"
  r"soutenir (?:un refuge pour|la distribution de repas)|"
  r"acheter (?:des croquettes|un fauteuil roulant|des protheses)|"
  r"financer (?:une operation chirurgicale|des soins veterinaires|"
  r"une intervention chirurgicale|des protheses|un fauteuil roulant)|"
  r"faire operer (?:mon|notre) (?:chien|chat)|"
  r"financer des repas (?:chauds|pour les)",
  r"patients?|vet\w*|enfants|chats?|chiens?|sante|beneficiaires?|"
  r"maraude|alimenta\w*|volontaire|prothes\w*|dossier\w*|medical\w*|"
  r"besoin|handicap|refuge|familles",
  r"consultation|devis|clinique|hospital\w*|reeducation|"
  r"chirurg\w*|soins|achat|frais|factur\w*|"
  r"assurance|vaccination|aide|scolar\w*|livrai\w*|"
  r"croquette\w*|fournitures|materiels?|couts?"),
)
SPECS=[(k,base.word(a),base.word(b),base.word(c)) for k,a,b,c in FAMILIES]
def assess(row):
    title=base.clean(row.get("title"))
    pitch=base.clean(row.get("pitch"))
    story=base.clean(row.get("campaign_description") or row.get("project_description"))
    uses=base.clean(row.get("campaign_uses") or row.get("project_uses"))
    rewards=[base.clean(r.get("description")) for r in row.get("public_reward_descriptions") or []]
    full=" ".join((title,pitch,story,uses,*rewards))
    if len(story)<155:
        return None
    if base.RISK.search(full) or base.RED_FLAGS.search(full) or LANG_RISK.search(full):
        return False
    scope=title+" "+pitch+" "+story[:4500]
    durable_evidence=" ".join((uses,*rewards,story))
    exact=[]
    for rule, shape, operation, delivery in SPECS:
        main=shape.search(scope)
        if not main:
            continue
        op=next((x for x in operation.finditer(story) if x.group() not in main.group()),None)
        shipped=next((x for x in delivery.finditer(durable_evidence)
                      if op and x.group()!=op.group() and x.group() not in main.group()),None)
        if shipped:
            exact.append((rule,main.group(),op.group(),shipped.group(),
                         durable_evidence[max(0,shipped.start()-32):shipped.end()+52]))
    return exact[0] if len(exact)==1 else None
if __name__=="__main__":
    base.test=assess
    base.main(*map(Path,sys.argv[1:]))
