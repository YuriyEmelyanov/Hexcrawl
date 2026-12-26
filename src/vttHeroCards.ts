import {miasmaFields} from './crowsMiasma.ts';
import {getClassicCreature} from '../scripts/vtt-preview/creature-catalog.mjs';
import {getHeroAvatarId,isHeroAvatarId} from '../scripts/vtt-preview/hero-identity.mjs';
import {keepCrowProfileSource,readCrowRuleIds,crowRuleFields} from './crowsProfileLocale.ts';
import {crowProgressionFields,readCrow, type Crow} from './crowsHero.ts';
export type ClassicField = {id:string; name:string} & (
  {kind:'text'; value:string} | {kind:'number'; value:number} | {kind:'maximum'; current:number; maximum:number}
);
export type HeroCardFields = {name: string; description: string; avatarId?:string; classicFields?:ClassicField[]};
export const classicFieldLimit = 32;
export type ClassicCompanion = {role:'hireling'|'mount'|'pet';templateId:string;seats:number};
export function readClassicCompanion(value:unknown):ClassicCompanion|null {
  const x=asRecord(value);
  if(!x||typeof x.templateId!=='string'||(x.role!=='hireling'&&x.role!=='mount'&&x.role!=='pet')||
    typeof x.seats!=='number'||!Number.isInteger(x.seats)||x.seats<0||x.seats>16)return null;
  const p=getClassicCreature(x.templateId);
  if(!p||p.category!==(x.role==='hireling'?'human':'animal')||
    (x.role==='mount'?p.size<2||x.seats<1:x.seats!==0))return null;
  return {role:x.role,templateId:x.templateId,seats:x.seats};
}
export type HeroCard = HeroCardFields & {id: string; revision: number; crow?:Crow; classicCompanion?:ClassicCompanion; archived?:true; crowEdit?:CrowEditLedger};
export type CrowSheetChange = {values:Record<string,unknown>; positions:Record<string,string | null>;rules?:Record<string,string[]>};
type CrowEditLedger = {floor:number; accepted:{id:string; actor:string; revision:number}[]};
export type HeroCardAction = {kind: 'create-hero' | 'edit-hero' | 'import-heroes';
  id: string; card?: HeroCardFields & {crow?:Crow}; generateCrow?:boolean; ru?:boolean; hirelingProfile?:string; hirelingPlayerId?:string; hirelingFamily?:string; hirelingName?:string; hirelingMaxPower?:number; classicCompanion?:ClassicCompanion; companionName?:string; companionSpecialty?:string; companionPlayerId?:string; cardRevision?: number; bundle?: HeroCardBundle;
  requestId?:string; crowChange?:CrowSheetChange};
type HeroCardBundle = {schema: 'hexcrawl-hero-cards'; version: 1; cards: HeroCardFields[]};

export const heroCardNameLength = 80;
export const heroCardDescriptionLength = 4000;
// Leave room for the action envelope under the shared 64 KiB VTT request limit.
export const heroCardFileBytes = 48 * 1024;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const heroId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?::\d+)?$/i;
const own = (value:object,key:string) => Object.prototype.hasOwnProperty.call(value,key);
const asRecord = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : null;
const withinBudget = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength <= heroCardFileBytes;

export function readHeroCardFields(value: unknown): HeroCardFields | null {
  const fields = asRecord(value);
  if (!fields || typeof fields.name !== 'string' || typeof fields.description !== 'string') return null;
  const name = fields.name.trim();
  if (!name || name.length > heroCardNameLength || fields.description.length > heroCardDescriptionLength) return null;
  const classicFields = fields.classicFields === undefined ? undefined : readClassicFields(fields.classicFields);
  if (classicFields === null || (fields.avatarId !== undefined && !isHeroAvatarId(fields.avatarId))) return null;
  return {name, description:fields.description, ...(fields.avatarId && {avatarId:fields.avatarId}), ...(classicFields && {classicFields})};
}

export function readClassicFields(value:unknown): ClassicField[] | null {
  if (!Array.isArray(value) || value.length > classicFieldLimit) return null;
  const ids = new Set<string>();
  const result:ClassicField[] = [];
  for (const raw of value) {
    const field = asRecord(raw);
    if (!field || typeof field.id !== 'string' || !uuid.test(field.id) || ids.has(field.id) ||
        typeof field.name !== 'string' || !field.name.trim() || field.name.trim().length > 80) return null;
    const base = {id:field.id, name:field.name.trim()};
    if (field.kind === 'text' && typeof field.value === 'string' && field.value.length <= 400) {
      result.push({...base, kind:field.kind, value:field.value});
    } else if (field.kind === 'number' && typeof field.value === 'number' && Number.isFinite(field.value)) {
      result.push({...base, kind:field.kind, value:field.value});
    } else if (field.kind === 'maximum' && typeof field.current === 'number' && Number.isFinite(field.current) &&
        typeof field.maximum === 'number' && Number.isFinite(field.maximum)) {
      result.push({...base, kind:field.kind, current:field.current, maximum:field.maximum});
    } else return null;
    ids.add(field.id);
  }
  return result;
}

export function heroCardBundle(cards: (HeroCardFields & {id?:string})[]): HeroCardBundle {
  return {schema: 'hexcrawl-hero-cards', version: 1, cards: cards.map(({name, description, classicFields, avatarId, id}) => ({name, description, ...((id || avatarId) && {avatarId:getHeroAvatarId({id,avatarId})}), ...(classicFields?.length && {classicFields})}))};
}

export function readHeroCardBundle(value: unknown): HeroCardBundle | null {
  const bundle = asRecord(value);
  if (!bundle || bundle.schema !== 'hexcrawl-hero-cards' || bundle.version !== 1 ||
      !Array.isArray(bundle.cards) || !bundle.cards.length || !withinBudget(bundle)) return null;
  const cards = bundle.cards.map(readHeroCardFields);
  if (!cards.every(card => card !== null)) return null;
  return heroCardBundle(cards);
}

export function readStoredHeroCards(value: unknown): HeroCard[] | null {
  if (!Array.isArray(value) || !withinBudget(value)) return null;
  const cards: HeroCard[] = [];
  const ids = new Set<string>();
  for (const item of value) {
    const fields = readHeroCardFields(item);
    if (!fields || typeof item.id !== 'string' || !heroId.test(item.id) || ids.has(item.id) ||
        !Number.isSafeInteger(item.revision) || item.revision < 0) return null;
    ids.add(item.id);
    const crow = item.crow === undefined ? undefined : readCrow(item.crow);
    if (crow === null || (item.archived !== undefined && item.archived !== true)) return null;
    const companion=item.classicCompanion===undefined?undefined:readClassicCompanion(item.classicCompanion);
    if(companion===null||companion&&crow)return null;
    const crowEdit = readCrowEdit(item.crowEdit,item.revision);
    if (crowEdit === null) return null;
    cards.push({...fields, ...(companion&&{classicCompanion:companion}), ...(crow && {crow}), ...(item.archived === true && {archived:true as const}), ...(crowEdit && {crowEdit}), id:item.id, revision:item.revision});
  }
  return cards;
}

// Keep accepted operations in the campaign snapshot, not an expiring UI timer.
// If an old command is outside the retained window, reject it rather than
// chance replaying a write that has already been accepted and superseded.
const editWindow = 24;
const slotKey = /^(?:slotEntry(?:10|[1-9])|beltEntry[1-4]|handEntry[1-2])$/;
const crowKey = /^crow\.([A-Za-z][A-Za-z0-9]*)$/;
function readCrowEdit(value:unknown, revision:number):CrowEditLedger | null | undefined {
  if (value === undefined) return;
  const x = asRecord(value);
  if (!x || typeof x.floor !== 'number' || !Number.isSafeInteger(x.floor) || x.floor < 0 ||
      x.floor > revision || !Array.isArray(x.accepted) || x.accepted.length > editWindow) return null;
  const accepted:CrowEditLedger['accepted'] = [];
  let last = x.floor;
  for (const entry of x.accepted) {
    if (!entry || typeof entry.id !== 'string' || !uuid.test(entry.id) ||
        typeof entry.actor !== 'string' || (entry.actor !== 'master' && !uuid.test(entry.actor)) ||
        !Number.isSafeInteger(entry.revision) || entry.revision <= last || entry.revision > revision ||
        accepted.some(r => r.id === entry.id)) return null;
    accepted.push({id:entry.id,actor:entry.actor,revision:entry.revision});
    last = entry.revision;
  }
  return {floor:x.floor,accepted};
}

export function changeCrowSheet(cards:HeroCard[], action:HeroCardAction, actor:string,
  valid:(next:Crow,previous:Crow | undefined,changed:Record<string,unknown>)=>boolean,authorizedProgression=false): HeroCard[] | null {
  const previous = cards.find(card => card.id === action.id);
  const {requestId,cardRevision} = action;
  if (!previous || previous.archived || !requestId || !uuid.test(requestId) || typeof cardRevision !== 'number' ||
      !Number.isSafeInteger(cardRevision) || cardRevision < 0 || cardRevision > previous.revision ||
      previous.revision >= Number.MAX_SAFE_INTEGER) return null;
  const current = previous.crowEdit ?? {floor:0,accepted:[]};
  const known = current.accepted.find(r => r.id === requestId);
  if (known) return known.actor === actor ? cards : null;
  if (cardRevision < current.floor) return null;
  const values = asRecord(action.crowChange?.values), positions = asRecord(action.crowChange?.positions);
  if (!values || !positions || Array.isArray(values) || Array.isArray(positions) ||
      Object.keys(positions).some(k => !slotKey.test(k) || !own(values,'crow.'+k))) return null;
  let fields:HeroCardFields = {name:previous.name,description:previous.description};
  const next = {...(previous.crow ?? {version:1,edition:'PT3'})} as Record<string,unknown>;
  for (const [field,value] of Object.entries(values)) {
    if (field === 'name' || field === 'description' || field === 'avatarId') {
      if (typeof value !== 'string') return null;
      fields = {...fields,[field]:value};
      continue;
    }
    if (field.startsWith('crow.wornItems.')) {
      const item = field.slice('crow.wornItems.'.length);
      if (!uuid.test(item) || (value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1))) return null;
      const worn = {...next.wornItems as Crow['wornItems']};
      if (value === null) delete worn[item];
      else worn[item] = value;
      if (Object.keys(worn).length) next.wornItems = worn;
      else delete next.wornItems;
      continue;
    }
    const key = crowKey.exec(field)?.[1];
    if (!key || (previous.crow?.hirelingProfile&&key==='maxAd') || ['hirelingProfile','version','edition','rolls','generatedText','rules','wornItems','armorAutoDecided','constructor','prototype'].includes(key)) return null;
    if(!authorizedProgression&&crowProgressionFields.includes(key))return null;
    // Temporary Effort can only be spent from this exact confirmed card.
    if(key==='restEffort'&&(previous.crow?.restEffort!==1||value!==0||cardRevision!==previous.revision))return null;
    if((miasmaFields as readonly string[]).includes(key))return null;
    if (slotKey.test(key) && (!own(positions,key) || positions[key] !== (next[key] ?? null))) return null;
    // Clearing an ordinary optional field is explicit; validate its type/name too.
    if (value === null) {
      if (!own(next,key)) {
        const sample = key === 'villageId' || key === 'armorEntry' || slotKey.test(key) ? action.id : 0;
        if (!readCrow({version:1,edition:'PT3',[key]:sample}) &&
            !readCrow({version:1,edition:'PT3',[key]:''})) return null;
      }
      delete next[key];
    } else next[key] = value;
  }
  if(own(values,'crow.armorEntry'))next.armorAutoDecided=1;
  const normalized = readHeroCardFields(fields);
  const rulePatch=action.crowChange?.rules;
  if(rulePatch!==undefined&&(!rulePatch||typeof rulePatch!=='object'||Array.isArray(rulePatch)))return null;
  const rules={...previous.crow?.rules};
  for(const field of crowRuleFields)if(own(values,'crow.'+field))delete rules[field];
  for(const [field,ids] of Object.entries(rulePatch??{})){
    if(!own(values,'crow.'+field))return null;
    const valid=readCrowRuleIds(field,ids,next[field]);
    if(!valid)return null;
    rules[field]=valid;
  }
  if(Object.keys(rules).length)next.rules=rules;
  else delete next.rules;
  if(own(values,'crow.xp')&&typeof next.restedXP==='number')next.restedXP=Math.min(next.restedXP,Number(next.xp??0));
  keepCrowProfileSource(previous.crow,next as Crow,Object.keys(values).map(field=>field.slice(5)));
  const crow = readCrow(next);
  if (!normalized || !crow || !valid(crow,previous.crow,values)) return null;
  if (!Object.keys(values).length) return cards;
  const revision = previous.revision+1;
  const accepted = [...current.accepted,{id:requestId,actor,revision}];
  // The committed command necessarily started before this accepted revision.
  const floor = accepted.length > editWindow ? accepted.shift()!.revision : current.floor;
  const updated = cards.map(card => card !== previous ? card :
    {...card,...normalized,crow,revision,crowEdit:{floor,accepted}});
  return withinBudget(updated) ? updated : null;
}

export function applyHeroCardAction(cards: HeroCard[], action: HeroCardAction): HeroCard[] | null {
  if (typeof action.id !== 'string') return null;
  const exactFields = (a: HeroCard, b: HeroCardFields & {id?:string}) => a.name === b.name && a.description === b.description &&
    getHeroAvatarId(a) === getHeroAvatarId({...b,id:b.id??a.id}) &&
    JSON.stringify(a.classicFields ?? []) === JSON.stringify(b.classicFields ?? []);
  if (action.kind === 'edit-hero') {
    const fields = readHeroCardFields(action.card);
    const previous = cards.find(card => card.id === action.id);
    if (!fields || !previous || previous.archived || !Number.isSafeInteger(action.cardRevision) ||
        previous.revision >= Number.MAX_SAFE_INTEGER) return null;
    const classicFields = fields.classicFields ?? previous.classicFields;
    if (fields.classicFields?.some(field =>
        previous.classicFields?.some(prior => prior.id === field.id && prior.kind !== field.kind))) return null;
    const avatarId = fields.avatarId ?? previous.avatarId;
    const nextFields = {...fields, ...(avatarId && {avatarId}), ...(classicFields && {classicFields})};
    const crow = action.card?.crow === undefined ? previous.crow : readCrow(action.card.crow);
    if (crow === null || crow?.restEffort!==previous.crow?.restEffort || miasmaFields.some(key=>JSON.stringify(crow?.[key])!==JSON.stringify(previous.crow?.[key])) || crow?.hirelingProfile!==previous.crow?.hirelingProfile || JSON.stringify(crow?.rolls) !== JSON.stringify(previous.crow?.rolls)) return null;
    if(crow && crow!==previous.crow && previous.crow?.armorAutoDecided===1)crow.armorAutoDecided=1;
    if(crow && crow.armorEntry!==previous.crow?.armorEntry)crow.armorAutoDecided=1;
    if(crow && crow !== previous.crow && previous.crow)
      keepCrowProfileSource(previous.crow,crow,Object.keys(crow).concat(Object.keys(previous.crow)).filter(key=>crow[key]!==previous.crow?.[key]));
    if (action.cardRevision === previous.revision - 1 && exactFields(previous, nextFields) && JSON.stringify(crow) === JSON.stringify(previous.crow)) return cards;
    if (action.cardRevision !== previous.revision) return null;
    const updated = cards.map(card => card === previous ? {...card, ...nextFields, ...(crow && {crow}), revision:card.revision + 1} : card);
    return withinBudget(updated) ? updated : null;
  }

  if (!uuid.test(action.id)) return null;
  let next: HeroCard[];
  if (action.kind === 'create-hero') {
    const fields = readHeroCardFields(action.card);
    const crow = action.card?.crow === undefined ? undefined : readCrow(action.card.crow);
    if (!fields || crow === null) return null;
    next = [{...fields, ...(crow && {crow}), id:action.id, revision:0}];
  } else {
    const bundle = readHeroCardBundle(action.bundle);
    if (!bundle) return null;
    next = bundle.cards.map((fields, index) => ({...fields, id:action.id + ':' + index, revision:0}));
  }

  next = next.map(card=>({...card,avatarId:getHeroAvatarId(card)}));
  const known = cards.filter(card => card.id === action.id || card.id.startsWith(action.id + ':'));
  if (known.length) return known.length === next.length && next.every((card, index) =>
    known[index].id === card.id && exactFields(known[index], card) &&
    JSON.stringify(known[index].crow) === JSON.stringify(card.crow)) ? cards : null;
  const combined = [...cards, ...next];
  return withinBudget(combined) ? combined : null;
}
