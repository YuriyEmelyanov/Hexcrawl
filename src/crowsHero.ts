import {backgrounds,crowNpcBenefits} from './crowsPT3.ts';
import {crowFeatures,crowRelationships,generatedProfileMask} from './crowsProfileLocale.ts';

type WornItems = Record<string, number>;
export type Crow = {version:1; edition:'PT3'; rolls?:number[]; generatedText?:number; wornItems?:WornItems; armorEntry?:string; villageId?:string;
  [key:string]:string | number | number[] | WornItems | undefined};
const stats = ['mind','strength','agility'];
const textKeys = ['background','feature','trait','skills','village','npc','relationship','benefit','notes'];
const fields = ['stamina','maxStamina','effort','maxEffort','speed','xp','wearables','ad','maxAd'];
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
    if (['edition','version','rolls','generatedText'].includes(k)) continue;
    if (k === 'wornItems') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      const entries = Object.entries(v);
      if (entries.some(([id,count]) => !stockId.test(id) || !Number.isSafeInteger(count) || count < 1)) return null;
      if (entries.length) out.wornItems = Object.fromEntries(entries);
      continue;
    }
    if (k === 'armorEntry' || crowSlotEntry.test(k) || /^(beltEntry[1-4]|handEntry[1-2])$/.test(k)) {
      if (typeof v !== 'string' || !stockId.test(v)) return null;
      out[k] = v;
      continue;
    }
    if (k === 'villageId') {
      if (typeof v !== 'string' || !(stockId.test(v) || /^legacy:poi:[\w.,:-]{1,180}$/.test(v))) return null;
      out.villageId = v;
      continue;
    }
    if (textKeys.includes(k)) {
      if (typeof v !== 'string' || v.length > 500) return null;
      out[k] = v;
      continue;
    }
    const max = conditions.includes(k) || /^item(10|[1-9])$/.test(k) ? 1 :
      /^wound(10|[1-9])$/.test(k) ? 3 : fields.includes(k) || stats.includes(k) ? 9999 : -1;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < (stats.includes(k) ? -1 : 0) || v > max) return null;
    out[k] = v;
  }
  for (const [current,limit] of [['stamina','maxStamina'],['effort','maxEffort'],['ad','maxAd']]) {
    if (Number(out[current]) > Number(out[limit])) return null;
  }
  return out;
}

export function rollCrow(ru:boolean, random = Math.random) {
  const pick = <T,>(values:readonly T[]) => values[Math.floor(random()*values.length)];
  const rolls = Array.from({length:5}, () => 1+Math.floor(random()*6));
  const [a,b,x,y,z] = rolls;
  const row = backgrounds[6*(a-1)+b-1];
  const high = pick(row.boost);
  const [left,right] = stats.filter(key => key !== high);
  const [l,r] = pick([[1,0],[0,1],[-1,2],[2,-1]]);
  const names = ru ? ['Ива','Рен','Мира','Эль','Тисс','Гарт','Лис','Рой'] : ['Iva','Ren','Mira','El','Tiss','Gart','Lis','Roy'];
  const name = pick(names);
  const crow:Crow = {version:1, edition:'PT3', rolls, generatedText:generatedProfileMask, background:row.name, trait:row.trait, skills:row.canonicalSkills,
    [high]:2,[left]:l,[right]:r, stamina:row.stamina,maxStamina:row.stamina,speed:5,effort:2,maxEffort:2,
    feature:pick(crowFeatures)[ru?1:0],
    npc:pick(names.filter(n => n !== name)), relationship:pick(crowRelationships)[ru?1:0],
    benefit:pick(crowNpcBenefits).label.en};
  return {card:{name,description:'',crow},kit:crowStarterKit(rolls,ru)};
}

export function crowStarterKit(rolls:number[],ru:boolean) {
  const [a,b,x,y,z]=rolls;
  const row=backgrounds[6*(a-1)+b-1];
  if (!row) return [];
  const items = new Map<string,number>([[ru?'Кошель':'Coin purse',1],['Knife',1],[ru?'Верёвка':'Rope',1],[ru?'Рацион':'Ration',6],['gc',x+y+z]]);
  for (const [key,count] of row.kit) items.set(key,(items.get(key) ?? 0)+count);
  return [...items].map(([key,quantity]) => ({name:ru && key==='Knife'?'Нож':key,quantity}));
}
