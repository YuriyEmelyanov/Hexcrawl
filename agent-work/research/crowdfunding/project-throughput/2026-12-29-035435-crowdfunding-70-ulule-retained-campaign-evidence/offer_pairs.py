"""Find separately authored, specific output and use/funding evidence in original Ulule cards."""
import re

RULES = {
    "fixed_press_edition": (
        r"\b(?:premier livre auto.?edite|recueil (?:de nouvelles|de textes|de poesie)|livre photo(?:graphique)?|ouvrage (?:retrospectif|historique|photographique)|magazine (?:independant|imprime)|roman (?:autobiographique|historique|jeunesse|policier)|romance (?:en auto.edition|historique|contemporaine)|(?:print|photography|literary) (?:zine|magazine)|carnet de voyage|agenda (?:astrologique|202[0-9])|illustrated (?:memoir|poetry collection)|livro de poesia|libro de poesia)\b",
        r"\b(?:frais (?:lies a l.edition|d.impression|de livraison du livre)|financer les impressions|cout de fabrication du livre|impression des [0-9]+ premiers exemplaires|imprimer le livre|reliure|a ma charge|printing of the magazine|print run|printed in only \d+|tirage de \d+|precommander le livre|edition du livre|imprimir el libro)\b"),
    "physical_facility_repair": (
        r"\b(?:institut de bien.etre|salon de coiffure|atelier de gravure|friperie|atelier de poterie|centre intergenerationnel|atelier de retouches|local pour les jeunes|magasin participatif|lieu de vie pour les enfants|cafe culturel|salle de repetition|espace de (?:restauration|coworking)|salle de (?:spectacles|concert)|coffee shop|refuge pour animaux)\b",
        r"\b(?:travaux de peinture|plomberie|refaire l.electricite|isolation (?:thermique|des murs)|achat de mobilier|installation electrique|amenagement des locaux|location du local|equipement de cuisine|renovation du local|kitchen equipment|electrical wiring|verbouwing|ouvrages de maconnerie)\b"),
    "direct_care_and_relief": (
        r"\b(?:refuge (?:animalier|canin|pour chats)|soins veterinaires|aide alimentaire|epicerie solidaire|camion solidaire|centre d.accueil de jour|bourses pour les etudiants|hebergement d.urgence|prise en charge des animaux|aide aux sans.abri|animal sanctuary|veterinary bills|local food bank)\b",
        r"\b(?:vaccins|croquettes|nourriture des animaux|depenses veterinaires|payer le veterinaire|achat de medicaments|interventions chirurgicales|distribuer .*repas|kits alimentaires|acheter des produits alimentaires|winter shelter|food and veterinary care|achat de materiel medical)\b"),
    "one_off_stage_event": (
        r"\b(?:spectacle (?:de danse|musical|de cirque|de rue)|tournee theatrale|comedie musicale|festival (?:de musique|de cinema|de court.metrages|du film|de danse|de theatre)|concert (?:de jazz|caritatif|classique)|soir[ée]+e de concerts?|recital (?:d.orgue|de piano)|film festival|chamber music concert)\b",
        r"\b(?:frais de sacem|location de salle|location de la salle|cachets? des artistes|location du theatre|frais d.inscription au festival|locations? des eclairages|sonorisation|costumes de scene|scene et lumieres|venue hire|musician fees)\b"),
    "real_trip_specific_cost": (
        r"\b(?:expedition (?:scientifique|en kayak|en voilier|polaire)|voyage (?:d.etude|en humanitaire|solidaire)|sejour linguistique|service (?:civique|volontaire)|service volontaire europeen|annee d.etudes|pvt (?:au canada|en australie)|stage a l.etranger|volunteer trip|undergraduate studies|camp d.ete pour enfants)\b",
        r"\b(?:billets d.avion|frais de (?:visa|passeport|scolarite|transport|deplacement)|frais d.inscription|transport et logement|frais d.hebergement|assurance voyage|flight tickets|accommodation costs|camp registration)\b"),
    "fabrication_with_named_deliverable": (
        r"\b(?:t.shirts?|chaussettes|pulls? en laine|chemises?|pin.s|pochettes en cuir|marque de vetements|lunettes de soleil|hamacs?|savons? artisanaux?|moulin a farine|moulin a meule de pierre|sauces? piquantes?|sauces? epicees?|barres? gourmandes?|coffret de chocolats|serre de jardin|bougies? artisanales?|accessoires? (?:de cuisine|pour chiens)|fours? a pain|outils de jardinage)\b",
        r"\b(?:premiere production|mati[eè]res premieres|tissu et confection|acier inoxydable|stock de demarrage|couvrir les couts de production|moule d.injection|emballage et etiquettes|fabrication en france|payer la production et la livraison|achat d.un vehicule utilitaire|conditionnement)\b"),
    "first_production_audio_visual": (
        r"\b(?:documentaire musical|reportage photographique|image documentaire|essai documentaire|film documentaire|court.metrage|long.metrage|album studio|compilation musicale|premier album|premier ep|music documentary|recording project)\b",
        r"\b(?:production du film|frais de tournage|financer le documentaire|location des cameras|location du studio|mastering de l.album|pressage des (?:cd|vinyles)|finaliser le montage|post production|financer le pressage|fabrication du vinyle|prise de son en studio|screen recording and editing)\b"),
}
RULES = {label: (re.compile(obj), re.compile(cost)) for label, (obj, cost) in RULES.items()}

def evidence(about, funding, norm):
    output = [norm(p) for p in about[:16]]
    expenses = [norm(p) for p in funding[:16]]
    matches = []
    for label, (product, use) in RULES.items():
        first = next(((row, m.group()) for row, p in enumerate(output) if (m := product.search(p))), None)
        second = next(((row, m.group()) for row, p in enumerate(expenses) if (m := use.search(p))), None)
        if first and second:
            matches.append(("supplement_" + label, first, second))
    return matches
