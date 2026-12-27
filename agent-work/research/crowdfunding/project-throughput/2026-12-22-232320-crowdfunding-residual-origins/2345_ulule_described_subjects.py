"""Find distinctly described non-game works in remaining Ulule titles and subtitles."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

here=Path(__file__).parent
base=import_module("2308_ulule_concrete_media")
formats=[
 ("individual_stage_production",
  r"\b(?:comédie musicale|musical staged reading|one.man.show|one.woman.show|"
  r"seul.e en scène|seule? en scène|pièce de théâtre|theatre production|théâtre musical|théâtre de marionnettes|séance de cinéma|"
  r"stage play|spectacle de marionnettes|production théâtrale|pièce chorégraphique|"
  r"spectacle de cirque|danse contemporaine|spectacle de rue|spectacle de danse)\b",
  r"\b(?:répétition\w*|répét\w*|créer|création|représentation\w*|tournée|"
  r"première|public\w*|participatif|nommé|mise en scène|monter|billet\w*|"
  r"festival|fringe|choreograph\w*|chor[eé]gra\w*|costumes?|spectateur\w*|"
  r"interpr[èe]t\w*|artiste\w*|acrobate\w*|compagnie|troupe|théâtr\w*|"
  r"jou[ée]e?|present\w*|pr[ée]sent\w*|commedia|danses?|cirque|pianist\w*|"
  r"sc[eéè]ne|salle|com[ée]dien\w*|chor[eé]graph\w*|com[eé]die|opening|"
  r"premiere|performance|tickets?|cast|venue|theat[er]+|"
  r"marionnette\w*|tournage|acteu\w*)\b"),
 ("completed_or_planned_visual_exhibition",
  r"\b(?:expo photo\b|exposition photo\b|expo photos\b|exposition de photographies|"
  r"photographic exhibition|exposición fotográfica|exposition itinérante de photographies|"
  r"tirages photographiques|série de photographies|galerie photo\b|exposition de tableaux|"
  r"exposition de peintures|exposition de sculptures|fanzine photographique|photography exhibition)\b",
  r"\b(?:artiste\w*|vernissage|galeri\w*|cadres?|tirage\w*|portrait\w*|public|"
  r"expos[eé]\w*|photograph\w*|argentique|œuvre\w*|oeuvre\w*|image\w*|"
  r"peintur\w*|technique\w*|sculpt\w*|tableau\w*|clich[eé]\w*|"
  r"opening|artwork\w*|prints?|traveling|visiteurs?|itin[eé]rante?|paysag\w*|"
  r"photograf\w*|fotograf\w*|homenaje|presentaci[oó]n)\b"),
 ("named_work_or_scene_on_screen",
  r"\b(?:short film|feature film|documentary film|film de fin d.études|fiction audiovisuelle|"
  r"cortometraje|largometraje|court.métrage d.école|long.métrage étudiant|film d.auteur|"
  r"film de danse|film étudiant|student film|film de diplôme|film en stop.motion|"
  r"long.métrage d.animation|documentaire audiovisuel|film de fiction|film expérimental|"
  r"film sonore|film autoproduit)\b",
  r"\b(?:acteurs?|tourn[eé]\w*|[ée]quipe|festival|écran|cinéma|"
  r"film\w*|minutes?|manifeste|réalis\w*|casting|projection|tournage|scénario|"
  r"making|stage|sc[eéè]nari\w*|cam[eé]ra|actrices?|actors?|screenplay|"
  r"documentaire|director\w*|cin[eé]|based on|funding|shooting|premiere|"
  r"fiction|montage|production|lights?|art direction|independent|étudiant\w*|"
  r"reportage|image\w*|diffusion|p[eé]dagog\w*|costumes?|licen[cs]\w*)\b"),
 ("practical_venue_and_material_use",
  r"\b(?:four à pain|four à pizza|boulangerie artisanale|ferme pédagogique|"
  r"atelier de céramique|atelier de poterie|atelier de sérigraphie|atelier de couture|"
  r"café associatif|café culturel|cantine solidaire|cantine populaire|"
  r"épicerie solidaire|restaurant solidaire|brasserie artisanale|micro.brasserie|"
  r"pizzeria traditionnelle|glacier artisanal|refuge pour animaux)\b",
  r"\b(?:achat|four|pâte|pain|cuisin\w*|produi\w*|cantine|"
  r"circuit court|ouverture|inaugur\w*|construction|commune|"
  r"commiss\w*|accueil|plat[s]? |nourri\w*|boisson\w*|ardoise|"
  r"village|quartier|recycl\w*|farine|cuisson|pépinière|install\w*|"
  r"artisan\w*|bio|terre|soins?|animaux?|chiens?|chats?|élevage|"
  r"matière|micro.brasserie|bières?|brasse\w*|fromag\w*|recett\w*|"
  r"vêtements?|coutur\w*|accessoires?|vernis|pigments?|argile|encre|"
  r"céramiqu\w*|formation|travaux|rénov\w*|rendr\w*)\b"),
 ("practical_noninteractive_edition",
  r"\b(?:livre illustré de recettes|livre de coloriage|recueil de nouvelles|recueil de chansons|"
  r"recueil de textes|recueil de contes|ouvrage photographique|bande dessinée historique|"
  r"monographie d.artiste|abécédaire illustré|carnet de recettes|guide gastronomique|"
  r"guide culinaire|calendrier photo|calendrier de photographies|albums? illustré(?:s)? pour enfants|"
  r"album jeunesse|picture book|children.s book|"
  r"independent cookbook|children.s picture book|cookbook)\b",
  r"\b(?:pages?|illustr\w*|autobiogr\w*|témoign\w*|écr[itri]+\w*|"
  r"design|artwork|fables|names|po[èe]m\w*|exemplaires?|tirage|"
  r"photograph\w*|portraits?|recipes?|favorite|auteur\w*|readers?|author\w*|"
  r"imprim\w*|livre|publ\w*|recettes?|ingrédients?|maison d.édition|"
  r"dessin\w*|enfants|cuisin\w*|compos\w*|tableau\w*|cooking|"
  r"pratiques?|tradition\w*|[ée]dit\w*|photogra\w*|lectur\w*|chapitr\w*)\b"),
]
base.RULES=[(n,re.compile(a,re.I),re.compile(b,re.I),set()) for n,a,b in formats]
class OutPath:
    def __init__(self,path):
        self.path=path
        self.parent=path.parent
    def __truediv__(self,path):
        if path=="r4-ulule-cultural-candidates.json":
            return self.path/"r5-ulule-descriptions-all.json"
        return self.path/path
    def glob(self,pattern):
        return self.path.glob(pattern)
base.here=OutPath(here)
base.scan()
known=set()
for filename in ("r4-ulule-cultural-candidates.json","r5-ulule-raw-candidates.json"):
    known.update(r["native_id"] for r in json.loads((here/filename).read_text()))
candidates=json.loads((here/"r5-ulule-descriptions-all.json").read_text())
new=[r for r in candidates if r["native_id"] not in known]
(here/"r5-ulule-descriptions-new.json").write_text(json.dumps(new,ensure_ascii=False))
print("non-overlapping",len(new),Counter(r["rule_id"] for r in new))
