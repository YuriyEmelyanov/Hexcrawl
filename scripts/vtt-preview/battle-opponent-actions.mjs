import {getClassicBasicAction} from './classic-basic-actions.mjs';
import {battleOwnedPet,battleClassicPet} from './battle-scene.mjs';
import {controlsHero,findHeroPlayer} from './hero-access.mjs';
import {crowConditionRoll,crowAdjustedTier} from './crow-test-modifiers.mjs';
import {crowOpponentRange} from './battle-opponent-action-text.mjs';
import {getCrowOpponent} from './crow-opponents-catalog.mjs';
import {crowPT3ItemNotes} from './crow-pt3-item-notes.mjs';
import {readRollHistory} from './roll-history.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {parseChatDice,rollChatDice} from '../../src/vttDice.ts';

const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const actionIdPattern=/^[a-zA-Z0-9._:-]{1,120}$/;
const keys=new Set(['kind','sceneId','revision','participantId','actionId','requestId']);
const pair=(ru,en)=>({ru,en});
const parts=(...texts)=>Object.fromEntries(['ru','en'].map(lang=>[lang,texts.map(t=>t?.[lang]).filter(Boolean).join(' · ')]));
const formula=(base,n)=>base+(n>0?'+'+n:n<0?String(n):'');
const claim=(rolls,roll,expression)=> {
  const result=roll(expression);
  if(!result)return null;
  rolls.push(result);
  return result;
};

export function resolveBattleOpponentAction(action,stats,roll,conditions=[]) {
  const rolls=[];
  const read=(expression)=>claim(rolls,roll,expression);
  if (action.kind==='resist'||action.kind==='fixed') {
    // A target's Resistance Roll is not the attacker's roll.
    return {rolls,effect:action.effect??pair('Разрешает ведущий','GM resolves the effect')};
  }
  if (!['attack','spell'].includes(action.kind)||!Number.isSafeInteger(action.modifier)) return null;
  const flags=Object.fromEntries(conditions.map(id=>[id,1]));
  const modifiers=crowConditionRoll(flags,{modifier:action.modifier,melee:/\bMelee\b/i.test(action.range??'')&&!/\bRanged\b/i.test(action.range??'')});
  const rolled=read(formula('2d10',modifiers.rollModifier));
  const faces=rolled?.groups?.[0]?.faces;
  if(faces?.length!==2)return null;
  const {doom,critical,tier}=crowAdjustedTier(rolled,modifiers.tierShift,action.crit?.minimumRaw??19);
  let usageEffect;
  if(action.kind==='spell'||action.spellId){
    const rank=action.rank;
    if(!Number.isSafeInteger(rank)||rank<0||rank>5)return null;
    const chaos=tier===1&&!doom?read(formula('1d10',rank)):undefined;
    if(tier===1&&!doom&&!chaos)return null;
    const backlash=doom||chaos?.total>=8;
    if(backlash&&!read(formula('1d100',rank)))return null;
    const usage=critical?null:read('1d6');
    if(!critical&&!usage)return null;
    usageEffect=usage?.total<=2?pair('Книга исчерпана: отметь вручную','Book depleted: mark manually'):undefined;
    if(backlash)return {rolls,tier,doom,critical,effect:parts(
      pair('Магическая отдача: сверь результат с таблицей','Magical backlash: consult the table'),usageEffect)};
    if(action.kind==='spell') {
      if(tier===1&&action.actionTiming==='Attk')return {rolls,tier,doom,critical,
        effect:parts(pair('Промах заклинания','Spell attack misses'),usageEffect)};
      const note=crowPT3ItemNotes[action.spellId];
      const described=note&&pair(note.ru?.effect,note.en?.effect);
      const effect=parts(action.effect,described);
      return {rolls,tier,doom,critical,
        ...(critical&&action.actionTiming!=='Attk'&&{extraAction:false}),
        effect:parts(effect.ru&&effect.en?effect:pair('Эффект заклинания разрешает ведущий','GM resolves the spell'),usageEffect)};
    }
  }
  const range=typeof action.range==='string'?action.range:'';
  const melee=/\bMelee\b/i.test(range), ranged=/\bRanged\b/i.test(range);
  const detail=tier===2?action.tier2:tier===3?action.tier3:undefined;
  const override=critical?action.crit:undefined;
  let amount=override?.amount??detail?.amount;
  const conditional=action.conditionalDamage;
  if(amount!==undefined&&conditional&&Number.isFinite(stats?.stamina)&&stats.stamina<=conditional.staminaAtMost)
    amount+=conditional.bonus;
  const damage=amount!==undefined?pair(`Урон: ${amount}`,`Damage: ${amount}`):undefined;
  const piercing=detail?.piercing?pair('Пробивает броню','Ignores armor defense'):undefined;
  const onMiss=tier===1?(melee&&ranged?pair(
    'Промах. Вблизи возможна контратака; издали проверь случайное попадание, если рядом с целью союзники',
    'Miss. In melee a counter is possible; at range check for friendly fire if allies are next to the target'):
    melee?pair('Промах. Возможна контратака','Miss. A counter is possible'):
    ranged?pair('Промах. Если рядом с целью союзники, проверь случайное попадание','Miss. Check for friendly fire if allies are next to the target'):
    pair('Промах','Miss')):undefined;
  // A secondary die applies separately to potentially several targets. The
  // action identifies none; the exact per-target formula remains in the text.
  const secondary=detail?.secondaryFormula&&!detail.text?pair(
    'Доп. эффект: '+detail.secondaryFormula,'Secondary effect: '+detail.secondaryFormula):undefined;
  const effect=parts(onMiss,damage,piercing,detail?.text,override?.text,secondary,tier>1?action.effect:undefined,usageEffect);
  return {rolls,tier,doom,critical,effect:effect.ru&&effect.en?effect:pair('Эффект разрешает ведущий','GM resolves the effect')};
}

export async function activateBattleOpponentAction(room,action,master,{digestMap,heroAccessToken,now=Date.now,rejected,roll=(expr)=>rollChatDice(parseChatDice(expr))}) {
  if(action.kind!=='battle-opponent-action'||Object.keys(action).some(k=>!keys.has(k))||
    ![action.sceneId,action.participantId,action.requestId].every(v=>typeof v==='string'&&idPattern.test(v))||
    typeof action.actionId!=='string'||!actionIdPattern.test(action.actionId)||
    !Number.isSafeInteger(action.revision)||action.revision<0)return null;
  const eventId=await digestMap(['battle-opponent-action',action.requestId]);
  const change=await digestMap([action.sceneId,action.participantId,action.actionId]);
  const scene=room.battleScene;
  const actor=scene?.participants.find(p=>p.id===action.participantId&&p.kind==='opponent');
  const pet=battleOwnedPet(room,actor?.petId),animal=battleClassicPet(room,actor?.classicPetId);
  const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
  if(!master&&(!(pet||animal)||!player||scene?.status!=='active'||!controlsHero(room.heroAccess,pet?.heroId??animal?.holder,player.id)))return null;
  if(pet&&(pet.stamina===0||!master&&room.heroCards?.find(card=>card.id===pet.heroId)?.crow?.Unconscious===1))return null;
  const previous=room.rollHistory?.find(entry=>entry.id===eventId);
  if(previous)return previous.opponentRequest===change?room:null;
  if(scene?.id!==action.sceneId||scene.revision!==action.revision){
    rejected?.('battle-scene-changed');
    return null;
  }
  if(scene.status!=='active'&&scene.status!=='paused')return null;
  if(!actor?.position||(room.state.mapMode==='crows'&&actor.conditions?.includes('Unconscious')))return null;
  const profile=room.state.mapMode==='crows'&&getCrowOpponent(actor.profileId??actor.templateId);
  // A built-in always uses canonical data, including after a room backup import.
  const command=pet&&['pet-command','pet-command-test'].includes(action.actionId);
  const owner=pet&&room.heroCards?.find(c=>c.id===pet.heroId);
  if(command&&(!owner?.crow||owner.crow.Unconscious===1||pet.stamina===0))return null;
  const classicBasic=room.state.mapMode==='classic'&&action.actionId.startsWith('classic-basic:')&&getClassicBasicAction(action.actionId.slice(14));
  const source=classicBasic?{name:classicBasic.name}:command?{name:action.actionId==='pet-command-test'?pair('Команда (опасная)','Command (dangerous)'):pair('Команда','Command')}:
    (profile?.actions??(!actor.profileId&&!actor.templateId?actor.actions.filter(a=>a.kind==='fixed'):[])).find(a=>a.id===action.actionId);
  if(!source)return null;
  const name=typeof source.name==='string'?pair(source.name,source.name):source.name;
  let commandResult;
  if(command){
   if(action.actionId==='pet-command')commandResult={rolls:[],effect:pair('Манёвр владельца: питомец выполняет манёвр и действие или два манёвра.','Owner maneuver: pet performs one maneuver and one action, or two maneuvers.')};
   else{
    const flags=owner.crow,mod=crowConditionRoll(flags,{modifier:Number(flags.mind??0)}),rolled=roll(formula('2d10',mod.rollModifier));
    if(!rolled)return null;
    const {tier,doom,critical}=crowAdjustedTier(rolled,mod.tierShift,19);
    commandResult={rolls:[rolled],tier,doom,critical,...(critical&&{extraAction:false}),effect:tier===1?pair('Питомец отказывается.','Pet refuses.'):tier===2?pair('Выполняет команду, затем ослаблен.','Pet obeys, then becomes weakened.'):pair('Питомец выполняет команду.','Pet obeys.')};
   }
  }
  const outcome=command?commandResult:profile?resolveBattleOpponentAction(source,actor.stats,roll,actor.conditions??[]):
    {rolls:[],effect:typeof source.effect==='string'?pair(source.effect,source.effect):source.effect??pair('Действие выполняется без броска','Action resolved without a roll')};
  if(!outcome)return null;
  const {rolls,...result}=outcome;
  const range=profile&&crowOpponentRange(source.range);
  const row=readRollHistory([{id:eventId,at:now(),visibility:scene.status==='active'?'public':'gm',rolls,context:{actor:{role:master?'master':'player'},calendar:room.calendar},
    opponentAction:{role:master?'master':'player',actor:pet?.label?pair(pet.label,pet.label):actor.nameI18n??pair(actor.name,actor.name),action:name,...result,...(range&&{range})},opponentRequest:change}])?.[0];
  if(!row)return null;
  return {...room,state:nextPlaybackRevision(room.state),rollHistory:[...(room.rollHistory??[]),row]};
}
