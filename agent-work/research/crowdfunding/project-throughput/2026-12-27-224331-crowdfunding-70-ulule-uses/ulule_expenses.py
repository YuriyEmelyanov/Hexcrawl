"""Find verifiable Ulule projects from original statements about the work and its costs."""
from pathlib import Path
import re
import sys

import budget_purpose as engine

# Each branch requires a named work, a purpose-specific expense, and corroborating original text.
engine.FORMS = {
    "animal_care": (
        r"soins v[ée]t[ée]rinaires|op[ée]ration (?:v[ée]t[ée]rinaire|chirurgicale)|sauver (?:mon|notre) (?:chien|chat)|urgence v[ée]t[ée]rinaire",
        r"clinique v[ée]t[ée]rinaire|v[ée]t[ée]rinaires?|radiographies?|amputations?|chirurgie|fracture|scanner",
        r"pattes?|fractur\w+|diagnostic|op[ée]rer|adopt\w+|hospitalis\w+|st[ée]rilis\w+|chiens?|chats?|chatons?|soins?"),
    "documentary_production": (
        r"films? documentaires?|r[ée]aliser (?:un|le) documentaire|long.m[ée]trages? documentaires?|documentaires? (?:sur|consacr[ée]|ind[ée]pendant)",
        r"tournage|montage|[ée]talonnage|enregistreur|mixage|location.{1,25}(?:cam[ée]ra|mat[ée]riel)|sous.titrage",
        r"film\w*|interviews?|filmer|r[ée]alisat\w+|diffus\w+|cam[ée]ra|m[ée]trage|t[ée]moignages?"),
    "original_musical_recording": (
        r"enregistrer (?:notre|mon|un|son|le) (?:premier |nouvel? |prochain )?(?:albums?|disques?|ep\b)|albums? (?:de musique|de chansons|studio)|(?:premier|nouvel|prochain) (?:album|disque)",
        r"studio (?:d.enregistrement|professionnel)|mixage|mastering|pressage (?:des |de |du )?(?:vinyles?|cd)|[ée]dition (?:des |de |du )?(?:vinyles?|cd)",
        r"chansons?|musiciens?|morceaux|musique|instruments?|vinyles?|album\b|disque\b"),
    "nonfiction_print": (
        r"livres? de recettes|livres? de cuisine|livres? de photographies|recueils? de po[ée]sie|albums? photos?|carnets? de recettes",
        r"impression|imprimeur|reliure|co[uû]ts? (?:d.[ée]dition|de fabrication)|tirage.{1,20}(?:exemplaires?|papier)",
        r"ingr[ée]dients?|p[âa]tisseries?|photograph\w+|recettes?|cuisin\w+|po[èé]mes?|po[ée]sie|exemplaires?"),
    "organized_sport_event": (
        r"participer (?:au |[àa] (?:la |l.)?)(?:marathon|trail|triathlon|courses? (?:cycliste|[àa] pied)|rallye)|comp[ée]titions? de (?:natation|judo|basketball|football|voile)|championnats? (?:du monde |de France )?(?:de |d.)?(?:natation|judo|basketball|football|voile|escalade)",
        r"frais (?:de d[ée]placement|d.inscription)|dossards?|licences?|h[ée]bergement|[ée]quipement sportif|co[uû]t (?:du voyage|de l.inscription)",
        r"entra[îi]nem\w+|athl[èe]tes?|coureur\w*|sportif\w*|[ée]preuves?|kilom[èe]tres?|clubs?|[ée]quipages?"),
    "actual_exhibition": (
        r"expositions? (?:de photographies|photographiques?|de peintures?|de sculptures?)|exposer (?:mes|nos|ses) (?:tableaux|photographies|sculptures)",
        r"tirages?|encadrement|impressions?|location (?:de la |d.une )?(?:galerie|salle)|transport des [œo]uvres|accrochage",
        r"vernissage|galerie|photograph\w+|tableaux|toiles?|sculptures?|mus[ée]es?|pi[èe]ces expos[ée]es?"),
    "music_video_production": (
        r"clips? (?:vid[ée]o|musicaux?|musicals?)|r[ée]aliser (?:notre|mon|un|le) (?:premier |nouveau )?clip\b|tournage (?:du |d.un |de notre )?clip\b",
        r"tournage|location (?:de |du )?(?:cam[ée]ra[s]?|mat[ée]riel[s]?)|r[ée]alisation|post.production|montage",
        r"chansons?|morceaux|musiciens?|titre issu|albums?|sortie du single|compositeur"),
    "human_health_treatment": (
        r"chirurgie (?:cardiaque|orthop[ée]dique|r[ée]paratrice)|greffe (?:du rein|de moelle)|traitement (?:contre (?:le|un) cancer|de chimioth[ée]rapie)|op[ée]ration [àa] c[œo]ur ouvert|soins (?:dentaires|orthodontiques)",
        r"frais (?:m[ée]dicaux|d.hospitalisation)|cliniques?|chirurg\w+|h[ôo]pitaux|hospitalis\w+|proth[èe]ses?|radioth[ée]rap\w+",
        r"patient\w*|diagnostic|m[ée]decin\w*|maladie|traitement|blessure|r[ée][ée]ducation"),
    "livestock_site_infrastructure": (
        r"[ée]levage (?:de poules|de ch[èe]vres|de moutons|de brebis)|chevrerie|ch[èe]vrerie|bergerie",
        r"poulaillers?|abreuvoirs?|cl[ôo]tures?|toiture|installation [ée]lectrique|mat[ée]riel (?:d.[ée]levage|de traite)",
        r"poules?|ch[èe]vres?|brebis|moutons?|animaux|cheptel|traire"),
    "food_product_production": (
        r"(?:production|fabrication) (?:de|d.) (?:bi[èe]res?|[ée]pices|confitures?|fromages?|chocolats?)|bi[èe]re artisanale|confitures? artisanales?|torr[ée]faction (?:de |du )?caf[ée]",
        r"embouteill\w+|st[ée]rilisat\w+|cuves?|mati[èe]res? premi[èe]res?|pots en verre|bouteilles?|sachets?|mat[ée]riel (?:de brassage|de torr[ée]faction)",
        r"d[ée]gustat\w+|recettes?|ingr[ée]dients?|houblon|cacao|fruits?|grains?|malt|torr[ée]fi\w+"),
}

engine.RULES = {rule: tuple(map(engine.rx, forms)) for rule, forms in engine.FORMS.items()}
engine.main(*(Path(arg) for arg in sys.argv[1:4]), [Path(arg) for arg in sys.argv[4:]])
