import {crowNotesFit} from '../scripts/vtt-preview/crow-notes.mjs';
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
export type HeroCard = HeroCardFields & {id: string; revision: number; crow?:Crow; classicCompanion?:ClassicCompanion; archived?:true; crowEdit?:CrowEditLedger; manualUndo?:ManualHeroUndo; villageNpcPortrait?:string; villageNpcContact?:import('./VttVillageNpcs').VillageNpcContact};
export type CrowSheetChange = {values:Record<string,unknown>; positions:Record<string,string | null>;rules?:Record<string,string[]>};
type ManualHeroUndo = {actor:string; revision:number; before:Record<string,unknown>; after:Record<string,unknown>};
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
    if (crow === null || !crowNotesFit(fields.description,crow) || (item.archived !== undefined && item.archived !== true)) return null;
    const companion=item.classicCompanion===undefined?undefined:readClassicCompanion(item.classicCompanion);
    if(companion===null||companion&&crow)return null;
    const crowEdit = readCrowEdit(item.crowEdit,item.revision);
    if (crowEdit === null) return null;
    const card:HeroCard={...fields, ...(companion&&{classicCompanion:companion}), ...(crow && {crow}), ...(item.archived === true && {archived:true as const}), ...(crowEdit && {crowEdit}), id:item.id, revision:item.revision};
    const manualUndo=readManualHeroUndo(item.manualUndo,card);
    cards.push(manualUndo?{...card,manualUndo}:card);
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
    if(key==='blessedManual'&&(actor!=='master'||cardRevision!==previous.revision))return null;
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
  if(own(values,'crow.Blessed')&&next.Blessed!==1)delete next.blessedManual;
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
  if (!normalized || !crow || !crowNotesFit(normalized.description,crow) || !valid(crow,previous.crow,values)) return null;
  if (!Object.keys(values).length) return cards;
  const revision = previous.revision+1;
  const accepted = [...current.accepted,{id:requestId,actor,revision}];
  // The committed command necessarily started before this accepted revision.
  const floor = accepted.length > editWindow ? accepted.shift()!.revision : current.floor;
  const updated = cards.map(card => card !== previous ? card :
    {...withoutManualUndo(card),...normalized,crow,revision,crowEdit:{floor,accepted}});
  return withinBudget(updated) ? updated : null;
}


// A deliberately narrow one-step editor undo, not a game-state rollback.
// Vitals, equipment, XP, inventory and player actions never enter this record.
// The saved card revision is required even if an intervening operation happened
// to restore the value: another operation must not be overwritten.
const manualFields = new Set(['name','description','avatarId','classicFields',
  'crow.notes','crow.temporaryEffects','crow.background','crow.feature','crow.trait','crow.skills',
  'crow.npc','crow.relationship','crow.benefit','crow.rules','crow.generatedText']);
const ruleSourceFields=new Set(['crow.background','crow.feature','crow.trait','crow.skills','crow.relationship','crow.benefit']);
function sameValue(a:unknown,b:unknown):boolean {
  if(Object.is(a,b))return true;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((item,i)=>sameValue(item,b[i]));
  const x=asRecord(a),y=asRecord(b);
  return Boolean(x&&y&&Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(key=>own(y,key)&&sameValue(x[key],y[key])));
}
const nullable=(v:unknown)=>v===undefined?null:v;
function withoutManualUndo(card:HeroCard){const {manualUndo:_removed,...rest}=card;return rest;}
function undoValue(card:HeroCard,key:string){
  return nullable(key.startsWith('crow.') ? card.crow?.[key.slice(5)] : (card as unknown as Record<string,unknown>)[key]);
}
function manualDelta(before:HeroCard,after:HeroCard):Record<string,unknown>|null {
  const values:Record<string,unknown>={};
  const add=(key:string,a:unknown,b:unknown)=>{if(!sameValue(a,b))values[key]=nullable(a);};
  for(const field of ['name','description','avatarId','classicFields'] as const)add(field,before[field],after[field]);
  if(Boolean(before.crow)!==Boolean(after.crow))return null;
  for(const field of new Set([...Object.keys(before.crow??{}),...Object.keys(after.crow??{})]))
    add('crow.'+field,before.crow?.[field],after.crow?.[field]);
  const keys=Object.keys(values);
  if(!keys.length||keys.some(key=>!manualFields.has(key)))return null;
  if(keys.some(key=>key==='crow.rules'||key==='crow.generatedText')&&!keys.some(key=>ruleSourceFields.has(key)))return null;
  // Classic maximum/current fields can represent combat HP. A pure current
  // value change is not undoable, even if a caller marks it as an editor action.
  if(keys.includes('classicFields')){
    const prior=before.classicFields??[],next=after.classicFields??[];
    if(prior.some(a=>a.kind==='maximum'&&next.some(b=>b.id===a.id&&b.kind==='maximum'&&a.current!==b.current)))return null;
  }
  return values;
}
function restoreManualValues(card:HeroCard,values:Record<string,unknown>):HeroCard|null {
  const next={...card} as HeroCard;
  const raw={...card.crow};
  for(const [key,value] of Object.entries(values)){
    const target=key.startsWith('crow.')?raw:next;
    const field=key.startsWith('crow.')?key.slice(5):key;
    if(value===null)delete (target as Record<string,unknown>)[field];
    else (target as Record<string,unknown>)[field]=value;
  }
  const fields=readHeroCardFields(next),crow=card.crow===undefined?undefined:readCrow(raw);
  if(!fields||crow===null||!crowNotesFit(fields.description,crow))return null;
  return {...next,...fields,...(crow&&{crow})};
}
function readManualHeroUndo(value:unknown,card:HeroCard):ManualHeroUndo|undefined {
  const x=asRecord(value);
  if(!x||card.archived||typeof x.actor!=='string'||!uuid.test(x.actor)||x.revision!==card.revision)return;
  const before=asRecord(x.before),after=asRecord(x.after);
  if(!before||!after||Array.isArray(before)||Array.isArray(after))return;
  const keys=Object.keys(before);
  if(!keys.length||keys.length!==Object.keys(after).length||
    keys.some(key=>!manualFields.has(key)||!own(after,key)||!sameValue(undoValue(card,key),after[key])))return;
  const restored=restoreManualValues(card,before);
  const delta=restored&&manualDelta(restored,card);
  if(!delta||keys.length!==Object.keys(delta).length||keys.some(key=>!own(delta,key)||!sameValue(delta[key],before[key])))return;
  return {actor:x.actor,revision:card.revision,before,after};
}
export function manualHeroUndoRevision(card:HeroCard,actor:string):number|undefined {
  const undo=readManualHeroUndo(card.manualUndo,card);
  return undo?.actor===actor?undo.revision:undefined;
}
export function recordManualHeroUndo(previous:HeroCard[],cards:HeroCard[],id:string,actor:string):HeroCard[] {
  const before=previous.find(c=>c.id===id),after=cards.find(c=>c.id===id);
  if(!before||!after||before.revision===after.revision||!uuid.test(actor))return cards;
  const delta=manualDelta(before,after);
  if(!delta)return cards;
  const expected=Object.fromEntries(Object.keys(delta).map(key=>[key,undoValue(after,key)]));
  const next=cards.map(card=>card!==after?card:{...card,manualUndo:{actor,revision:after.revision,before:delta,after:expected}});
  // Never make an ordinary edit fail only because its optional undo record
  // exceeds the campaign's existing bounded hero data budget.
  return withinBudget(next)?next:cards;
}
export function removeStaleManualHeroUndo(cards:HeroCard[]):HeroCard[] {
  return cards.some(card=>card.manualUndo&&!readManualHeroUndo(card.manualUndo,card))
    ?cards.map(card=>{
      if(!card.manualUndo||readManualHeroUndo(card.manualUndo,card))return card;
      const {manualUndo:_removed,...rest}=card;return rest;
    }):cards;
}
export function undoManualHeroEdit(cards:HeroCard[],id:string,actor:string,revision:number):HeroCard[]|null {
  const card=cards.find(c=>c.id===id);
  if(!card||card.revision!==revision||card.revision>=Number.MAX_SAFE_INTEGER)return null;
  const undo=readManualHeroUndo(card.manualUndo,card);
  if(!undo||undo.actor!==actor)return null;
  const next=restoreManualValues(card,undo.before);
  if(!next)return null;
  const {manualUndo:_removed,...rest}=next;
  // Do not reopen old accepted editor commands. Preserve the existing
  // idempotency ledger and move the floor beyond all earlier edits.
  const result=cards.map(c=>c!==card?c:{...rest,revision:revision+1,...(c.crow&&{crowEdit:{floor:revision+1,accepted:[]}})});
  return withinBudget(result)?result:null;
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
    if (crow === null || !crowNotesFit(nextFields.description,crow) || crow?.restEffort!==previous.crow?.restEffort || miasmaFields.some(key=>JSON.stringify(crow?.[key])!==JSON.stringify(previous.crow?.[key])) || crow?.hirelingProfile!==previous.crow?.hirelingProfile || JSON.stringify(crow?.rolls) !== JSON.stringify(previous.crow?.rolls)) return null;
    if(crow && crow!==previous.crow && previous.crow?.armorAutoDecided===1)crow.armorAutoDecided=1;
    if(crow && crow.armorEntry!==previous.crow?.armorEntry)crow.armorAutoDecided=1;
    if(crow && crow !== previous.crow && previous.crow)
      keepCrowProfileSource(previous.crow,crow,Object.keys(crow).concat(Object.keys(previous.crow)).filter(key=>crow[key]!==previous.crow?.[key]));
    if (action.cardRevision === previous.revision - 1 && exactFields(previous, nextFields) && JSON.stringify(crow) === JSON.stringify(previous.crow)) return cards;
    if (action.cardRevision !== previous.revision) return null;
    const updated = cards.map(card => card === previous ? {...withoutManualUndo(card), ...nextFields, ...(crow && {crow}), revision:card.revision + 1} : card);
    return withinBudget(updated) ? updated : null;
  }

  if (!uuid.test(action.id)) return null;
  let next: HeroCard[];
  if (action.kind === 'create-hero') {
    const fields = readHeroCardFields(action.card);
    const crow = action.card?.crow === undefined ? undefined : readCrow(action.card.crow);
    if (!fields || crow === null || !crowNotesFit(fields.description,crow)) return null;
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
