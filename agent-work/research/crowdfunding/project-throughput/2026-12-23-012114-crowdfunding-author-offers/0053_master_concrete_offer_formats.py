"""Find unambiguous product or media formats, supported by separate creator detail."""
import collections
import json
from pathlib import Path
import re
root=Path(__file__).parent
rows=json.loads((root/"r6-master-all-ranked.json").read_text())
known={r["native_id"] for f in ["r6-master-first.json","r6-master-affirmative.json"] for r in json.loads((root/f).read_text())}
known.update(json.loads((root/"0050-current-native-keys.json").read_text()))
families=[
 ("thermal_drink_container","travel cups?;insulated tumbler;vacuum insulated bottle;kitchen kettle;coffee mug;tea infuser;beer growlers?","heat;stainless;steel;water;lid;silicone;spill;insulation;brew;coffee;tea;filter;beverage;ounces"),
 ("phone_camera_mount","camera holder;camera mount;camera slide[r]?;tablet mounts?;tablet stand;smartphone case;smartphone holder;phone clip;waterproof case;tripod","camera;mobile;mount;stand;clamp;bracket;camera phone;fit;tablet;attachment;pocket;angles?;steady;stainless;plastic;leather;iPhone;Android"),
 ("cycling_carry_and_safety","bike helmets?;bicycle lights?;bicycle locks?;phone mount for bicycles;bike lights?;bike rack;bike rack bag;cycling gloves;bicycle bag;bike bag;folding bike;bicycle pedals?","cycling;commuting;roads?;strap;bars?;wheels?;gears?;light;visibility;traffic;handlebars;car;mount;steel;aluminium;aluminum;lights;LED;rechargeable;safety"),
 ("apparel_with_stated_use","raincoat;rain jacket;rainproof jacket;cycling shoes;women's underwear;seamless underwear;leather boots;running socks;dress shirts?;yoga pants;hospital scrubs;army boots","wear;leather;wool;cotton;outdoor;waterproof;fabric;durable;breathable;seams?;comfort;fit;stretch;wash;sew;manufactur\\w*;design"),
 ("care_goods","bar soap;body lotion;skin lotion;shampoo bar;shampoo bars;homemade soap;handmade soap;body scrub;soap bar;beard wax;beard balm;organic cosmetics","plant\\w*;face;skin;hair;she[a-z]* butter;essential oil;olive oil;natural;ingredients;handmade;vegan;scent;fresh;organic"),
 ("fitted_home_hardware","wall shelves;folding tables?;wall mounted desk;standing desks?;patio furniture;outdoor heater;woodworking jigs?;drawer organizers?;cutlery set;bamboo toothbrush","wood;space;solid;paint\\w*;hand\\w*;wheels;slots?;steel;waterproof;portable;folding;height;spice;fruit;food;kitchen;bamboo"),
 ("food_and_drink_subscription","meat snacks;homemade jam;pepper sauce;barbecue sauce;cookie shop;loose leaf tea;roasted coffee;beef jerky;gluten-free cookies;artisan chocolates;artisan ice cream;natural soda;beer subscription","bottles?;jars?;batch;small;charcoal;pepper;recipes;ingredients;fresh;vegetables;dairy;gluten;sugar;coffee;tea;beef;chips;spicy;roast\\w*;local;organic"),
 ("fabricated_personal_articles","leather journals?;leather handbag;tote bags?;weekender bag;leather purse;handcrafted ring;enamel pins?;silver cufflinks;polymer clay earrings;pet collars?;dog collar;dog leash;nail polish","bag;stitch\\w*;zippers?;wax\\w*;cotton;solid;leather;waterproof;resin;paint\\w*;handmade;solvent;nylon;soft;adjustable;cord;bronze;silver;steel;gold"),
 ("practical_trainings","language course;learn Spanish;learn French;language lessons;language learning app;fitness classes;yoga instructor;teacher training;math tutoring;music lessons;typing course;financial literacy;workplace training","instruct\\w+;teac\\w+;students?;schools?;classes?;practic\\w+;teacher;instructor;tests?;lessons;vocabulary;beginner;trainer;education;training"),
 ("published_subject_book","cooking guide;photography guide;workout book;portrait book;collection of poems;collection of short stories;collection of essays;self-help book;rhyming book;illustrated picture book;interview collection;illustrated children's book;photo journal;holiday calendar","artwork;printing;hardcovers?;bound;pages?;paperbacks?;illustr\\w+;recipes;famil\\w+;healing;memoir;photograph\\w+;50 copies;school;limited edition"),
 ("specific_music_asset","music video;studio recording;press our vinyl;new CD;album of original songs;recording studio;audio documentary;music album;recording music;record an EP;vinyl pressing","vocal\\w*;mastering;cinema;songs?;post.production;video launch;recording;release;filming;camera;acoustic;guitars?;singer;band;lyrics;afford;animation;independent;crowdfunding"),
 ("specific_service_venue","ceramics studio;photography studio;gymnastics school;gymnastics equipment;art gallery;theatre space;community garden;climbing gym;skatepark;dog shelter;rescue sanctuary;skate park;foster animals","community;open\\w*;equip\\w*;construct\\w*;students?;shelter;training;rescue;building;exhibition;planting;photos; lighting;dog;animals;classes;garden;nonprofit"),
 ("dedicated_software","grocery shopping app;medical records app;mobile payment app;language learning app;recipe app;note taking app;website for teachers;lost pet app;fitness tracking app;photo editing app;mobile banking app;restaurant scheduling app","customers;database;business;store;photo;mobile;phone;manage\\w*;online;share;track\\w*;Android;iPhone;Apple;browser;record\\w*;students;calendar;ingredient;deliver\\w*;cash"),
 ("home_brew","home brewery;beer bottles;beer brewing;brewing equipment;brewing machine;beer brewing kit;new distillery;coffee roasting;vineyard","bottle;coffee;grain;beer;recipe;hops;pub;wine;brewing;growers;alcohol;distilling;grounds;funnel;local")
]
patterns=[(kind,re.compile(r"\b(?:"+"|".join(forms.split(";"))+r")\b",re.I),re.compile(r"\b(?:"+"|".join(details.split(";"))+r")\b",re.I)) for kind,forms,details in families]
guard=re.compile(r"\b(?:games?|gaming|hex\w*|maps?|board\w*game|miniatures?|dice|scenario|storyworld|playable|dungeon|D\s*&\s*D|ttrpg|rpg|gamebook|interactive|choose your own|"
                 r"special rewards|stretch goals|physical bonus|cofund|co-fund|bonus booklet|adventure module|tabletop|worldbuilding|illustrated campaign guide|bonus expansion)\b",re.I)
out=[]
for r in rows:
    if r["native_id"] in known or not r["source_enrichment"]:
        continue
    short=r["pitch"]
    if len(short)<60 or guard.search(r["title"]+" "+short):
        continue
    for kind,form,detail in patterns:
        a=form.search(short)
        if not a:
            continue
        b=next((x for x in detail.finditer(short) if (x.end()<=a.start() or x.start()>=a.end()) and x.group().casefold() not in a.group().casefold()),None)
        if b:
            out.append(dict(r,rule_id=kind,evidence_terms=[a.group(),b.group()]))
            break
out.sort(key=lambda r:(r["rule_id"],r["launch_year"],r["native_id"]))
(root/"r6-master-specific-formats.json").write_text(json.dumps(out,ensure_ascii=False))
print(len(out),collections.Counter(r["rule_id"] for r in out))
