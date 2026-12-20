export function crowEquipment(
  gear?: {itemId?:string;catalogue?:string},
  card?: {crowsEquipment?:string}
): {kind:'armor'|'shield'|'wearable';defense?:number}|undefined;
