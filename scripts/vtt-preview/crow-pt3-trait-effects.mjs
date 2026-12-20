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
 'Armor: Stalwart':['Принудительное перемещение короче на 1; часть эффектов сбивания с ног не действует.','Forced movement is 1 square shorter; some knockdown results do not apply.'],
 'Armor: Stand Strong':['+1 к броскам сопротивления Силой.','+1 to Strength resistance rolls.']
};
export function crowPT3TraitEffect(id,ru,{wearsArmor=false}={}){
 const armor=armorEffects[crowRuleLabel('trait',id,false)];
 if(armor)return wearsArmor?{active:true,text:armor[ru?0:1]}:null;
 const text=crowPT3TraitReminder(id,ru);
 return text?{active:false,text}:undefined;
}
