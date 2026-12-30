import {hasMiasma} from './crowsMiasma.ts';
import {hirelingProfile,hirelingGuardSpec} from '../scripts/vtt-preview/crow-hirelings.mjs';
import {readCrowTraitPurchases} from '../scripts/vtt-preview/crow-traits.mjs';
import {crowPT3BackgroundForDice} from '../scripts/vtt-preview/crow-reference-catalog.mjs';
import {crowNpcBenefits} from './crowsPT3.ts';
import {crowFeatures,crowRelationships,generatedProfileMask,crowStarterRuleId,readCrowRuleIds} from './crowsProfileLocale.ts';

type WornItems = Record<string, number>;
export type CrowRules = Record<string,string[]>;
export type Crow = {version:1; edition:'PT3'; rolls?:number[]; generatedText?:number; rules?:CrowRules; wornItems?:WornItems; armorEntry?:string; armorAutoDecided?:1; villageId?:string; spentXP?:number; purchasedTraits?:string[]; hirelingProfile?:string;
  [key:string]:string | number | number[] | string[] | WornItems | CrowRules | undefined};
const stats = ['mind','strength','agility'];
// temporaryEffects is an old v52 free-text field; it remains readable solely
// for backwards-compatible JSON and retires into ordinary notes on edit.
// A complete valid v52 record may combine 4,000 description characters,
// 10,000 notes, 500 legacy effect characters, and two paragraph separators.
// Only the ordinary unified note gets this compatibility capacity.
export const crowNotesLength = 4000 + 10000 + 500 + 4;
const textKeys = ['background','feature','trait','skills','village','npc','relationship','benefit','notes','temporaryEffects'];
export const crowProgressionFields = ['level','restedXP','spentXP','purchasedTraits'];
const fields = ['cruelty','stamina','maxStamina','effort','maxEffort','speed','xp','wearables','ad','maxAd'];
const conditions = ['Blessed','Grabbed','Prone','Vulnerable','Unconscious','Weakened'];
export const crowSlotEntry = /^slotEntry(10|[1-9])$/;
const stockId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function readCrow(value:unknown): Crow | null {
  const x = value as Record<string, unknown>;
  if (x?.version !== 1 || x.edition !== 'PT3') return null;
  const out:Crow = {version:1, edition:'PT3'};
  if (x.rolls !== undefined) {
    if (!Array.isArray(x.rolls) || x.rolls.length !== 5 ||
        !x.rolls.every(d => Number.isInteger(d) && d >= 1 && d <= 6)) return null;
    out.rolls = [...x.rolls];
  }
  if (x.generatedText !== undefined) {
    if (!out.rolls || typeof x.generatedText !== 'number' || !Number.isInteger(x.generatedText) ||
        x.generatedText < 1 || x.generatedText > generatedProfileMask) return null;
    out.generatedText = x.generatedText;
  }
  for (const [k,v] of Object.entries(x)) {
    if (['edition','version','rolls','generatedText','rules'].includes(k)) continue;
    if(k==='hirelingProfile'){if(typeof v!=='string'||!hirelingProfile(v))return null;out.hirelingProfile=v;continue;}
    if (k === 'wornItems') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      const entries = Object.entries(v);
      if (entries.some(([id,count]) => !stockId.test(id) || !Number.isSafeInteger(count) || count < 1)) return null;
      if (entries.length) out.wornItems = Object.fromEntries(entries);
      continue;
    }
    if (k === 'armorAutoDecided') {
      if(v!==1)return null;
      out.armorAutoDecided=1;
      continue;
    }
    if (k === 'armorEntry' || crowSlotEntry.test(k) || /^(beltEntry[1-4]|handEntry[1-2])$/.test(k)) {
      if (typeof v !== 'string' || !stockId.test(v)) return null;
      out[k] = v;
      continue;
    }
    if (k === 'miasmaJealousOf') {
      if(typeof v!=='string'||!stockId.test(v))return null;out[k]=v;continue;
    }
    if (k === 'villageId') {
      if (typeof v !== 'string' || !(stockId.test(v) || /^legacy:poi:[\w.,:-]{1,180}$/.test(v))) return null;
      out.villageId = v;
      continue;
    }
    if (textKeys.includes(k)) {
      if (typeof v !== 'string' || v.length > (k==='notes'?crowNotesLength:500)) return null;
      out[k] = v;
      continue;
    }
    if(k==='purchasedTraits'){
      if(!Array.isArray(v)||v.length>276||!v.every(id=>typeof id==='string'))return null;
      out.purchasedTraits=[...v];continue;
    }
    if(k==='xp'||crowProgressionFields.includes(k)){
      if(typeof v!=='number'||!Number.isSafeInteger(v)||v<(k==='level'?1:0))return null;
      out[k]=v;continue;
    }
    const max = conditions.includes(k) || /^item(10|[1-9])$/.test(k) ? 1 :
      /^wound(10|[1-9])$/.test(k) ? 3 : k==='cruelty'?20:k==='miasmaMask'?63:k==='miasmaEdges'?3:k==='miasmaPermanent'||k==='restEffort'?1: fields.includes(k) || stats.includes(k) ? 9999 : -1;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < (stats.includes(k) ? -1 : 0) || v > max) return null;
    out[k] = v;
  }
  if(x.rules!==undefined){
    if(!x.rules||typeof x.rules!=='object'||Array.isArray(x.rules))return null;
    const rules:CrowRules={};
    for(const [field,ids] of Object.entries(x.rules)){
      const valid=readCrowRuleIds(field,ids,out[field]);
      if(!valid)return null;
      rules[field]=valid;
    }
    if(Object.keys(rules).length)out.rules=rules;
  }
  for (const [current,limit] of [['stamina','maxStamina'],['effort','maxEffort'],['ad','maxAd']]) {
    if (Number(out[current]) > Number(out[limit])) return null;
  }
  if(out.hirelingProfile){const guard=hirelingGuardSpec(out.hirelingProfile);
    if(guard?(out.maxAd!==guard.max||typeof out.ad!=='number'||out.ad>guard.max):(out.maxAd!==undefined||out.ad!==undefined))return null;}
  if(out.hirelingProfile&&['rolls','generatedText','xp','level','restedXP','spentXP','purchasedTraits','npc','relationship','benefit','background','trait','feature'].some(k=>out[k]!==undefined))return null;
  if(out.miasmaPermanent===1&&(Number(out.cruelty??0)!==0||Number(out.miasmaMask??0)!==0||Number(out.miasmaEdges??0)!==0||out.miasmaJealousOf!==undefined))return null;
  if(out.miasmaJealousOf!==undefined&&!hasMiasma(out,4)||hasMiasma(out,4)&&out.miasmaJealousOf===undefined)return null;
  if((Number(out.miasmaEdges??0)&1)&&!hasMiasma(out,3)||(Number(out.miasmaEdges??0)&2)&&!hasMiasma(out,4))return null;
  if(!readCrowTraitPurchases(out))return null;
  return out;
}

export function rollCrow(ru:boolean, random = Math.random, usedNames:ReadonlySet<string>=new Set()) {
  const pick = <T,>(values:readonly T[]) => values[Math.floor(random()*values.length)];
  const rolls = Array.from({length:5}, () => 1+Math.floor(random()*6));
  const [a,b,x,y,z] = rolls;
  const {id:backgroundId,definition:row}=crowPT3BackgroundForDice(a,b)!;
  const high = pick(row.boost);
  const [left,right] = stats.filter(key => key !== high);
  const [l,r] = pick([[1,0],[0,1],[-1,2],[2,-1]]);
  const names=ru?['Ива','Рен','Мира','Эль','Тисс','Гарт','Лис','Рой','Сив','Ада','Кира','Вир','Тала','Нор',
    'Лин','Оса','Бран','Вольт','Дара','Руна','Лив','Стэн','Орин','Мора','Тева','Род']:
    ['Iva','Ren','Mira','El','Tiss','Gart','Lis','Roy','Siv','Ada','Kira','Vir','Tala','Nor',
     'Lin','Osa','Bran','Volt','Dara','Runa','Liv','Sten','Orin','Mora','Teva','Rod'];
  const available=names.filter(name=>!usedNames.has(name));
  const name=pick(available.length?available:names);
  const crow:Crow = {version:1, edition:'PT3', rolls, generatedText:generatedProfileMask, background:row.name, trait:row.trait, skills:row.canonicalSkills,
    [high]:2,[left]:l,[right]:r, stamina:row.stamina,maxStamina:row.stamina,speed:5,effort:2,maxEffort:2,xp:0,level:1,restedXP:0,
    feature:pick(crowFeatures)[ru?1:0],
    npc:pick(names.filter(n => n !== name)), relationship:pick(crowRelationships)[ru?1:0]};
  const benefit=pick(crowNpcBenefits);
  crow.benefit=benefit.label.en;
  crow.rules={background:[backgroundId],trait:[crowStarterRuleId('starter-trait',a,b)],skills:[...row.expertiseIds],benefit:[benefit.id]};
  return {card:{name,description:'',crow},kit:crowStarterKit(rolls,ru)};
}

export function crowStarterKit(rolls:number[],ru:boolean) {
  const [a,b,x,y,z]=rolls;
  const row=crowPT3BackgroundForDice(a,b)?.definition;
  if (!row) return [];
  const items = new Map<string,number>([[ru?'Кошель':'Coin purse',1],['Knife',1],[ru?'Верёвка':'Rope',1],[ru?'Рацион':'Ration',6],['gc',x+y+z]]);
  for (const [key,count] of row.kit) items.set(key,(items.get(key) ?? 0)+count);
  return [...items].map(([key,quantity]) => ({name:ru && key==='Knife'?'Нож':key,quantity}));
}
