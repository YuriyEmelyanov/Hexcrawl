import {readHistoryContext} from './game-history.mjs';
import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';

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
  return reconstructed.total === value.total ? reconstructed : null;
}

function readActivation(row) {
  const a=row.activation;
  if(!a||row.visibility!=='public'||!digestPattern.test(row.activationRequest)||typeof a.hero!=='string'||
    !a.hero||a.hero.length>80||!['master','player'].includes(a.role)||typeof a.critical!=='boolean'||typeof a.doom!=='boolean'||
    ![1,2,3].includes(a.tier)||!Object.keys(a).every(k=>['hero','item','role','effect','tier','critical','doom','mode','amount','applied','remainingUsageDice'].includes(k)))return null;
  const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=202;
  if(a.item==='Knife')return ['damage','miss'].includes(a.effect)&&['melee','ranged'].includes(a.mode)&&
    (a.effect==='damage'?amount(a.amount):a.amount===undefined)&&a.applied===undefined&&a.remainingUsageDice===undefined?a:null;
  if(a.item!=='Spellbook · minor healing'||a.mode!==undefined||![0,1].includes(a.remainingUsageDice))return null;
  return (a.effect==='healing'&&amount(a.amount)&&amount(a.applied)&&a.applied<=a.amount)||
     (a.effect==='backlash'&&a.amount===undefined&&a.applied===undefined)?a:null;
}

export function readRollHistory(value) {
  if (!Array.isArray(value)) return null;
  const ids = new Set();
  const rows = [];
  for (const row of value) {
    if (!digestPattern.test(row?.id) || ids.has(row.id) || !Number.isSafeInteger(row.at) || row.at < 0 ||
        !['public','gm'].includes(row.visibility) ||
        (row.author !== undefined && (row.visibility !== 'gm' || !digestPattern.test(row.author))) ||
        (row.verifiedAuthor !== undefined && (!row.author || !digestPattern.test(row.verifiedAuthor))) ||
        !Array.isArray(row.rolls) || !row.rolls.length) return null;
    const rolls = row.rolls.map(readRoll);
    if (rolls.some(roll => !roll)) return null;
    const activation=row.activation!==undefined&&readActivation(row);
    if(row.activation!==undefined&&!activation||row.activation===undefined&&row.activationRequest!==undefined)return null;
    ids.add(row.id);
    rows.push({id:row.id,at:row.at,visibility:row.visibility,
      ...(row.author && {author:row.author}), ...(row.verifiedAuthor && {verifiedAuthor:row.verifiedAuthor}),
      ...(row.context && {context:readHistoryContext(row.context)}),...(activation&&{activation,activationRequest:row.activationRequest}),rolls});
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
    const ownRoll = row.verifiedAuthor
      ? row.verifiedAuthor === audience?.verifiedAuthor
      : audience?.author && row.author === audience.author;
    if (!master && row.visibility !== 'public' && !ownRoll) continue;
    if (!pastCursor) {
      pastCursor = row.id === before;
      continue;
    }
    if (rows.length === limit) return {rows,before:rows.at(-1).id};
    rows.push({id:row.id,at:row.at,rolls:row.rolls,visibility:row.visibility,...(row.activation&&{activation:row.activation}),...(withContext && row.context && {context:row.context})});
  }
  return {rows,before:null};
}
