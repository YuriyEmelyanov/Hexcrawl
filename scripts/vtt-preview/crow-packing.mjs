export const crowGroups = {pack:10,belt:4,hand:2};
const groupPrefix = {pack:'slotEntry',belt:'beltEntry',hand:'handEntry'};
const placePattern = /^(pack|belt|hand):(\d+)$/;
const fields = Object.keys(crowGroups).flatMap(zone =>
  Array.from({length:crowGroups[zone]},(_,i) => [zone+':'+(i+1),groupPrefix[zone]+(i+1)]));
export const crowPlaces = fields.map(([place]) => place);
const placeFields = new Map(fields);
export const crowCarryField = /^(slotEntry(10|[1-9])|beltEntry[1-4]|handEntry[1-2])$/;
export const crowPlaceField = place => placeFields.get(place);

export function crowFootprint(place,row) {
  const match = placePattern.exec(place);
  if (!match || !placeFields.has(place)) return [];
  const [,zone,key] = match;
  const start = Number(key);
  const width = row?.gear?.width ?? 1;
  if (!Number.isInteger(width) || width<1 || start+width-1>crowGroups[zone] ||
      (zone==='hand' && row.quantity>1)) return [];
  return Array.from({length:width},(_,i)=>zone+':'+(start+i));
}
export function crowPlacement(crow,rows) {
  const stock=new Map(rows.filter(r=>r.quantity>0&&!r.containedIn).map(r=>[r.id,r]));
  const anchors=new Map(), occupied=new Map();
  for(const [place,key] of fields) {
    const row=stock.get(crow?.[key]);
    if(!row||anchors.has(row.id)) continue;
    const footprint=crowFootprint(place,row);
    if(!footprint.length||footprint.some(cell=>occupied.has(cell))) continue;
    anchors.set(row.id,place);
    for(const cell of footprint)occupied.set(cell,{row,place});
  }
  return {anchors,occupied};
}
export function crowAvailablePlaces(crow, rows, row) {
  const {occupied}=crowPlacement(crow,rows);
  return crowPlaces.filter(place=>{
    const fp=crowFootprint(place,row);
    return fp.length && fp.every(cell=>!occupied.has(cell)||occupied.get(cell).row.id===row.id);
  });
}
export function clearCrowPlace(crow,id) {
  const out={...crow};
  for(const [,key] of fields) if(out[key]===id)delete out[key];
  return out;
}
export function setCrowPlace(crow,id,place) {
  const field=crowPlaceField(place);
  return field ? {...clearCrowPlace(crow,id),[field]:id} : null;
}
export function fitCrowStock(crow,rows) {
  const {anchors,occupied}=crowPlacement(crow,rows);
  const todo=rows.filter(row=>row.quantity>0&&!row.containedIn&&!anchors.has(row.id)&&(crow?.wornItems?.[row.id]??0)<row.quantity).sort((a,b)=>
    (b.gear?.width??1)-(a.gear?.width??1));
  if(todo.reduce((n,row)=>n+(row.gear?.width??1),0)+occupied.size>crowPlaces.length)return null;
  let visited=0;
  const solve=(placed,index)=>{
    if(index>=todo.length)return placed;
    if(++visited>60000)return null;
    const row=todo[index];
    for(const where of crowAvailablePlaces(placed,rows,row)) {
      const result=solve(setCrowPlace(placed,row.id,where),index+1);
      if(result)return result;
    }
    return null;
  };
  return solve(crow,0);
}

// October PT3 Inventory Cards. Profession names in the starter catalog are
// explicit keys; localization changes the label, not these packing properties.
const twoSlots = new Set([
  'maul','greatsword','greataxe','pike','light armor','ladder','11-foot pole','tent'
]);
const stackLimits = new Map([
  ['knife',2],['нож',2],['handaxe',2],['acid vial',5],['animal feed',6],
  ['ball bearings',2],['card deck',5],['chalk',5],['compass',3],['gluepot',2],
  ['healing potion',5],['holy symbol',3],['lantern',2],['magnifying glass',2],
  ['mirror',2],['oil flask',2],['padlock',3],['poison vial',5],['quill and inkpot',5],
  ['quill and ink pot',5],['rage potion',5],['ration',6],['рацион',6],['hearty ration',6],
  ['smoke bomb',2],['soap',3],['spyglass',2],['torch',2],['whistle',5]
]);
export function starterGear(name) {
  const key=name.toLowerCase();
  return {width:twoSlots.has(key)?2:1,stack:stackLimits.get(key)??1,
    ...(['coin purse','кошель'].includes(key)&&{coinPurse:true})};
}


// Labels and custody counts are shared by the folio and Party. A stack is
// one item row, a pet or vehicle one asset, and nested purse coins no row.
export function crowStoreLabel(store,ru) {
  return store.home&&!ru ? 'Home '+store.name.replace(/^Дом /,'') : store.name;
}
export function crowStoreContents(assets,storeId) {
  return assets.filter(asset=>asset.holder===storeId);
}
