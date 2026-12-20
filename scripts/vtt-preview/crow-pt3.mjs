// MCDM Crows PT3, Character Booklet pp. 1–6, SHA256 4400d79d88581fb701c394a95d8207d6f59c5122a81c4c1121b4046e7a4f66c0
const starterRows = [
  {"name": "Acolyte of the Gardner", "boost": ["mind"], "stamina": 5, "trait": "Enchantment: Material Transfer", "skills": "Handle Pet, Nature Lore, Religious Lore, Benefaction, Elemental", "kit": [["Holy symbol", 1], ["Torch", 1], ["Spellbook · fire hands", 1], ["Spellbook · minor healing", 1], ["Spellbook · spark", 1]]},
  {"name": "Acolyte of the Healer", "boost": ["mind"], "stamina": 7, "trait": "Benefaction: Enhanced Healing", "skills": "Alchemy, Lift, Religious Lore, Benefaction", "kit": [["Holy symbol", 1], ["Surgical kit", 1], ["Torch", 1], ["Spellbook · minor blessing", 1], ["Spellbook · minor healing", 1]]},
  {"name": "Acolyte of the Smith", "boost": ["mind"], "stamina": 5, "trait": "Enchantment: Hands for Tools", "skills": "Alchemy, Blacksmithing, Enchanting, Religious Lore, Benefaction", "kit": [["Blacksmith’s tools", 1], ["Holy symbol", 1], ["Torch", 1], ["Spellbook · minor healing", 1], ["Spellbook · summon object", 1]]},
  {"name": "Acolyte of the Three", "boost": ["mind", "strength"], "stamina": 7, "trait": "Necromancy: Soul Absorption", "skills": "Monster Lore, Religious Lore, Necromancy, Chopping", "kit": [["Axe", 1], ["Torch", 1], ["Spellbook · bone capture", 1], ["Spellbook · minor curse", 1], ["Spellbook · monster sense", 1]]},
  {"name": "Acolyte of the Warrior", "boost": ["mind", "strength"], "stamina": 9, "trait": "Benefaction: First Responder", "skills": "Religious Lore, Benefaction, Chopping", "kit": [["Axe", 1], ["Holy symbol", 1], ["Torch", 1], ["Spellbook · minor healing", 1], ["Spellbook · minor ward", 1]]},
  {"name": "Alchemist", "boost": ["mind"], "stamina": 5, "trait": "Alchemy: Midnight Oil", "skills": "Alchemy, Enchanting, Magic Lore, Monster Lore, Nature Lore", "kit": [["Acid vial", 1], ["Alchemist’s tools", 1], ["Bucket", 1], ["Healing potion", 1], ["Lantern", 1], ["Oil flask", 1], ["Smoke bomb", 1]]},
  {"name": "Apprentice Mage", "boost": ["mind"], "stamina": 5, "trait": "Alteration: Alteration Stone", "skills": "Magic Lore, Alteration , Conjuration, Elemental, Illusion", "kit": [["Alteration stone", 1], ["Spellbook · jaunt", 1], ["Spellbook · light", 1], ["Spellbook · spark", 1], ["Spellbook · take shape", 1], ["Spellbook · thunder", 1]]},
  {"name": "Archer", "boost": ["agility"], "stamina": 7, "trait": "Archery: Point Blank", "skills": "Athletics, Stealth, Bow, Unarmed", "kit": [["Bear trap", 1], ["Quiver of arrows", 1], ["Shortbow", 1], ["Spyglass", 1], ["Torch", 1]]},
  {"name": "Assassin", "boost": ["agility"], "stamina": 5, "trait": "Thievery: Sieze the Advantage", "skills": "Gymnastics, Stealth, Thievery, Bow, Slashing", "kit": [["Knife", 1], ["Poison vial", 1], ["Quiver of arrows", 1], ["Shortbow", 1], ["Torch", 1]]},
  {"name": "Beggar", "boost": ["mind", "strength", "agility"], "stamina": 7, "trait": "Leverage: More for Less", "skills": "Endurance, Lift, Search, Stealth", "kit": [["Gluepot", 1], ["Padlock", 1], ["Pot", 1], ["String", 1], ["Tent", 1], ["Torch", 1]]},
  {"name": "Blacksmith", "boost": ["strength"], "stamina": 7, "trait": "Smithing: Double Duty", "skills": "Blacksmithing, Endurance, Lift, Bashing", "kit": [["Bear trap", 1], ["Blacksmith’s tools", 1], ["Chain", 1], ["Maul", 1], ["Torch", 1]]},
  {"name": "Bodyguard", "boost": ["strength"], "stamina": 9, "trait": "Armor: Interposing Arm", "skills": "Endurance, Search, Slashing", "kit": [["Ball bearings", 1], ["Light armor", 1], ["Shield", 1], ["Sword", 1], ["Torch", 1]]},
  {"name": "Cartographer", "boost": ["mind"], "stamina": 7, "trait": "Travel: Orienteering", "skills": "Historical Lore, Nature Lore, Navigate, Search", "kit": [["Compass", 1], ["Journal", 1], ["Lantern", 1], ["Lore book (Historical Lore)", 1], ["Oil flask", 1], ["Quill and inkpot", 1]]},
  {"name": "Conjurer", "boost": ["mind"], "stamina": 7, "trait": "Conjuration: Jumper", "skills": "Handle Pet, Magic Lore, Monster Lore, Conjuration", "kit": [["Chain", 1], ["Torch", 1], ["Spellbook · jaunt", 1], ["Spellbook · summon object", 1], ["Spellbook · teleport object", 1]]},
  {"name": "Cook", "boost": ["mind", "strength", "agility"], "stamina": 7, "trait": "Camping: Hearty Meals", "skills": "Alchemy, Endurance, Nature Lore, Slashing", "kit": [["Cook’s utensils", 1], ["Hearty ration", 2], ["Pot", 1], ["Torch", 1]]},
  {"name": "Duelist", "boost": ["agility"], "stamina": 9, "trait": "Slashing: Finesse the Blade", "skills": "Gymnastics, Historical Lore, Slashing", "kit": [["Light armor", 1], ["Lore book (Historical Lore)", 1], ["Mirror", 1], ["Sword", 1], ["Torch", 1]]},
  {"name": "Entertainer", "boost": ["agility"], "stamina": 5, "trait": "Camping: Song of Rest", "skills": "Athletics, Gymnastics, Handle Pet, Historical Lore, Thievery", "kit": [["11-foot pole", 1], ["Mirror", 1], ["Musical instrument (lute)", 1], ["Smoke bomb", 1], ["Torch", 1]]},
  {"name": "Executioner", "boost": ["strength"], "stamina": 9, "trait": "Chopping: Chop ‘Em Down", "skills": "Lift, Chopping, Unarmed", "kit": [["Chain", 1], ["Greataxe", 1], ["Ladder", 1], ["Padlock", 1], ["Torch", 1]]},
  {"name": "Farmer", "boost": ["strength"], "stamina": 7, "trait": "Pets: Buddy", "skills": "Endurance, Handle Pet, Lift, Nature Lore", "kit": [["11-foot pole", 1], ["Animal feed", 6], ["Goat (pet)", 1], ["Pot", 1], ["Torch", 1]]},
  {"name": "Gladiator", "boost": ["strength"], "stamina": 9, "trait": "Stabbing: Bury the Point", "skills": "Athletics, Lift, Stabbing", "kit": [["Light armor", 1], ["Mirror", 1], ["Pike", 1], ["Rage potion", 1], ["Torch", 1]]},
  {"name": "Hunter", "boost": ["agility"], "stamina": 5, "trait": "Travel: Foraging Expert", "skills": "Handle Pet, Nature Lore, Navigate, Stealth, Bow", "kit": [["Animal feed", 6], ["Bear trap", 1], ["Dog (pet)", 1], ["Quiver of arrows", 1], ["Shortbow", 1], ["Torch", 1]]},
  {"name": "Hydromancer", "boost": ["mind"], "stamina": 7, "trait": "Elemental: Water Shield", "skills": "Alchemy, Enchanting, Magic Lore, Elemental", "kit": [["Gluepot", 1], ["Journal", 1], ["Quill and inkpot", 1], ["Torch", 1], ["Spellbook · create water", 1], ["Spellbook · stream", 1]]},
  {"name": "Illusionist", "boost": ["mind"], "stamina": 5, "trait": "Illusion: Lasting Illusion", "skills": "Magic Lore, Monster Lore, Stealth, Thievery, Illusion", "kit": [["Card deck", 1], ["Smoke bomb", 1], ["Whistle", 1], ["Spellbook · cacophony", 1], ["Spellbook · light", 1], ["Spellbook · minor phantasm", 1]]},
  {"name": "Keraunomancer", "boost": ["mind"], "stamina": 7, "trait": "Elemental: Hurl the Storm", "skills": "Blacksmithing, Magic Lore, Elemental, Bashing", "kit": [["Mace", 1], ["Net", 1], ["Torch", 1], ["Spellbook · spark", 1], ["Spellbook · thunder", 1]]},
  {"name": "Knight", "boost": ["strength"], "stamina": 9, "trait": "Slashing: Swordplay", "skills": "Handle Pet, Historical Lore, Slashing", "kit": [["Animal feed", 6], ["Greatsword", 1], ["Lantern", 1], ["Light armor", 1], ["Oil flask", 1], ["Riding horse (pet)", 1]]},
  {"name": "Merchant", "boost": ["mind"], "stamina": 7, "trait": "Camping: Equipment Inspection", "skills": "Historical Lore, Lift, Navigate, Search", "kit": [["Journal", 1], ["Lantern", 1], ["Merchant’s scales", 1], ["Oil flask", 1], ["Quill and ink pot", 1], ["gc", 50]]},
  {"name": "Miner", "boost": ["strength"], "stamina": 7, "trait": "Leverage: Lasting Light", "skills": "Athletics, Endurance, Lift, Stabbing", "kit": [["Chalk", 1], ["Grappling hook", 1], ["Lantern", 1], ["Miner’s pick", 1], ["Oil flask", 1], ["Shovel", 1], ["Spear", 1]]},
  {"name": "Noble", "boost": ["agility", "mind"], "stamina": 7, "trait": "Reputation: Call Daddy", "skills": "Handle Pet, Historical Lore, Magical Lore, Religious Lore", "kit": [["Animal feed", 6], ["Lantern", 1], ["Lore book (Historical Lore)", 1], ["Oil flask", 1], ["Riding horse (pet)", 1], ["gc", 50]]},
  {"name": "Pugilist", "boost": ["agility", "strength"], "stamina": 9, "trait": "Unarmed: Pack a Punch", "skills": "Athletics, Gymnastics, Unarmed", "kit": [["Chalk", 1], ["Light armor", 1], ["Lore book (Monster Lore)", 1], ["Net", 1], ["Rage potion", 1], ["Torch", 1]]},
  {"name": "Pyromancer", "boost": ["mind"], "stamina": 5, "trait": "Elemental: Burn Baby", "skills": "Alchemy, Enchanting, Historical Lore, Magic Lore, Elemental", "kit": [["Magnifying glass", 1], ["Smoke bomb", 1], ["String", 1], ["Torch", 1], ["Spellbook · fire hands", 1], ["Spellbook · fire lance", 1]]},
  {"name": "Sage", "boost": ["mind"], "stamina": 5, "trait": "Knowledge: Cram", "skills": "Historical Lore, Magic Lore, Monster Lore, Nature Lore, Religious Lore", "kit": [["Ball bearings", 1], ["Journal", 1], ["Lore book (Monster Lore)", 1], ["Lore book (Nature Lore)", 1], ["Quill and ink pot", 1], ["Torch", 1]]},
  {"name": "Soldier", "boost": ["strength"], "stamina": 9, "trait": "Armor: Stalwart", "skills": "Endurance, Bow, Stabbing", "kit": [["Light armor", 1], ["Quiver of arrows", 1], ["Shortbow", 1], ["Spear", 1], ["Torch", 1]]},
  {"name": "Thief", "boost": ["agility"], "stamina": 5, "trait": "Thievery: Stealthy", "skills": "Athletics, Gymnastics, Search, Stealth, Thievery", "kit": [["Crowbar", 1], ["Knife", 1], ["Grappling hook", 1], ["Lockpick set", 1], ["Smoke bomb", 1], ["Torch", 1]]},
  {"name": "Tinkerer", "boost": ["mind"], "stamina": 5, "trait": "Knowledge: Improvised Equipment", "skills": "Alchemy, Blacksmithing, Enchanting, Thievery, Chopping", "kit": [["Alchemist’s tools", 1], ["Blacksmith’s tools", 1], ["Handaxe", 1], ["Lockpick set", 1], ["Soap", 1], ["Torch", 1]]},
  {"name": "Transmuter", "boost": ["mind"], "stamina": 5, "trait": "Alteration: Lasting Alteration", "skills": "Alchemy, Blacksmithing, Enchanting, Magic Lore, Alteration", "kit": [["Chalk", 1], ["Torch", 1], ["Spellbook · jaunt", 1], ["Spellbook · animal form", 1], ["Spellbook · repair", 1], ["Spellbook · take shape", 1]]},
  {"name": "Village Watch", "boost": ["strength"], "stamina": 9, "trait": "Armor: Stand Strong", "skills": "Athletics, Search, Stabbing", "kit": [["Chain", 1], ["Lantern", 1], ["Light armor", 1], ["Oil flask", 1], ["Padlock", 1], ["Pike", 1], ["Whistle", 1]]}
];

export const crowExpertiseGroups = {
 general:{en:'General',ru:'Общие'}, spell:{en:'Spellcasting',ru:'Магия'}, weapon:{en:'Weapons',ru:'Оружие'}
};
// Public Test 3: Rules PDF p. 9; Character Booklet pp. 1–6, 49.
const expertiseRows = {
 general:[
   ["alchemy","Alchemy","Алхимия"],
   ["athletics","Athletics","Атлетика"],
   ["blacksmithing","Blacksmithing","Кузнечное дело"],
   ["enchanting","Enchanting","Зачарование"],
   ["endurance","Endurance","Стойкость"],
   ["gymnastics","Gymnastics","Акробатика"],
   ["handle-pet","Handle Pet","Уход за питомцами"],
   ["historical-lore","Historical Lore","История"],
   ["lift","Lift","Подъём тяжестей"],
   ["magic-lore","Magic Lore","Знание магии","Magical Lore"],
   ["monster-lore","Monster Lore","Знание чудовищ"],
   ["nature-lore","Nature Lore","Знание природы"],
   ["navigate","Navigate","Ориентирование"],
   ["religious-lore","Religious Lore","Знание религии"],
   ["search","Search","Поиск"],
   ["stealth","Stealth","Скрытность"],
   ["thievery","Thievery","Воровство"]
 ],
 spell:[
   ["alteration","Alteration","Преобразование"],
   ["benefaction","Benefaction","Помощь"],
   ["conjuration","Conjuration","Призывание"],
   ["elemental","Elemental","Стихии"],
   ["illusion","Illusion","Иллюзия"],
   ["necromancy","Necromancy","Некромантия"]
 ],
 weapon:[
   ["bashing","Bashing","Дробящие удары"],
   ["bow","Bow","Стрельба из лука"],
   ["chopping","Chopping","Рубка"],
   ["slashing","Slashing","Рубящие удары"],
   ["stabbing","Stabbing","Колющие удары"],
   ["unarmed","Unarmed","Рукопашная"]
 ]
};
const benefitRows = [
 ["animal-lover","Animal Lover","Любитель животных"],
 ["caretaker","Caretaker","Опекун"],
 ["concerned","Concerned","Неравнодушный"],
 ["crafty","Crafty","Умелец"],
 ["foodie","Foodie","Гурман"],
 ["magic-enthusiast","Magic Enthusiast","Любитель магии"],
 ["money-bags","Money Bags","Богач"],
 ["monster-collector","Monster Collector","Коллекционер чудовищ"],
 ["rival","Rival","Соперник"],
 ["smarty-pants","Smarty Pants","Умник"]
];
const source = (book,page) => Object.freeze({edition:'PT3',book,page});
const rulesExpertises=source('rules',9), characterBenefits=source('characters',49);
export const crowExpertises=Object.freeze(Object.entries(expertiseRows).flatMap(([group,rows])=>
 rows.map(([id,en,ru,...aliases])=>Object.freeze({id,group,label:Object.freeze({en,ru}),aliases:Object.freeze(aliases),source:rulesExpertises}))));
export const crowNpcBenefits=Object.freeze(benefitRows.map(([id,en,ru])=>Object.freeze({
 id,group:'npc-benefit',label:Object.freeze({en,ru}),aliases:Object.freeze([]),source:characterBenefits
})));
const keyOf = value => String(value??'').trim().replace(/\s+/gu,' ').toLowerCase();
function indexed(entries) {
 const result=new Map();
 for(const entry of entries)for(const value of [entry.id,entry.label.en,entry.label.ru,...entry.aliases]){
  const key=keyOf(value);
  if(result.has(key)&&result.get(key)!==entry)throw new Error('Ambiguous Crows PT3 catalogue label: '+value);
  result.set(key,entry);
 }
 return result;
}
const expertises=indexed(crowExpertises), benefits=indexed(crowNpcBenefits);
export const crowExpertise = value => expertises.get(keyOf(value));
export const crowNpcBenefit = value => benefits.get(keyOf(value));
// Keep the exact original spelling and spacing for records the player wrote.
export const crowExpertiseParts = text => typeof text==='string'&&text!=='' ?
 text.split(',').map(raw=>({raw,entry:crowExpertise(raw)})) : [];
export const backgrounds=starterRows.map(row=>{
 const entries=crowExpertiseParts(row.skills).map(part=>part.entry);
 if(entries.some(entry=>!entry))throw new Error('Invalid PT3 starter expertise: '+row.name);
 return {...row,expertiseIds:entries.map(entry=>entry.id),canonicalSkills:entries.map(entry=>entry.label.en).join(', ')};
});
