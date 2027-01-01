import {crowAdjustedTier} from './crow-test-modifiers.mjs';
import {crowManualResult} from './crow-manual-check.mjs';
import {crowSpellbookRecipe,minorHealingBookId,crowSpellEffortEligible} from './crow-item-activation.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {readHistoryContext} from './game-history.mjs';
import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';

const activationHeroPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const digestPattern = /^[a-f0-9]{64}$/;

function readRoll(value) {
  const dice = parseChatDice(value?.formula);
  if (!dice || !Array.isArray(value.groups) || value.groups.length !== dice.groups.length) return null;
  const faces = [];
  for (const [i, group] of dice.groups.entries()) {
    const stored = value.groups[i];
    if (stored?.sign !== group.sign || stored.sides !== group.sides ||
        !Array.isArray(stored.faces) || stored.faces.length !== group.count) return null;
    const [min,max] = group.sides === 'F' ? [-1,1] : [1,group.sides];
    if (!stored.faces.every(face => Number.isInteger(face) && face >= min && face <= max)) return null;
    faces.push(...stored.faces.map(face => face - min));
  }
  // Reconstruct from the recorded faces. No random source is called.
  let face = 0;
  const reconstructed = rollChatDice(dice, () => faces[face++]);
  if(reconstructed.total!==value.total)return null;
  if(value.crowTest!==undefined){
    const checked=crowManualResult(reconstructed,value.crowTest);
    if(!checked||checked.tier!==value.crowTest.tier||checked.doom!==value.crowTest.doom||checked.critical!==value.crowTest.critical)return null;
    reconstructed.crowTest=checked;
  }
  return reconstructed;
}

function readActivation(row) {
  const a=row.activation;
  if(!a||(row.visibility==='gm'&&(a.role!=='master'||row.author!==undefined))||!digestPattern.test(row.activationRequest)||typeof a.hero!=='string'||
    !a.hero||a.hero.length>80||!['master','player'].includes(a.role)||typeof a.critical!=='boolean'||typeof a.doom!=='boolean'||
    ![1,2,3].includes(a.tier)||!Object.keys(a).every(k=>['hero','item','role','effect','tier','critical','doom','mode','amount','applied','remainingUsageDice','ammoRemaining','thrown','dismember','rangeTraits','hirelingRange','effortSpent','rolledTier'].includes(k)))return null;
  const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=216;
  const weapon=crowWeaponRecipe(a.item==='Knife'?{catalogue:'Knife'}:{itemId:a.item});
  if(a.hirelingRange!==undefined&&(!weapon||!['melee','ranged'].includes(a.mode)||!Number.isInteger(a.hirelingRange)||a.hirelingRange<1||a.hirelingRange>100))return null;
  if(a.rangeTraits!==undefined&&(!weapon?.ammo||a.mode!=='ranged'||!Array.isArray(a.rangeTraits)||!a.rangeTraits.length||new Set(a.rangeTraits).size!==a.rangeTraits.length||a.rangeTraits.some(id=>!['trait-archery-2','trait-archery-5'].includes(id))))return null;
  if(weapon&&(a.effortSpent!==undefined||a.rolledTier!==undefined))return null;
  if(weapon)return ['damage','miss'].includes(a.effect)&&['melee','ranged'].includes(a.mode)&&weapon[a.mode]&&
    (weapon.ammo?Number.isInteger(a.ammoRemaining)&&a.ammoRemaining>=0&&a.ammoRemaining<20:a.ammoRemaining===undefined)&&
    (a.thrown===undefined||(a.thrown===true&&a.mode==='ranged'&&!weapon.ammo))&&
    (weapon.quality==='dismember'&&a.critical?[1,2,3,4,5,6].includes(a.dismember):a.dismember===undefined)&&
    (a.effect==='damage'?amount(a.amount):a.amount===undefined)&&a.applied===undefined&&a.remainingUsageDice===undefined?a:null;
  const spell=crowSpellbookRecipe({itemId:a.item==='Spellbook · minor healing'?minorHealingBookId:a.item,stack:1});
  if(!spell||a.thrown!==undefined||a.ammoRemaining!==undefined||a.dismember!==undefined||a.mode!==undefined||![0,1].includes(a.remainingUsageDice))return null;
  if(a.effect==='spell-pending')return [1,2].includes(a.tier)&&!a.critical&&!a.doom&&a.amount===undefined&&a.applied===undefined&&a.effortSpent===undefined&&a.rolledTier===undefined?a:null;
  if(a.effortSpent!==undefined||a.rolledTier!==undefined){if(a.effortSpent!==1||![1,2].includes(a.rolledTier)||a.tier!==a.rolledTier+1||a.doom||a.critical||a.effect==='backlash')return null;}
  if(a.effect==='backlash'&&a.amount===undefined&&a.applied===undefined)return a;
  if(spell.id===minorHealingBookId)return a.effect==='healing'&&amount(a.amount)&&amount(a.applied)&&a.applied<=a.amount?a:null;
  return a.effect===(spell.timing==='Attk'&&a.tier===1?'spell-miss':'cast')&&a.amount===undefined&&a.applied===undefined?a:null;
}

function readOpponentAction(row) {
  const value=row.opponentAction;
  const localized=(entry,limit)=>entry&&Object.keys(entry).length===2&&
    ['ru','en'].every(lang=>typeof entry[lang]==='string'&&entry[lang].trim()&&entry[lang].length<=limit);
  if(!value||!digestPattern.test(row.opponentRequest)||
      !Object.keys(value).every(k=>['actor','action','effect','tier','doom','critical','extraAction','range','role'].includes(k))||
      (value.role!==undefined&&!['master','player'].includes(value.role))||(row.visibility==='gm'&&value.role==='player')||
      !localized(value.actor,100)||!localized(value.action,180)||!localized(value.effect,4096)||(value.range!==undefined&&!localized(value.range,180)))return null;
  if(row.rolls.length) {
    if(![1,2,3].includes(value.tier)||typeof value.doom!=='boolean'||typeof value.critical!=='boolean'||
        (value.extraAction!==undefined&&(!value.critical||value.extraAction!==false))||(value.doom&&value.tier!==1)||(value.critical&&value.tier!==3))return null;
  } else if(value.tier!==undefined||value.doom!==undefined||value.critical!==undefined||value.extraAction!==undefined)return null;
  return value;
}

function readRestEvent(value) {
  if(!value||!['start','finish','interrupt','roll','encounter'].includes(value.kind)||
     !value.text||Object.keys(value.text).length!==2||
     !['ru','en'].every(lang=>typeof value.text[lang]==='string'&&value.text[lang].trim()&&value.text[lang].length<=4096)||
     !Object.keys(value).every(key=>['kind','text'].includes(key)))return null;
  return {kind:value.kind,text:{ru:value.text.ru,en:value.text.en}};
}

export function readRollHistory(value) {
  if (!Array.isArray(value)) return null;
  const ids = new Set(),pendingKeys=new Set();
  const rows = [];
  for (const row of value) {
    if (!digestPattern.test(row?.id) || ids.has(row.id) || !Number.isSafeInteger(row.at) || row.at < 0 ||
        !['public','gm'].includes(row.visibility) ||
        (row.author !== undefined && (row.visibility !== 'gm' || !digestPattern.test(row.author))) ||
        (row.verifiedAuthor !== undefined && (!row.author || !digestPattern.test(row.verifiedAuthor))) ||
        !Array.isArray(row.rolls) || (!row.rolls.length && row.opponentAction===undefined && row.restEvent===undefined)) return null;
    const rolls = row.rolls.map(readRoll);
    if (rolls.some(roll => !roll)) return null;
    const activation=row.activation!==undefined&&readActivation(row);
    if(row.activation!==undefined&&!activation||row.activation===undefined&&row.activationRequest!==undefined||
        row.activationHeroId!==undefined&&(!activation||typeof row.activationHeroId!=='string'||!activationHeroPattern.test(row.activationHeroId)))return null;
    const pending=row.castPending,resolution=row.castResolution;
    if(pending!==undefined){
      if(!pending||typeof pending!=='object'||Array.isArray(pending)||!activation||activation.effect!=='spell-pending'||!row.activationHeroId||resolution!==undefined||Object.keys(pending).some(k=>!['modifier','tierShift','serial','healingBonus'].includes(k))||!Number.isInteger(pending.modifier)||pending.modifier< -1||pending.modifier>99||![-1,0,1].includes(pending.tierShift)||!Number.isSafeInteger(pending.serial)||pending.serial<0||!Number.isInteger(pending.healingBonus)||pending.healingBonus<0||pending.healingBonus>99||rolls.length!==2||rolls[0].groups.length!==1||rolls[0].groups[0]?.sides!==10||rolls[0].groups[0]?.faces.length!==2||!/^2d10(?:[+-]\d+)?$/.test(rolls[0].formula)||rolls[1].formula!=='1d6'||activation.remainingUsageDice!==Number(rolls[1].total>2))return null;
      const rolled=crowAdjustedTier(rolls[0],pending.tierShift),key=row.activationHeroId+':'+row.visibility;
      const diceModifier=rolls[0].total-rolls[0].groups[0].faces.reduce((sum,n)=>sum+n,0),delta=diceModifier-pending.modifier;
      const validBonus=pending.healingBonus===0||activation.item==='Spellbook · minor healing'&&pending.healingBonus===Math.max(1,pending.modifier);
      if(rolled.doom||rolled.critical||rolled.tier!==activation.tier||pendingKeys.has(key)||!validBonus||!(pending.tierShift===0?[-2,0,2].includes(delta):delta===0))return null;
      pendingKeys.add(key);
    }
    if(activation?.effect==='spell-pending'&&!pending||resolution!==undefined&&(!activation||pending||activation.mode!==undefined||!crowSpellbookRecipe({itemId:activation.item==='Spellbook · minor healing'?minorHealingBookId:activation.item,stack:1})||!digestPattern.test(resolution)))return null;
    const opponentAction=row.opponentAction!==undefined&&readOpponentAction(row);
    if(row.opponentAction!==undefined&&(!opponentAction||activation||row.author!==undefined)||row.opponentAction===undefined&&row.opponentRequest!==undefined)return null;
    const restEvent=row.restEvent!==undefined&&readRestEvent(row.restEvent);
    if(row.restEvent!==undefined&&(!restEvent||activation||opponentAction||row.author!==undefined||
      (restEvent.kind==='roll')!==Boolean(rolls.length)))return null;
    ids.add(row.id);
    rows.push({id:row.id,at:row.at,visibility:row.visibility,
      ...(row.author && {author:row.author}), ...(row.verifiedAuthor && {verifiedAuthor:row.verifiedAuthor}),
      ...(row.context && {context:readHistoryContext(row.context)}),...(activation&&{activation,activationRequest:row.activationRequest}),...(row.activationHeroId&&{activationHeroId:row.activationHeroId}),...(pending&&{castPending:pending}),...(resolution&&{castResolution:resolution}),
      ...(opponentAction&&{opponentAction,opponentRequest:row.opponentRequest}),...(restEvent&&{restEvent}),rolls});
  }
  return rows;
}

export function archivedRoll(event, id, audience, context) {
  const rolls = event.kind === 'roll' ? [event] : event.rolls;
  if (!rolls?.length) return;
  const visibility = event.visibility === 'gm' ? 'gm' : 'public';
  return readRollHistory([{id, at:event.at, visibility, ...audience, context, rolls}])?.[0];
}

export function rollHistoryPage(history, before, master, audience, limit = 30, withContext = false) {
  const rows = [];
  let pastCursor = before === null;
  for (let index = (history?.length ?? 0) - 1; index >= 0; index--) {
    const row = history[index];
    if(row.castPending)continue;
    const ownRoll = row.verifiedAuthor
      ? row.verifiedAuthor === audience?.verifiedAuthor
      : audience?.author && row.author === audience.author;
    if (!master && row.visibility !== 'public' && !ownRoll) continue;
    if (!pastCursor) {
      pastCursor = row.id === before;
      continue;
    }
    if (rows.length === limit) return {rows,before:rows.at(-1).id};
    rows.push({id:row.id,at:row.at,rolls:row.rolls,visibility:row.visibility,...(row.activation&&{activation:row.activation}),...(row.opponentAction&&{opponentAction:row.opponentAction}),...(row.restEvent&&{restEvent:row.restEvent}),...(withContext && row.context && {context:row.context})});
  }
  return {rows,before:null};
}

// This is an authorized sheet projection, not a second chat log. Generic
// public roll history deliberately does not expose the hero ID.
export function lastCrowItemActivations(history,cards,master=false,serial=0){
  const pending=new Set(cards.map(card=>card.id));
  const results=[];
  // An unresolved cast takes precedence over a later already-resolved action.
  // A sealed GM preparation cannot hide or lock the player's own result.
  const source=(history??[]).filter(row=>master||row.visibility==='public');
  const ordered=[...source.filter(row=>row.castPending).reverse(),...source.filter(row=>!row.castPending).reverse()];
  for(const row of ordered){
    if(!pending.size)break;
    if(!row.activation||!pending.delete(row.activationHeroId))continue;
    const a=row.activation,card=cards.find(c=>c.id===row.activationHeroId),spell=crowSpellbookRecipe({itemId:a.item==='Spellbook · minor healing'?minorHealingBookId:a.item,stack:1});
    const p=row.castPending;
    results.push({heroId:row.activationHeroId,activation:a,rolls:p?row.rolls.slice(0,1):row.rolls,...(p&&{pendingId:row.id,canEffort:!!(p.serial===serial&&crowSpellEffortEligible(card?.crow,spell)&&card.crow.Unconscious!==1&&card.crow.miasmaPermanent!==1)})});
  }
  return results;
}
