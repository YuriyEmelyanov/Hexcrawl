export type CrowDungeonFind = {dungeonId:string;pointId?:string;turn:number;greedEligibility?:'first'|'return'|'unknown'};
export type CrowCoinLot = {quantity:number;sourceId?:string;dungeonFind?:CrowDungeonFind;
  treasureFind?:{id:string;ru:string;en:string;value?:number;exchange?:true;manualRules?:true;variantBase?:string;rounds?:number;magic?:true}};
export type InventoryHolder = {id: string; name: string; alias?: string};
export type InventoryRow = {
  id: string;
  holder: string;
  name: string;
  quantity: number;
  cardId?: string;
  gear?: {width:number;stack:number;coinPurse?:true;catalogue?:string;usageDice?:0;lightDice?:number;ammoRemaining?:number;defenseRemaining?:number;itemId?:string;iconId?:string};
  containedIn?: string;
  dungeonFind?: CrowDungeonFind;
  coinLots?: CrowCoinLot[]; rationUnits?:number[];
  card?: {title: string; text: string; crowsEquipment?: 'wearable' | 'armor'};
};

type Request = {requestId: string; revision: number};
export type InventoryAction = Request & (
  | {kind: 'inventory-add'; holder: string; name?: string; quantity: number; place?:string; itemId?:string;iconId?:string}
  | {kind: 'inventory-transfer' | 'inventory-place'; entryId: string; holder: string; quantity: number; place?:string; swapEntryId?:string; recipientPlayerId?:string}
  | {kind: 'crow-resolve-pack'; holder:string; entryIds:string[]}
  | {kind: 'inventory-set-defense'; entryId:string; remaining:number}
  | {kind: 'inventory-spend'; entryId: string; quantity: number}
  | {kind: 'inventory-replenish'; entryId: string; quantity: 1}
  | {kind: 'crow-activate-item'; id:string; entryId:string; stat?:'agility'|'strength';mode?:'melee'|'ranged';reloaded?:true}
  | {kind: 'crow-activate-item'; id:string; pendingId:string; effort:boolean}
  | {kind: 'inventory-link'; entryId: string; cardId: string | null}
);

export type InventoryModel = {
  enabled: boolean;
  disabled: boolean;
  language: 'ru' | 'en';
  revision: number;
  hero?: InventoryHolder;
  recipients: InventoryHolder[];
  rows: InventoryRow[];
  links?: {id: string; title: string}[];
};

export function createInventoryPanel(
  host: HTMLElement, submit: (action: InventoryAction) => Promise<boolean | undefined>
): {update: (next: InventoryModel) => void};
