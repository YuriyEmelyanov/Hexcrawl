// Crows PT3, Ref pp. 28-35: human stat blocks also serve as hirelings.
// Keep actual printed Power (some variant titles differ from the stat line).
import humans from './crow-opponents-humans.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
export const hirelingProfiles=Object.freeze(humans);
export const hirelingProfile=id=>hirelingProfiles.find(p=>p.id===id);
export const hirelingWage=id=>{const p=hirelingProfile(id);return p?Math.max(10,p.power*10):undefined;};
const gear={
 alchemist:{'acid-vial':5,'alchemist-s-tools':1,'fire-bomb':1,'poison-vial':5},
 blacksmith:{'blacksmith-s-tools':1,hammer:1},commoner:{},
 enchanter:{'enchanter-s-tools':1},guide:{compass:1,longbow:1,'quiver-of-arrows':1,torch:1},
 torchbearer:{knife:1,torch:6},trapper:{'bear-trap':2,caltrops:2,knife:1,lantern:1,longbow:1,'oil-flask':2,'quiver-of-arrows':1},
};
export function hirelingKit(id){
 const p=hirelingProfile(id);if(!p)return;
 let raw=gear[id];
 if(p.family==='archer')raw={[p.variantPower===4?'shortbow':'longbow']:1,'quiver-of-arrows':1};
 if(p.family==='thief')raw={crowbar:1,knife:1,'lockpick-set':1};
 if(p.family==='sage')raw={journal:1,'lore-book':4,'quill-and-inkpot':1,'spellbook-fire-lance':1};
 if(p.family.startsWith('warrior'))raw={[(p.variantPower===4?'light':p.variantPower===7?'medium':'heavy')+'-armor']:1,
   ...(id.includes('pike')?{pike:1}:{sword:1,shield:1})};
 if(!raw)raw=Object.fromEntries(p.actions.filter(a=>crowPT3BaseItemById('crow-pt3-item-spellbook-'+a.id)).map(a=>['spellbook-'+a.id,1]));
 return Object.entries(raw).map(([key,quantity])=>({item:crowPT3BaseItemById('crow-pt3-item-'+key),quantity}));
}
export const hirelingProfileLabel=(id,ru)=>hirelingProfile(id)?.name[ru?'ru':'en'];
const extraTraits={
 guide:[{name:{ru:'Знаток путешествий',en:'Travel expert'},effect:{ru:'На проверке роли в путешествии сделайте два броска и выберите результат.',en:'Roll twice on a travel-role test and choose either result.'}}],
 torchbearer:[{name:{ru:'Долгий свет',en:'Lasting light'},effect:{ru:'Пока держит факел, его максимум кубов использования — 2.',en:'A torch held by the hireling has a usage-dice maximum of 2.'}}],
 blacksmith:[{name:{ru:'Кузнечное дело',en:'Blacksmithing'},effect:{ru:'Проверки кузнечного ремесла как со специализацией.',en:'Blacksmithing crafting tests as if specialized.'}}],
 alchemist:[{name:{ru:'Алхимия',en:'Alchemy'},effect:{ru:'Проверки алхимического ремесла как со специализацией.',en:'Alchemy crafting tests as if specialized.'}}],
 enchanter:[{name:{ru:'Зачарование',en:'Enchanting'},effect:{ru:'Проверки зачарования как со специализацией.',en:'Enchanting crafting tests as if specialized.'}}],
};
export function hirelingTraits(id){
 const p=hirelingProfile(id);
 const actions=(p?.actions??[]).flatMap(a=>{
   const effect={ru:[a.effect?.ru,a.tier2?.text?.ru,a.tier3?.text?.ru].filter(Boolean).join(' · '),
     en:[a.effect?.en,a.tier2?.text?.en,a.tier3?.text?.en].filter(Boolean).join(' · ')};
   return effect.ru&&effect.en?[{name:a.name,effect}]:[];
 });
 return [...(p?.traits??[]),...(extraTraits[id]??[]),...actions];
}
export function hirelingAttack(id,key,mode){
 const p=hirelingProfile(id);
 const action=p?.actions.find(a=>a.id===key&&a.kind==='attack'&&Number.isInteger(a.modifier)&&
   Number.isInteger(a.tier2?.amount)&&Number.isInteger(a.tier3?.amount));
 if(!action)return;
 const match=action.range?.match(new RegExp((mode==='ranged'?'Ranged':'Melee')+' (\\d+)'));
 if(!match)return;
 return {action,profile:p,range:Number(match[1])};
}

// Some printed human profiles have weapon-supplied AD, separate from the
// catalogue item's ordinary armor: it matters only while that weapon is held.
export function hirelingGuardSpec(id){
 const p=hirelingProfile(id);
 if(!p)return;
 if(p.family==='thief'||p.id==='torchbearer'||p.id==='archer-power-4')return {itemId:'crow-pt3-item-knife',max:2};
 if(p.family==='warrior-sword')return {itemId:'crow-pt3-item-sword',max:4};
}
export function hirelingGuard(crow,rows){
 const spec=hirelingGuardSpec(crow?.hirelingProfile);if(!spec)return;
 const item=rows.find(row=>[crow.handEntry1,crow.handEntry2].includes(row.id)&&row.quantity>0&&row.gear?.itemId===spec.itemId);
 if(!item)return;
 return {current:Math.min(spec.max,crow.ad??spec.max),max:spec.max,item};
}
