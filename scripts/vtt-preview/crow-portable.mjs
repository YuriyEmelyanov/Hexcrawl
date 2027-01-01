import {crowNotesFit} from './crow-notes.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowsPetCatalog,crowsVehicleCatalog} from '../../src/crowsTransport.ts';
import {readCrow} from '../../src/crowsHero.ts';
import {heroCardFileBytes,readHeroCardFields} from '../../src/vttHeroCards.ts';
import {readStoredInventory} from './inventory.mjs';
import {readStoredRoster} from './roster.mjs';
import {crowCarryField,crowPlacement} from './crow-packing.mjs';

const schema='hexcrawl-crows-hero', owner='00000000-0000-0000-0000-000000000001';
const id=x=>typeof x==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const object=x=>x!==null && typeof x==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(x));
const keys=(x,allowed)=>object(x)&&Object.keys(x).every(k=>allowed.includes(k));
const rows=(x,max)=>Array.isArray(x)&&x.length<=max;
const card={id:owner,revision:0,name:'Portable',description:''};
const text=(x,max)=>typeof x==='string' && x.length<=max;
const gearKeys=['width','stack','coinPurse','catalogue','usageDice','lightDice','ammoRemaining','defenseRemaining','itemId','iconId','craft'];
const unique=xs=>new Set(xs).size===xs.length;
const stockGear=g=>g===undefined || keys(g,gearKeys) && (g.catalogue===undefined || text(g.catalogue,100));

export function readCrowPortable(value) {
  try {
    if(!object(value)||new TextEncoder().encode(JSON.stringify(value)).length>heroCardFileBytes)return null;
    if(value.schema==='hexcrawl-hero-cards'){
      if(!keys(value,['schema','version','cards'])||value.version!==1||!rows(value.cards,1)||value.cards.length!==1||
          !keys(value.cards[0],['name','description','avatarId']))return null;
      const clean=readHeroCardFields(value.cards[0]);
      return clean&&{schema,version:1,edition:'PT3',hero:{...clean,crow:{version:1,edition:'PT3'}},items:[],pets:[],cargo:[]};
    }
    const {hero,items,pets,cargo,vehicles=[],companions=[]}=value;
    if(!keys(value,['schema','version','edition','hero','items','pets','cargo','vehicles','companions'])||value.schema!==schema||
       value.version!==1||value.edition!=='PT3'||!keys(hero,['name','description','avatarId','crow'])||
       !object(hero.crow)||Object.hasOwn(hero.crow,'villageId')||!rows(items,128)||!rows(pets,32)||
       !rows(cargo,128)||!rows(vehicles,32)||!rows(companions,32))return null;
    const h=readHeroCardFields(hero), crow=readCrow(hero.crow);
    if(!h||!crow||!crowNotesFit(h.description,crow)|| (hero.crow.wornItems!==undefined&&!object(hero.crow.wornItems)))return null;
    if(items.some(r=>!keys(r,['id','name','quantity','gear','containedIn','equipment','dungeonFind','treasureFind','coinLots','rationUnits'])||!id(r.id)||!stockGear(r.gear)||r.dungeonFind?.pointId!==undefined||r.coinLots!==undefined&&(!Array.isArray(r.coinLots)||r.coinLots.some(l=>l?.dungeonFind?.pointId!==undefined||l?.xpFindId!==undefined))||
      (r.equipment!==undefined&&!['armor','wearable'].includes(r.equipment))))return null;
    if(pets.some(r=>!keys(r,['id','type','label','stamina','vehicleId'])||!id(r.id))||
       vehicles.some(r=>!keys(r,['id','type','label','stamina','cargoSlots'])||!id(r.id))||
       cargo.some(r=>!keys(r,['entryId','petId','vehicleId','quantity','stackSize','slotsPerStack'])||!(id(r.petId)!==id(r.vehicleId)))||
       companions.some(r=>!keys(r,['id','type','name'])||!id(r.id)||!['Dog','Goat'].includes(r.type)||!text(r.name,80)||!r.name.trim())||
       !unique([...items,...pets,...vehicles,...companions].map(r=>r.id.toLowerCase())))return null;
    const inv=readStoredInventory({version:1,entries:items.map(r=>({...r,holder:owner})),receipts:[]},[card]);
    const owned=inv.entries.map(({holder,...r},i)=>({...r,...(items[i].equipment&&{equipment:items[i].equipment})}));
    if(pets.some(p=>p.vehicleId!==undefined&&!vehicles.some(v=>v.id===p.vehicleId)))return null;
    const roster=readStoredRoster({version:1,vehicles:vehicles.map(r=>({...r,ownerId:owner})),members:[],pets:pets.map(r=>({...r,heroId:owner})),cargo,receipts:[]},[card]);
    const byId=new Map(owned.map(row=>[row.id,row])), loaded=new Map(), petLoad=new Map();
    for(const load of roster.cargo){
      const entry=byId.get(load.entryId);
      if(!entry||entry.containedIn||entry.gear?.coinPurse||load.quantity>entry.quantity)return null;
      const pet=roster.pets?.find(row=>row.id===load.petId);
      const vehicle=roster.vehicles.find(row=>row.id===load.vehicleId);
      const carrier=load.petId??load.vehicleId;
      const total=(petLoad.get(carrier)??BigInt(vehicle?.cargoSlots??0))+((BigInt(load.quantity)+BigInt(load.stackSize)-1n)/BigInt(load.stackSize))*BigInt(load.slotsPerStack);
      if(!pet&&!vehicle||total>BigInt(pet?crowsPetCatalog[pet.type].slots:crowsVehicleCatalog[vehicle.type].slots))return null;
      petLoad.set(carrier,total);
      loaded.set(load.entryId,load.quantity);
    }
    const worn=crow.wornItems??{}, packed=owned.map(row=>({...row,quantity:row.quantity-(loaded.get(row.id)??0)-(worn[row.id]??0)}));
    const {anchors}=crowPlacement(crow,packed);
    const pos=Object.entries(crow).filter(([k])=>crowCarryField.test(k)).map(([,v])=>v);
    if(!unique(pos)||pos.some(x=>!anchors.has(x)))return null;
    for(const [x,count] of Object.entries(worn)){
      const item=byId.get(x); if(item?.equipment!=='wearable'||count+(loaded.get(x)??0)>item.quantity)return null;
    }
    if(crow.armorEntry!==undefined){
      const armor=byId.get(crow.armorEntry);
      const classification=crowEquipment(armor?.gear,{crowsEquipment:armor?.equipment});
      if(classification?.kind!=='armor'||!anchors.get(crow.armorEntry)?.startsWith('pack:'))return null;
    }
    return {schema,version:1,edition:'PT3',hero:{...h,crow},items:owned,
      pets:(roster.pets??[]).map(({heroId,...r})=>r),cargo:roster.cargo,...(vehicles.length&&{vehicles:roster.vehicles.map(({ownerId,...r})=>r)}),...(companions.length&&{companions})};
  } catch {return null;}
}

export function remapCrowPortable(value,createId=()=>crypto.randomUUID()){
  const data=readCrowPortable(value); if(!data)return null;
  const ids=new Map([...data.items,...data.pets,...(data.vehicles??[]),...(data.companions??[])].map(r=>[r.id,createId()]));
  const crow={...data.hero.crow};
  for(const key of Object.keys(crow))if(crowCarryField.test(key)||key==='armorEntry')crow[key]=ids.get(crow[key]);
  if(crow.wornItems)crow.wornItems=Object.fromEntries(Object.entries(crow.wornItems).map(([k,v])=>[ids.get(k),v]));
  const sources=new Map();
  const remapSource=id=>{if(!sources.has(id))sources.set(id,ids.get(id)??createId());return sources.get(id);};
  const rename=r=>({...r,id:ids.get(r.id),...(r.coinLots&&{coinLots:r.coinLots.map(l=>l.sourceId?{...l,sourceId:remapSource(l.sourceId)}:l)}),...(r.containedIn&&{containedIn:ids.get(r.containedIn)}),...(r.vehicleId&&{vehicleId:ids.get(r.vehicleId)})});
  return readCrowPortable({...data,hero:{...data.hero,crow},items:data.items.map(rename),pets:data.pets.map(rename),
    cargo:data.cargo.map(r=>({...r,entryId:ids.get(r.entryId),...(r.petId?{petId:ids.get(r.petId)}:{vehicleId:ids.get(r.vehicleId)})})),
    ...(data.vehicles&&{vehicles:data.vehicles.map(rename)}),
    ...(data.companions&&{companions:data.companions.map(rename)})});
}
