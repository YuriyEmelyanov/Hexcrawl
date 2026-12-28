import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';

// Gear tags are stored catalogue identities, not user-editable item names.
const legacyProtectionIds = new Map([
  ['Light armor','crow-pt3-item-light-armor'],
  ['Shield','crow-pt3-item-shield']
]);

export function crowEquipment(gear,card) {
  const builtIn=crowPT3BaseItemById(gear?.itemId??legacyProtectionIds.get(gear?.catalogue));
  if(builtIn?.kind==='armor'||builtIn?.kind==='shield')return {kind:builtIn.kind,defense:builtIn.defense};
  if(builtIn?.kind==='wearable')return {kind:'wearable'};
  // Keep the existing custom paths. For a known item the built-in type wins
  // over a linked card claiming it is a suit of armor.
  if(card?.crowsEquipment==='wearable'||(!builtIn&&card?.crowsEquipment==='armor'))return {kind:card.crowsEquipment};
}
