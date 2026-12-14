export type InventoryHolder = {id: string; name: string; alias?: string};
export type InventoryRow = {
  id: string;
  holder: string;
  name: string;
  quantity: number;
  cardId?: string;
  card?: {title: string; text: string; crowsEquipment?: 'wearable' | 'armor'};
};

type Request = {requestId: string; revision: number};
export type InventoryAction = Request & (
  | {kind: 'inventory-add'; holder: string; name: string; quantity: number}
  | {kind: 'inventory-transfer'; entryId: string; holder: string; quantity: number}
  | {kind: 'inventory-spend'; entryId: string; quantity: number}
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
