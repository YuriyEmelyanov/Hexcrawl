import {crowRuleLabel} from './crow-profile-locale.mjs';

const pages=['Alchemy','Alteration','Archery','Armor','Bashing','Benefaction','Blacksmithing','Camping',
  'Chopping','Conjuration','Elemental','Enchantment','Illusion','Knowledge','Leverage','Necromancy','Pets',
  'Reputation','Slashing','Stabbing','Thievery','Travel','Unarmed'];
export function crowPT3TraitSource(id,ru){
  const canonical=crowRuleLabel('trait',id,false);
  const title=crowRuleLabel('trait',id,ru);
  let group=canonical?.split(':',1)[0];
  if(group==='Smithing')group='Blacksmithing';
  const position=pages.indexOf(group);
  return position<0?undefined:{book:'characters',page:position+8,name:title};
}

// Summaries in our own words, with timing. They are reminders, not live modifiers.
const situational={
  'Enchantment: Material Transfer':['За отдых поменяй материалы двух совместимых предметов брони или оружия.','During a rest, swap materials between two compatible weapons or armor pieces.'],
  'Enchantment: Hands for Tools':['Алхимия, кузнечное дело и зачарование не требуют инструментов.','Alchemy, smithing, and enchanting need no tools.'],
  'Necromancy: Soul Absorption':['Убийство некромантией даёт защиту на Разум (мин. 1) до отдыха.','A Necromancy kill grants AD equal to Mind (min. 1) until you finish a rest.'],
  'Benefaction: First Responder':['Когда существо в дальности получает урон, реакцией примени готовое заклинание Помощи, лечащее выносливость.','When a creature in range takes damage, use a reaction to cast a prepared Stamina-healing Benefaction spell on it.'],
  'Alchemy: Midnight Oil':['За отдых две алхимические проверки: один или разные предметы.','Make two Alchemy tests during a rest, for the same or different items.'],
  'Alteration: Alteration Stone':['За отдых создай камень преобразования; прошлый исчезает.','Make an Alteration stone during a rest; the previous one disappears.'],
  'Thievery: Sieze the Advantage':['Попадание оружием с Ловкостью, преимуществом и без помехи: урон +Ловкость (мин. 1).','On a weapon hit using Agility with an edge and no bane, add Agility to damage (min. 1).'],
  'Leverage: More for Less':['Последняя кость использования обычной вещи расходуется только на 1.','The final usage die of a mundane item is spent only on a 1.'],
  'Smithing: Double Duty':['За отдых две кузнечные проверки: один или разные предметы.','Make two Smithing tests during a rest, for the same or different items.'],
  'Armor: Interposing Arm':['Реакцией прими на щит с защитой 1+ урон атаки по соседнему существу.','React to an adjacent creature being attacked: absorb damage with a shield that has at least 1 AD.'],
  'Travel: Orienteering':['Проводник с компасом бросает дважды и выбирает результат.','When guiding with a compass, roll twice and choose the result.'],
  'Slashing: Finesse the Blade':['С мечом можно использовать Ловкость вместо Силы для атаки и урона.','You can use Agility instead of Strength for attacks and damage with a sword.'],
  'Chopping: Chop ‘Em Down':['На крите рубящим оружием дважды брось рассечение и выбери.','On a chopping-weapon critical hit, roll the sever result twice and choose.'],
  'Pets: Buddy':['За отдых выбери питомцев по Разуму (мин. 1). Преимущество на проверки Разума с ними до нового выбора.','At rest, choose pets equal to Mind (min. 1). Gain an edge on relevant Mind tests until you choose again.'],
  'Stabbing: Bury the Point':['При ближнем попадании колющим оружием можешь удвоить урон. Оружие не работает до починки за отдых.','On a melee stabbing hit, you can double damage; the weapon cannot be used until repaired during a rest.'],
  'Elemental: Water Shield':['Стихийное заклинание может дать защиту на Разум (мин. 1) до отдыха.','An Elemental spell can grant AD equal to Mind (min. 1) until you finish a rest.'],
  'Illusion: Lasting Illusion':['+1 кость длительности иллюзии.','Illusions gain 1 duration die.'],
  'Elemental: Hurl the Storm':['К дальности дальнего стихийного заклинания добавь Разум (мин. 1).','Add Mind (min. 1) to the distance of ranged Elemental spells.'],
  'Slashing: Swordplay':['К парированию режущим оружием добавь Силу (мин. 1).','Add Strength (min. 1) to parries with a slashing weapon.'],
  'Camping: Equipment Inspection':['За отдых выбери до 3 вещей. Первая проверка каждой до следующего отдыха с преимуществом.','At rest choose up to 3 items. Each gets an edge on its first test before the next rest.'],
  'Leverage: Lasting Light':['+1 к максимуму костей обычного источника света.','Mundane light sources gain 1 maximum usage die.'],
  'Reputation: Call Daddy':['При покупках считай выбранного торговца своей деревни на уровень выше; меняй выбор раз за цикл.','Treat a chosen merchant in your village as one level higher for purchases; change once per cycle.'],
  'Unarmed: Pack a Punch':['Пустая рука — лёгкое оружие: II 2+С/Л, III 4+С/Л.','An empty hand is a light weapon: II 2+Str/Agi, III 4+Str/Agi.'],
  'Elemental: Burn Baby':['Урон стихийного заклинания +Разум (мин. 1).','Add Mind (min. 1) to Elemental spell damage.'],
  'Knowledge: Cram':['За одно занятие отдыха прочти две книги знаний.','Read two lore books in one rest activity.'],
  'Thievery: Stealthy':['Без брони брось скрытность дважды и выбери.','Without armor, roll Stealth twice and choose.'],
  'Knowledge: Improvised Equipment':['За отдых создай замену обычной вещи на одно применение. Если есть длительность, она равна 1 ходу исследования.','At rest make a single-use substitute for a mundane item. If timed, it lasts 1 exploration turn.'],
  'Alteration: Lasting Alteration':['+1 кость длительности преображения.','Alterations gain 1 duration die.'],

  'Archery: Point Blank':['При атаке из лука соседний враг не даёт помеху.','An adjacent enemy doesn’t penalize your bow attack.'],
  'Camping: Hearty Meals':['Во время отдыха кухонной утварью можно превратить обычный рацион в сытный.','As a rest activity, cook an ordinary ration into a hearty one using cook’s utensils.'],
  'Camping: Song of Rest':['Если играешь на инструменте во время отдыха, отдыхавшие вместе союзники получают Благословение.','Playing an instrument as your rest activity blesses allies who rest with you.'],
  'Benefaction: Enhanced Healing':['Если заклинание Помощи восстанавливает выносливость, добавь к лечению свой Разум (минимум 1).','Add your Mind (at least 1) to Stamina restored by a Benefaction spell.'],
  'Conjuration: Jumper':['Дальность телепортации через заклинание Призывания увеличивается на Разум (минимум 1).','Conjuration teleports go extra squares equal to your Mind (at least 1).'],
  'Travel: Foraging Expert':['Если как следопыт нашёл хотя бы один рацион, добавь ещё рацион или корм.','If tracking yields at least one ration, add a ration or animal feed.']
};
export function crowPT3TraitReminder(id,ru) {
  return situational[crowRuleLabel('trait',id,false)]?.[ru?0:1];
}

const armorEffects={
 'Armor: Stalwart':['В броне. Принудительное перемещение −1; нельзя сбить с ног атаками I/II и сопротивлением II/III.','In armor: forced movement −1; immune to knockdowns from tier I/II attacks and tier II/III resistance.'],
 'Armor: Stand Strong':['+1 к броскам сопротивления Силой.','+1 to Strength resistance rolls.']
};
export function crowPT3TraitEffect(id,ru,{wearsArmor=false}={}){
 const armor=armorEffects[crowRuleLabel('trait',id,false)];
 if(armor)return wearsArmor?{active:true,text:armor[ru?0:1]}:null;
 const text=crowPT3TraitReminder(id,ru);
 return text?{active:false,text}:undefined;
}

// Short play reminders from PT3 Characters p.49, not computed modifiers.
const connectionEffects = {
 'animal-lover':['В деревне бесплатно кормит питомцев. За отдых они снимают ещё 2 раны (3 при процветании 6+).','Free pet food in the village. Pets heal 2 extra wounds on rest (3 at Prosperity 6+).'],
 caretaker:['За отдых у него дома снимаешь ещё 2 раны (3 при процветании 6+).','Rest at their home to heal 2 extra wounds (3 at Prosperity 6+).'],
 concerned:['При выходе из деревни даёт факел раз за цикл.','One torch on leaving the village, once per cycle.'],
 crafty:['В деревне +2 к ремесленным проверкам.','+2 on crafting tests in the village.'],
 foodie:['Перед отъездом даёт рационы: половина процветания, минимум 1. Раз за цикл.','Before departure, get rations equal to half Prosperity (minimum 1), once per cycle.'],
 'magic-enthusiast':['За день опознаёт магические вещи по числу процветания, минимум 1.','Identifies magic items per day equal to Prosperity, minimum 1.'],
 'money-bags':['В деревне: заём до 100 зм × процветание (минимум 100). Новый после возврата.','In the village: loan up to 100 gc × Prosperity (minimum 100); repay before borrowing again.'],
 'monster-collector':['Меняет 5 частей чудовищ одного вида на 1 часть нужного вида.','Trades 5 monster parts of one type for 1 part of the desired type.'],
 rival:['Раз за цикл: спор на 50 зм перед походом в руины. По возвращении чётный бросок — твоя победа.','Once per cycle: wager 50 gc before exploring ruins. Roll even on return to win.'],
 'smarty-pants':['В деревне на доступный вопрос отвечает через день; один вопрос за раз.','In the village, answers a question it can research in one day; one at a time.']
};
export function crowPT3ConnectionReminder(id,ru) {
 return connectionEffects[id]?.[ru?0:1];
}

// PT3 Rules pp. 8–9. Paraphrases identify the use case; the standard
// Effort rule is attached only to the expertise selected for inspection.
const expertiseUse={
  alchemy:['Создание и знание зелий, ядов и бомб.','Make or identify potions, poisons, and bombs.'],
  athletics:['Лазание, прыжки и плавание.','Climbing, jumping, and swimming.'],
  blacksmithing:['Создание и знание металлических инструментов, брони и оружия.','Make or identify metal tools, armor, and weapons.'],
  enchanting:['Создание и знание магических вещей.','Make or identify magic items.'],
  endurance:['Длительное физическое или умственное напряжение.','Sustain strenuous physical or mental activity.'],
  gymnastics:['Неустойчивые и узкие опоры, кувырки.','Cross narrow or unstable surfaces, or tumble.'],
  'handle-pet':['Взаимодействие с питомцами.','Interact with pets.'],
  'historical-lore':['Значимые события прошлого.','Know significant historical events.'],
  lift:['Подъём, переноска и метание тяжёлых предметов.','Lift, carry, or throw heavy objects.'],
  'magic-lore':['Магические места, заклинания, предметы и явления.','Know magical places, spells, items, and phenomena.'],
  'monster-lore':['Экология, сильные и слабые стороны чудовищ.','Know monsters’ ecology, strengths, and weaknesses.'],
  'nature-lore':['Растения, животные и погода.','Know natural flora, fauna, and weather.'],
  navigate:['Путешествие без потери направления.','Travel without getting lost.'],
  'religious-lore':['Мифология и религиозные обычаи.','Know religious mythology and practices.'],
  search:['Поиск важных деталей и предметов.','Search for important details and items.'],
  stealth:['Прятаться и красться.','Hide or sneak.'],
  thievery:['Механизмы, замки, карманы и ловкость рук.','Disable devices, open locks, pick pockets, or use sleight of hand.'],
  alteration:['Сотворение заклинаний Преображения.','Cast Alteration spells.'],
  benefaction:['Сотворение заклинаний Помощи.','Cast Benefaction spells.'],
  conjuration:['Сотворение заклинаний Призывания.','Cast Conjuration spells.'],
  elemental:['Сотворение стихийных заклинаний.','Cast Elemental spells.'],
  illusion:['Сотворение иллюзий.','Cast Illusion spells.'],
  necromancy:['Сотворение заклинаний Некромантии.','Cast Necromancy spells.'],
  bashing:['Атаки дробящим оружием.','Attack with bashing weapons.'],
  bow:['Атаки из лука.','Attack with bows.'],
  chopping:['Атаки рубящим оружием.','Attack with chopping weapons.'],
  slashing:['Атаки режущим оружием.','Attack with slashing weapons.'],
  stabbing:['Атаки колющим оружием.','Attack with stabbing weapons.'],
  unarmed:['Атаки природным оружием.','Attack with natural weapons.']
};
export function crowPT3ExpertiseRule(id,ru){
 const use=Object.hasOwn(expertiseUse,id)?expertiseUse[id]?.[ru?0:1]:undefined;
 if(!use)return;
 return use+(ru?' После подходящей проверки без Рока потрать 1 Усилие, чтобы поднять результат на ступень, максимум до III. Не более одной специализации и 1 Усилия за проверку.':
   ' After a non-doom test it applies to, spend 1 Effort to raise the result one tier, up to III. Only one expertise and 1 Effort per test.');
}

export function crowPT3TraitRule(id,ru){
 if(crowRuleLabel('trait',id,false)==='Enchantment: Material Transfer')
   return ru?'За занятие отдыха коснись двух предметов брони или оружия из разных материалов. Если оба предмета можно изготовить из одного материала, их материалы меняются местами.':
     'As a rest activity, touch two weapons or armor pieces made from different materials. They exchange materials if both items could be made from the same material.';
 return crowPT3TraitEffect(id,ru,{wearsArmor:true})?.text;
}
