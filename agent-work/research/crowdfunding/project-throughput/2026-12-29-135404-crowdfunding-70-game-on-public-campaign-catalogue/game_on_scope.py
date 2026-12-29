"""Propose campaign scope decisions using distinct product and operating evidence."""
import re
from unicodedata import combining, normalize

def norm(text):
    return " ".join("".join(c for c in normalize("NFKD",text.casefold().replace("’","'")) if not combining(c)).split())

def pat(s):
    return re.compile(r"\b(?:"+s+r")\b")

families = {
 "competitive_board_or_card":(
    r"jeu (?:de societe|de plateau|de cartes|de plis|de pose|d.ambiance|d.encheres)|"
    r"brettspiel|kartenspiel|stichspiel|tabletop (?:board|card) game|"
    r"board game|card game|gioco da tavolo|jeu competitif",
    r"points de victoire|le plus de points|des points de victoire|"
    r"maximiser votre score|le joueur qui|l.equipe qui|chaque joueur recoit|"
    r"fin de la partie|placez (?:une tuile|vos pions|les cartes)|"
    r"piocher (?:des cartes|une carte)|constituez votre paquet|"
    r"jeu de plis|tour du joueur|draft de cartes|"
    r"siegpunkte|spielende|jeder spieler|punktzahl|stiche gewinnt|"
    r"victory points|score points|highest score|draw (?:a card|cards)|"
    r"punteggio|punti vittoria"),
 "miniature_or_skirmish":(
    r"jeu (?:de figurines|d.escarmouche)|wargame|miniature[s]? (?:game|skirmish)|"
    r"tabletop.skirmish|miniaturs?piel|figuren(?:set|spiel)",
    r"regles d.escarmouche|pieces? en resine|figurines? .{0,30}mm|"
    r"socles? de [0-9]+ mm|impression 3d|echelle [0-9]+|"
    r"modele[s]? 3d|fichier[s]? stl|lot de figurines|squad of|miniature scale|"
    r"harz|resin|miniatures? .{0,24}[0-9]+mm|bewegungswert"),
 "fiction_or_memoir":(
    r"un roman|roman (?:illustre|graphique|de fantasy|dont)|ce roman|"
    r"roman[sz]yklus|ein roman|eine novelle|livre de fiction|"
    r"bande dessinee|un album (?:illustre|bd)|comic book| illustrated novel",
    r"format broche|format a[456]|roman en |tome [0-9]|exemplaire signe|"
    r"couverture (?:rigide|souple|cartonnee)|edition collector|"
    r"chapitre [0-9]|chapitres|pages en couleurs|buch mit|seiten|"
    r"hardcover copy|paperback book|chapters|chapter [0-9]"),
 "physical_accessory_or_local_battlemap":(
    r"ecran (?:de|du) (?:meneur|maitre)|sac a des|piste[s]? a des|"
    r"plateau[x]? de des|boite[s]? a des|battle ?maps?|map[s]? of (?:dungeons|ruins)|"
    r"spiel(?:leiter)?schirm|wurfelbecher|spielmatte|"
    r"tapis de jeu|dice tray|dice bag|gm screen",
    r"revetement|bois (?:massif|de)|panneaux? (?:en bois|aimante[s]?)|"
    r"dimensions|format a[23456]|[0-9]+ mm|[0-9]+ cm|"
    r"(?:fichier|format) (?:png|jpeg)|quadrillage pour figurines|"
    r"echelle (?:pour figurines|28 mm)|combat tactique|squares|battlemat|"
    r"holz|kunstleder|pappe|gepolstert"),
 "screen_program":(
    r"un documentaire|court.metrage|long.metrage|une web.serie|"
    r"film documentaire|series animee|audiobook|livre audio|"
    r"animierte serie|kurzfilm|animationsfilm|jeu video|videospiel",
    r"tournage|projection|dvd|episodes?|diffusion|"
    r"lien de visionnage|post.production|premiere diffusion|geschnitten|"
    r"steam|downloadcode|telechargement|streaming|"
    r"voix narratrice|le narrateur|enregistrement"),
}
rules={label:(pat(a),pat(b)) for label,(a,b) in families.items()}
role=pat(r"hexcrawl|hex.crawl|carte.{0,30}hexagon|hexagones|"
         r"jeu de role|role.playing game|rollenspiel|gioco di ruolo|jdr|ttrpg|rpg|rpg supplement|"
         r"5e|dungeons .{0,6} dragons|pathfinder|shadowdark|mork borg|morkborg|"
         r"bestiaire|guide du meneur|extension de role|standalone rpg|meneurs? de jeu|"
         r"cartes regionales|regional map[s]?|setting book")
alias=pat(r"pledge manager|late pledge|gestionnaire de (?:promesses|contributions)|"
          r"reouverture des (?:pledges|commandes)|campaign on kickstarter|sur kickstarter|"
          r"premiere campagne|seconde campagne|relance de la campagne|"
          r"first campaign|second campaign|relaunched|relaunch")
def evidence(project):
    parts=[("catalogue_title",0,project["catalogue_title"]),("catalogue_pitch",0,project["catalogue_pitch"])]
    parts.extend(("author_story",i,text) for i,text in enumerate(project.get("paragraphs",[]),1))
    parts.extend(("rewards",i,text) for i,text in enumerate(project.get("rewards",[]),1))
    values=[norm(text) for _,_,text in parts]
    if role.search(" ".join(values)):
        return None
    matches=[]
    for label,(left,right) in rules.items():
        starts=[i for i,v in enumerate(values) if left.search(v) and parts[i][0]!="rewards"]
        ends=[i for i,v in enumerate(values) if right.search(v)]
        for a in starts:
            b=next((i for i in ends if i!=a and values[i]!=values[a]),None)
            if b is not None:
                matches.append((label,parts[a],parts[b]))
                break
    return matches[0] if len(matches)==1 else None
