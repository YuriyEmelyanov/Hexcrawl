import {crowTrait} from './crow-traits.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';

export function crowItemActivationText(action,rolls,language,formatRoll=(roll)=>`${roll.formula}: ${roll.groups.flatMap(group=>group.faces).join(', ')} = ${roll.total}`) {
    const label=(ru,en)=>language==='ru'?ru:en;
    const knife=Boolean(action.mode);
    const weaponName=crowPT3BaseItemById(action.item);
    const weapon=knife?crowWeaponRecipe(action.item==='Knife'?{catalogue:'Knife'}:{itemId:action.item}):undefined;
    const traits=(action.rangeTraits??[]).map(crowTrait).filter(Boolean);
    const range=(action.hirelingRange??weapon?.[action.mode])+2*traits.length;
    const reach=Number.isSafeInteger(range)?label('Дальность','Range')+': '+range+' '+label('кл.','sq.')+(traits.length?' ('+traits.map(t=>t.label[language==='ru'?'ru':'en']).join(', ')+')':''):'';
    const used=knife?(action.item==='Knife'?(action.mode==='ranged'?label('метает нож','throws a knife'):label('атакует ножом','attacks with a knife')):
      label(action.mode==='ranged'?'атакует на расстоянии: ':'атакует вблизи: ',action.mode==='ranged'?'makes a ranged attack: ':'makes a melee attack: ')+
      (label(weaponName?.ru??action.item,weaponName?.en??action.item))):
      action.item==='Spellbook · minor healing'?label('применяет «Малое исцеление» на себя','casts Minor Healing on themself'):
        label('бросает заклинание: ','rolls spell: ')+label(weaponName?.ru??action.item,weaponName?.en??action.item);
    const result=action.effect==='spell-pending'?label('Выберите: оставить результат или потратить 1 Усилие','Keep the result or spend 1 Effort'):
      action.effect==='damage'?label('Урон','Damage')+': '+action.amount:
      action.effect==='miss'?(action.mode==='melee'?label('Промах. Возможна контратака','Miss. A counter is possible'):
        label('Промах. Если рядом с целью союзники, проверь случайное попадание','Miss. Check for friendly fire if allies are next to the target')):
      action.effect==='healing'?label('Восстановлено выносливости','Stamina restored')+': '+action.applied:
      action.effect==='spell-miss'?label('Промах заклинания','Spell attack misses'):
      action.effect==='cast'?label('Эффект по карточке; цель определяет игрок с ведущим','Use this tier on the card; player and GM resolve the target'):
      label('Магическая отдача. Эффект определяет ведущий','Magical backlash. GM resolves the effect');
    const fortune=action.critical?(knife?label('Крит: ещё одно действие','Crit: one extra action'):label('Крит','Crit')):
      action.doom?label('Рок','Doom'):'';
    return [action.hero+' '+used,label('Ступень','Tier')+' '+action.tier,action.effortSpent?label('Усилие −1: ','Effort −1: ')+action.rolledTier+' → '+action.tier:'',fortune,result,reach,
      action.thrown?label('Брошенное оружие можно подобрать в схроне на гексе боя','Thrown weapon can be recovered from the stash in the battle hex'):'',
      action.ammoRemaining!==undefined?label('Осталось боеприпасов','Ammo remaining')+': '+action.ammoRemaining:'',
      action.dismember?label('Увечье: ведущий сверяется с таблицей','Dismember: GM consults the table')+' '+action.dismember:'',
      action.remainingUsageDice===0?label('Книга исчерпана','Book depleted'):'',...rolls.map(formatRoll)].filter(Boolean).join(' · ');
  }
