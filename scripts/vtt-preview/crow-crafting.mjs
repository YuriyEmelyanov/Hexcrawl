import {crowCraftRecipes,crowCraftRecipe,crowCraftMaterials} from './crow-crafting-recipes.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowExpertiseParts,crowExpertise} from './crow-pt3.mjs';
import {crowOwnedTraits} from './crow-traits.mjs';
import {crowItemStarterKey} from './crow-item-catalogue.mjs';
import {crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {crowPlacement,crowAvailablePlaces,setCrowPlace,clearCrowPlace} from './crow-packing.mjs';
import {crowConditionRoll} from './crow-test-modifiers.mjs';
import {miasmaEdgeCount} from '../../src/crowsMiasma.ts';
const prefix='crow-pt3-item-';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const cardOf=(room,id)=>room.heroCards?.find(c=>c.id===id&&c.crow&&!c.archived&&!c.crow.hirelingProfile&&c.crow.miasmaPermanent!==1);
const rowsFor=(room,id)=>{
 const card=cardOf(room,id);if(!card)return [];
 const rows=(crowCarriedInventory(room.inventory,room.roster)?.entries??[]).filter(r=>r.holder===id&&r.quantity>0);
 const {anchors}=crowPlacement(card.crow,rows);
 return rows.filter(r=>anchors.has(r.id)&&!r.containedIn&&!r.cardId);
};
const traits=c=>new Set(crowOwnedTraits(c.crow).map(t=>t.id));
const hasExpertise=(c,key)=>[...(c.crow.rules?.skills??[]),...crowExpertiseParts(c.crow.skills??'').flatMap(p=>p.entry?[p.entry.id]:[])].some(id=>crowExpertise(id)?.id===key);
function knownItem(row){
 if(row.gear?.itemId)return row.gear.itemId;
 const key=row.gear?.catalogue;
 if(key==='Blacksmith’s tools')return prefix+'blacksmith-s-tools';
 if(key==='Alchemist’s tools')return prefix+'alchemist-s-tools';
}
function materialRow(row,material){
 const item=crowPT3BaseItemById(row.gear?.itemId);
 if(item?.materialType===material)return true;
 // Legacy generated finds and manually named *canonical generic bars/logs*
 // are accepted only with exact source-specific names, never arbitrary rows.
 if([prefix+'crafting-material-bar',prefix+'crafting-material-log'].includes(item?.id)){
  const materialName=crowCraftMaterials[material];
  if(materialName&&['iron','treated-iron','hickory'].includes(material)&&
     item.id.endsWith(material==='hickory'?'log':'bar')&&[row.name,row.treasureFind?.en,row.treasureFind?.ru].some(name=>name&&materialName.some(n=>n.toLowerCase()===name.toLowerCase())))return true;
 }
 if(material==='creature')return item?.id===prefix+'creature-part'||!!item?.partType&&item.partType!=='elemental';
 if(material==='monster')return !!item?.partType&&!['animal','elemental'].includes(item.partType);
 return item?.partType===material;
}
const materialNeed=(c,r)=>{
 const t=traits(c);
 if(r.goal<=100&&t.has('trait-'+r.expertise+'-7'))return 0;
 return r.expertise==='blacksmithing'&&t.has('trait-blacksmithing-10')?Math.floor(r.quantity/2):r.quantity;
};
const outputCount=(c,r)=>r.yield*(r.expertise==='alchemy'&&traits(c).has('trait-alchemy-10')?2:1);
const actorStat=(c,r)=>{
 const alt=r.expertise==='alchemy'?'agility':'strength';
 return traits(c).has('trait-'+r.expertise+'-4')&&(c.crow[alt]??0)>(c.crow.mind??0)?alt:'mind';
};
function toolBonus(room,c,r){
 const tool=prefix+(r.expertise==='alchemy'?'alchemist-s-tools':'blacksmith-s-tools'),base=crowPT3BaseItemById(tool);
 let bonus=traits(c).has('trait-enchantment-3')?0:undefined;
 for(const row of rowsFor(room,c.id)){
  if(knownItem(row)===tool)bonus=Math.max(bonus??0,0);
  else if(row.treasureFind?.variantBase===tool&&row.treasureFind.manualRules){
   const name=row.treasureFind.en?.toLowerCase();
   if(name===('fine '+base.en).toLowerCase())bonus=Math.max(bonus??0,1);
   if(name===('masterwork '+base.en).toLowerCase())bonus=Math.max(bonus??0,2);
  }
 }
 return bonus;
}
function qualified(room,c,r,assist=false){
 if(!c||!hasExpertise(c,r.expertise)||toolBonus(room,c,r)===undefined)return false;
 return assist||Number.isSafeInteger(c.crow[actorStat(c,r)])&&c.crow[actorStat(c,r)]>=r.complexity;
}
function debit(room,c,r){
 let left=materialNeed(c,r);const used=new Map();
 // Prefer ordinary, cheaper typed parts rather than any magically valuable
 // stock. Unspecified generic creature parts cannot be silently classified.
 const rows=rowsFor(room,c.id).filter(row=>materialRow(row,r.material));
 for(const row of rows){
  const n=Math.min(left,row.quantity);
  if(n)used.set(row.id,n);
  left-=n;if(!left)break;
 }
 return left?null:used;
}
function withStock(room,entries,id,crow){
 return {...room,inventory:{...(room.inventory??{version:1,receipts:[]}),entries},
  heroCards:room.heroCards.map(c=>c.id===id?{...c,crow,revision:c.revision+1}:c)};
}
function removeMaterials(room,c,r){
 const used=debit(room,c,r);if(!used)return null;
 const entries=(room.inventory?.entries??[]).map(row=>used.has(row.id)?{...row,quantity:row.quantity-used.get(row.id)}:row);
 const inventory={...(room.inventory??{version:1,receipts:[]}),entries};
 const heroCards=retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary);
 return {...room,inventory,heroCards};
}
function addStock(room,id,row){
 const c=cardOf(room,id);if(!c||c.revision>=Number.MAX_SAFE_INTEGER)return null;
 const stock=(crowCarriedInventory(room.inventory,room.roster)?.entries??[]).filter(x=>x.holder===id);
 const place=crowAvailablePlaces(c.crow,stock,row).find(p=>!p.startsWith('hand:'))??crowAvailablePlaces(c.crow,stock,row)[0];
 if(!place)return null;
 const crow=setCrowPlace(c.crow,row.id,place);
 return withStock(room,[...(room.inventory?.entries??[]),row],id,crow);
}
function removeProject(room,id,project){
 const c=cardOf(room,id);if(!c)return null;
 const row=rowsFor(room,id).find(x=>x.id===project&&x.gear?.craft);
 if(!row)return null;
 return withStock(room,room.inventory.entries.map(x=>x.id===project?{...x,quantity:0}:x),id,clearCrowPlace(c.crow,project));
}
function addUnfinished(room,id,r,points){
 const base=crowPT3BaseItemById(r.id);
 return addStock(room,id,{id:crypto.randomUUID(),holder:id,quantity:1,name:('Unfinished: '+base.en).slice(0,80),gear:{width:base.slots,stack:base.stack,craft:{recipe:r.id,points}}});
}
function finishItem(room,c,r){
 const base=crowPT3BaseItemById(r.id),starter=crowItemStarterKey(r.id);
 let next=room,left=outputCount(c,r);
 while(left){
  const qty=Math.min(left,base.stack);
  const row={id:crypto.randomUUID(),holder:c.id,name:base.en,quantity:qty,gear:{width:base.slots,stack:base.stack,itemId:base.id,...(starter&&{catalogue:starter})}};
  const current=cardOf(next,c.id),carried=rowsFor(next,c.id),anchors=crowPlacement(current.crow,carried).anchors;
  // A normal new output may combine with identical ordinary stock only;
  // no merging charged, found, worn or reserved rows.
  const existing=carried.find(x=>x.gear?.itemId===r.id&&!x.treasureFind&&!x.dungeonFind&&!x.xpFindId&&x.gear.usageDice===undefined&&x.gear.lightDice===undefined&&x.gear.defenseRemaining===undefined&&x.gear.ammoRemaining===undefined&&
    !next.roster?.cargo?.some(y=>y.entryId===x.id)&&!current.crow.wornItems?.[x.id]&&!anchors.get(x.id)?.startsWith('hand:')&&x.quantity<base.stack);
  if(existing){
   const amount=Math.min(left,base.stack-existing.quantity);
   next=withStock(next,next.inventory.entries.map(x=>x===existing||x.id===existing.id?{...x,quantity:x.quantity+amount}:x),c.id,current.crow);
   left-=amount;continue;
  }
  next=addStock(next,c.id,row);if(!next)return null;
  left-=qty;
 }
 return next;
}
function preflight(room,c,r,project){
 const clean=project?removeProject(room,c.id,project):removeMaterials(room,c,r);
 if(!clean)return false;
 return !!finishItem(clean,c,r)&&!!addUnfinished(clean,c.id,r,1);
}
export function validCraftChoice(s){
 if(typeof s!=='string')return false;
 return s===''||s.startsWith('new:')&&!!crowCraftRecipe(s.slice(4))||s.startsWith('resume:')&&uuid(s.slice(7))||s.startsWith('help:')&&uuid(s.slice(5));
}
function ownChoice(room,c,choice){
 if(!c||!validCraftChoice(choice))return;
 let r,project,points=0;
 if(choice.startsWith('new:'))r=crowCraftRecipe(choice.slice(4));
 if(choice.startsWith('resume:')){
  const row=rowsFor(room,c.id).find(x=>x.id===choice.slice(7)&&x.gear?.craft);
  if(!row)return;
  r=crowCraftRecipe(row.gear.craft.recipe);project=row.id;points=row.gear.craft.points;
 }
 if(!r||!qualified(room,c,r)||!preflight(room,c,r,project))return;
 return {recipe:r.id,owner:c.id,project,points};
}
const option=(r,c,key,points=0,helper)=>{const base=crowPT3BaseItemById(r.id);return {
 key,recipe:r.id,ru:base.ru,en:base.en,goal:r.goal,points,quantity:helper||key.startsWith('resume:')?0:materialNeed(c,r),
 material:crowCraftMaterials[r.material],yield:outputCount(c,r),complexity:r.complexity,stat:actorStat(c,r),...(helper&&{helper})};};
// Exactly the authority checks that make a recipe selectable; report the
// first concrete unmet requirement rather than a generic list of guesses.
function recipeBlocker(room,c,r,project){
 if(!hasExpertise(c,r.expertise))return {reason:'expertise',expertise:r.expertise};
 const tool=prefix+(r.expertise==='alchemy'?'alchemist-s-tools':'blacksmith-s-tools');
 if(toolBonus(room,c,r)===undefined)return {reason:'tool',tool};
 const stat=actorStat(c,r),actual=c.crow[stat];
 if(!Number.isSafeInteger(actual)||actual<r.complexity)return {reason:'stat',stat,actual:Number.isSafeInteger(actual)?actual:0,required:r.complexity};
 if(!project){
  const missing=Math.max(0,materialNeed(c,r)-rowsFor(room,c.id).filter(row=>materialRow(row,r.material)).reduce((n,row)=>n+row.quantity,0));
  if(missing)return {reason:'materials',material:r.material,missing};
 }
 if(!preflight(room,c,r,project))return {reason:'space'};
}
export function craftAvailability(room,p,id,eligible,includeUnavailable=true){
 const c=cardOf(room,id);if(!c)return {choices:[],unavailable:[]};
 const choices=[],unavailable=[];
 const consider=(r,key,points=0,project)=>{
  const blocker=recipeBlocker(room,c,r,project);
  if(!blocker)choices.push(option(r,c,key,points));
  else if(includeUnavailable)unavailable.push({key,recipe:r.id,...blocker});
 };
 for(const row of rowsFor(room,id)){
  if(!row.gear?.craft)continue;
  const r=crowCraftRecipe(row.gear.craft.recipe),key='resume:'+row.id;
  if(r)consider(r,key,row.gear.craft.points,row.id);
 }
 for(const r of crowCraftRecipes)consider(r,'new:'+r.id);
 for(const owner of room.heroCards??[]){
  if(owner.id===id||p.camp.activities[owner.id]!=='craft'||eligible&&!eligible.has(owner.id))continue;
  const found=ownChoice(room,cardOf(room,owner.id),p.camp.craftChoice?.[owner.id]??'');
  if(!found)continue;
  const r=crowCraftRecipe(found.recipe);
  if(qualified(room,c,r,true))choices.push(option(r,c,'help:'+owner.id,found.points,owner.name));
 }
 // The selected project may disappear between draft edits (spend, move
 // or owner abandoning it). Keep the exact key as a disabled explanation,
 // without looking up someone else's private former project or name.
 const selected=p.camp.craftChoice?.[id];
 if(includeUnavailable&&validCraftChoice(selected)&&selected&&!choices.some(x=>x.key===selected)&&!unavailable.some(x=>x.key===selected)){
  if(selected.startsWith('resume:'))unavailable.push({key:selected,reason:'resume-missing'});
  if(selected.startsWith('help:'))unavailable.push({key:selected,reason:'help-unavailable'});
 }
 return {choices,unavailable};
}
export function craftChoices(room,p,id,eligible){return craftAvailability(room,p,id,eligible,false).choices;}
const resolveChoice=(room,p,c,eligible)=>{
 const choice=p.camp.craftChoice?.[c.id]??'';
 if(!choice.startsWith('help:'))return ownChoice(room,c,choice);
 const owner=choice.slice(5);
 if(owner===c.id||!eligible.has(owner)||p.camp.activities[owner]!=='craft')return;
 const found=ownChoice(room,cardOf(room,owner),p.camp.craftChoice?.[owner]??'');
 return found&&qualified(room,c,crowCraftRecipe(found.recipe),true)?found:undefined;
};
export function prepareCraftWork(room,p,rows){
 const eligible=new Set(rows.filter(h=>h.activity==='craft'&&h.ok&&!h.hireling&&p.camp.hours>h.sleep).map(h=>h.id));
 return [...eligible].flatMap(id=>{
  const c=cardOf(room,id),target=c&&resolveChoice(room,p,c,eligible);
  if(!target)return [];
  const r=crowCraftRecipe(target.recipe),t=traits(c),base=crowPT3BaseItemById(r.id);
  const doubled=t.has('trait-blacksmithing-2')&&['armor','shield'].includes(base.kind)||t.has('trait-blacksmithing-3')&&base.kind==='weapon';
  const extra=t.has('trait-'+r.expertise+'-1');
  return [{hero:id,...target,surplus:p.camp.craftSurplus?.[target.owner]===true,name:c.name,stat:actorStat(c,r),critical:t.has('trait-'+r.expertise+'-4')?18:19,multiplier:doubled?2:1,quota:extra?2:1,rolls:[],done:false}];
 });
}
export function validCraftWork(x){
 return x&&uuid(x.hero)&&uuid(x.owner)&&!!crowCraftRecipe(x.recipe)&&(x.project===undefined||uuid(x.project))&&int(x.points,0,crowCraftRecipe(x.recipe).goal-1)&&typeof x.surplus==='boolean'&&typeof x.name==='string'&&x.name.length<=80&&['mind','agility','strength'].includes(x.stat)&&[18,19].includes(x.critical)&&[1,2].includes(x.multiplier)&&int(x.quota,1,100)&&
 Array.isArray(x.rolls)&&x.rolls.length<=100&&x.rolls.every(r=>r&&Array.isArray(r.faces)&&r.faces.length===2&&r.faces.every(n=>int(n,1,10))&&int(r.total,-50,60)&&typeof r.doom==='boolean'&&typeof r.crit==='boolean'&&int(r.points,0,128)&&typeof r.effort==='boolean'&&(r.miasma===undefined||typeof r.miasma==='boolean'))&&typeof x.done==='boolean'&&(x.skipped===undefined||x.skipped===true&&x.done&&!x.pending&&x.rolls.length===0)&&
 (x.pending===undefined||x.pending&&Array.isArray(x.pending.faces)&&x.pending.faces.length===2&&x.pending.faces.every(n=>int(n,1,10))&&int(x.pending.total,-50,60)&&typeof x.pending.doom==='boolean'&&typeof x.pending.crit==='boolean'&&(x.pending.miasma===undefined||typeof x.pending.miasma==='boolean'))&&x.rolls.length<=x.quota;
}
export function craftRoll(room,work,edge,random){
 const card=cardOf(room,work.hero);if(!card||work.done||work.pending||work.rolls.length>=work.quota||!int(edge,-2,2))return;
 const stat=card.crow[work.stat]??0,recipe=crowCraftRecipe(work.recipe),bonus=recipe&&toolBonus(room,card,recipe);
 if(!recipe||!qualified(room,card,recipe,work.hero!==work.owner)||bonus===undefined)return;
 if(!int(stat,0,10))return;
 const miasma=!work.rolls.some(r=>r.miasma)&&miasmaEdgeCount(card.crow)>0;
 const condition=crowConditionRoll(card.crow,{modifier:stat+bonus,edges:Math.max(0,edge)+(miasma?miasmaEdgeCount(card.crow):0),banes:Math.max(0,-edge)});
 const faces=[1+Math.floor(random()*10),1+Math.floor(random()*10)];
 if(!faces.every(n=>int(n,1,10)))return;
 const raw=faces[0]+faces[1],total=raw+condition.rollModifier+4*condition.tierShift;
 return {...work,pending:{faces,total,doom:raw<=3,crit:raw>=work.critical,...(miasma&&{miasma:true})}};
}
export function craftResolve(work,effort,stop=false){
 if(!work.pending||work.done||typeof effort!=='boolean'||effort&&work.pending.doom||typeof stop!=='boolean')return;
 const {pending,...old}=work;
 const points=pending.doom?0:Math.max(1,pending.total+(effort?4:0))*work.multiplier;
 const rolls=[...work.rolls,{...pending,points,effort}];
 const quota=Math.min(100,old.quota+Number(pending.crit));
 return {...old,rolls,quota,done:rolls.length>=quota||stop};
}
export function craftActorEligible(room,work){const r=crowCraftRecipe(work.recipe);return !!r&&qualified(room,cardOf(room,work.hero),r,work.hero!==work.owner);}
export function applyCraftPoints(room,work,points){
 const c=cardOf(room,work.owner),r=crowCraftRecipe(work.recipe);
 if(!c||!r||!qualified(room,c,r))return {room,applied:false,reason:'invalid',made:0,progress:work.points,points:0};
 if(points===0)return {room,applied:true,made:0,progress:work.points,points:0};
 const original=room;
 let remaining=points,made=0,progress=work.points,used=0,project=work.project,first=true;
 // A project is an actual carried unfinished item. Consume exactly once;
 // surplus can create further copies only when materials and capacity fit.
 while(remaining>0){
  const card=cardOf(room,c.id);
  const row=project&&rowsFor(room,c.id).find(x=>x.id===project&&x.gear?.craft?.recipe===r.id&&x.gear.craft.points===progress);
  if(project&&!row){if(first)return {room:original,applied:false,reason:'invalid',made:0,progress:work.points,points:0};break;}
  const gain=Math.min(remaining,r.goal-progress),complete=progress+gain>=r.goal;
  if(project&&!complete){
   room=withStock(room,room.inventory.entries.map(x=>x.id===project?{...x,gear:{...x.gear,craft:{recipe:r.id,points:progress+gain}}}:x),c.id,card.crow);
   used+=gain;progress+=gain;break;
  }
  let candidate=project?removeProject(room,c.id,project):removeMaterials(room,card,r);
  if(!candidate){if(first)return {room:original,applied:false,reason:'materials',made:0,progress:work.points,points:0};break;}
  candidate=complete?finishItem(candidate,card,r):addUnfinished(candidate,c.id,r,progress+gain);
  if(!candidate){if(first)return {room:original,applied:false,reason:'space',made:0,progress:work.points,points:0};break;}
  room=candidate;used+=gain;remaining-=gain;
  if(complete){made+=outputCount(card,r);progress=0;project=undefined;if(!work.surplus)break;}else {progress+=gain;break;}
  first=false;
 }
 return {room,applied:true,made,progress,points:used};
}
