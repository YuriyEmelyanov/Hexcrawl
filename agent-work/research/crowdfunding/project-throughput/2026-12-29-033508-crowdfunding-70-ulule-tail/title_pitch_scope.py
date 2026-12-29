"""Recognize complete creator blurbs for a narrow list of concrete product functions."""
import re

RULES = {
    "camera": (r"appareil photo|camera (?:numerique|argentique|sportive)|lumiere de tournage",
        r"appareil photo|photographi\w*|photos?|captur\w+|image[s]? en (?:full hd|4k)|objectif (?:de|interchangeable)|argentique|camera"),
    "pet_care": (r"(?:soins|cosmetiques|friandises|croquettes|laisse|harnais|panier|accessoires) .{0,25}(?:chiens?|chats?|canins?|felins?)|litiere|abri mobile",
        r"(?:frais veterinaires|animaux urbains|chiens?|chats?|anes|enclos|pelage|croquettes|veterinaire|promenades? urbaines?|nourriture)"),
    "workstation_or_electronics": (r"chargeur solaire|chargeur usb|station de charge|support[s]? (?:pour telephone|telephones?|d.ordinateur)|clavier mecanique|souris ergonomique|microphone usb",
        r"charge[r]?|usb|alimenta\w+|courant electrique|watt[s]?|batterie|sans fil|poste de travail|bureau|ergonomi\w+|ordinateurs?|telephones?|panneaux solaires?|prises?"),
    "street_food_or_distribution": (r"food[ -]?truck|fleurs truck|coffee[ -]?truck|microbrasserie|camion (?:pizza|a pizzas|glacier|resto)|huilerie|torr[eé]facteur|r[eé]ouverture (?:du restaurant|de la boulangerie)",
        r"vendre|fleurs|cafe[s]?|boisson[s]?|torr[eé]fi\w+|epicerie|restaurant|manger|plats? cuisines?|pizza[s]?|brasser la biere|biere artisanale|fourgon a fleurs"),
    "medical_or_assistive": (r"operation (?:aux frais de veterinaire|chirurgicale)|frais veterinaires?|fauteuil roulant|prothese (?:de jambe|dentaire)|dons de (?:soins|sang)|dialyse",
        r"immo\w+|operation|soin[s]?|veterinaire|animal|chat\w*|chien\w*|handicap|deplac\w+|mobilite|maladie|implants?"),
    "stationery": (r"marque.pages?|cahiers? de coloriage|cartes de voeux|agenda[s]? d.organisation|plannings? familiaux",
        r"lire|livre[s]?|lectures?|papeterie|dessins?|colori\w+|imprim\w+|planner|organisation|planifi\w+|taches?"),
    "licensed_training": (r"licence de planeur|permis (?:de conduire|poids lourds|bateau)|formation (?:de secourisme|de pilote)|stage d.apiculture",
        r"examen[s]?|heures de vol|cours pratiques?|stage pratique|formati\w+|certifi\w+|planeur|auto.ecole|reserva\w+"),
    "fixed_illustration": (r"illustrations? botaniques?|affiches? illustr[eé]es?|estampes? de paysages?|cartes postales|impression de photographies|cahiers? de coloriages?",
        r"affiches?|festival|impress\w+|papier|illustr\w+|cartes postales|dessins?|aquarell\w+|estampes?|exposition"),
}
RULES = {label:(re.compile(r"\b(?:"+title+r")\b"),re.compile(r"\b(?:"+pitch+r")\b"))
         for label,(title,pitch) in RULES.items()}

def evidence(title, pitch, norm):
    lead,body=norm(title),norm(pitch)
    if len(re.findall(r"\w+",body)) < 9:
        return []
    out=[]
    for label,(object_name,function) in RULES.items():
        name=object_name.search(lead)
        action=function.search(body)
        if name and action:
            distinct=body.replace(name.group(),"")
            if function.search(distinct):
                out.append((label,name.group(),function.search(distinct).group()))
    return out
