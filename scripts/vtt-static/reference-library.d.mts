export type ReferenceCardType = 'item' | 'creature' | 'rule';
export type ReferenceMethod = 'range' | 'pair' | 'weighted' | 'uniform';
export type ReferenceVisibility = 'master' | 'public';
export type ReferenceFallback = 'missing-row' | 'card-unavailable';
export type ReferenceTableLink = {id?: string; title?: string};
export type ReferenceReadingSection = {id: string; title: string; text: string};
export type ReferenceReadingCard = {id: string; title: string; text?: string; sections?: ReferenceReadingSection[]};

export interface ReferenceCard {
  id: string;
  type: ReferenceCardType;
  crowsEquipment?: 'wearable' | 'armor';
  title: string;
  text: string;
  public: boolean;
  readable?: boolean; readerIds?: string[];
  sections?: (ReferenceReadingSection & {readable?: boolean; readerIds?: string[]})[];
  tableLink?: ReferenceTableLink;
}

export interface ReferenceRow {
  id: string;
  text?: string;
  cardId?: string;
  cardUnavailable?: boolean;
  tableLink?: ReferenceTableLink;
  min?: number;
  max?: number;
  first?: number;
  second?: number;
  weight?: number;
}

export const referenceTableGames: readonly ['common', 'classic', 'crows', 'knave', 'shadowdark', 'dolmenwood', 'mythic-bastionland', 'dnd5e', 'pathfinder2e', 'ose', 'root', 'other'];
export const referenceTablePurposes: readonly ['encounters', 'treasure', 'rumors', 'weather', 'backgrounds', 'specializations', 'traits', 'relationships', 'items', 'other'];
export interface ReferenceTable {
  id: string;
  version: number;
  title: string;
  gameId?: typeof referenceTableGames[number];
  kindId?: typeof referenceTablePurposes[number];
  method: ReferenceMethod | 'lookup';
  usage?: 'lookup' | 'dual';
  lookupAudience?: 'master' | 'players';
  sides?: number[];
  public: boolean;
  rows: ReferenceRow[];
}

export interface ReferencePublication {
  eventId: string;
  receivedAt: number;
  delivered: boolean;
  text: string;
}

export interface ReferenceResult {
  id: string;
  tableId: string;
  tableVersion: number;
  method: ReferenceMethod;
  faces: number[];
  rowId: string | null;
  text: string;
  cardId?: string;
  rowText?: string;
  fallback?: ReferenceFallback;
  tableLink?: ReferenceTableLink;
  visibility: ReferenceVisibility;
  publication?: ReferencePublication;
}

export interface ReferenceLibrary {
  version: 1;
  cards: ReferenceCard[];
  tables: ReferenceTable[];
  results: ReferenceResult[];
}

export interface ReferenceTablesFile {
  schema: 'hexcrawl-reference-tables';
  version: 1 | 2;
  tables: ReferenceTable[];
  cards: ReferenceCard[];
}

export type ReferenceAction =
  | {kind: 'reference-save-card'; card: ReferenceCard; expectedCard?: ReferenceCard}
  | {kind: 'reference-delete-card'; cardId: string}
  | {kind: 'reference-save-table'; table: ReferenceTable}
  | {kind: 'reference-delete-table'; tableId: string}
  | {kind: 'reference-roll'; tableId: string; requestId: string; visibility?: ReferenceVisibility}
  | {kind: 'reference-publish'; resultId: string}
  | {kind: 'reference-import'; file: unknown}
  | {kind: 'reference-bind-table'; source: {kind: 'card' | 'row'; id: string; tableId?: string}; targetId: string | null};

export type ReferenceActionOptions = {
  random?: (max: number) => number;
  randomUnit?: () => number;
  makeId?: () => string;
  now?: () => number;
};

export class ReferenceLibraryError extends Error {
  code: string;
  rowIds?: [string, string];
  details?: {rowIds: [string, string]};
}

export const REFERENCE_TABLE_FILE_SCHEMA: 'hexcrawl-reference-tables';
export function emptyReferenceLibrary(): ReferenceLibrary;
export function isReferenceAction(action: unknown): action is ReferenceAction;
export function validateReferenceTable(value: unknown): ReferenceTable;
export function readReferenceLibrary(value: unknown): ReferenceLibrary;
export function projectReferenceReading(library?: ReferenceLibrary, playerId?: string): ReferenceReadingCard[];
export function canReadReferencePart(part: {readable?: boolean; readerIds?: string[]}, playerId?: string): boolean;
export function getReferenceTableCandidates(library: ReferenceLibrary, title: string): ReferenceTable[];
export function exportReferenceTables(library: ReferenceLibrary, cardIds?: Iterable<string>): ReferenceTablesFile;
export function readReferenceTablesFile(file: unknown): ReferenceTablesFile;
export function importReferenceTables(library: ReferenceLibrary, file: unknown,
  options?: Pick<ReferenceActionOptions, 'makeId'>): ReferenceLibrary;
export function applyReferenceAction(library: ReferenceLibrary | undefined, action: ReferenceAction,
  options?: ReferenceActionOptions): {library: ReferenceLibrary; result?: ReferenceResult; publication?: ReferencePublication};
export function referencePublicationText(library: ReferenceLibrary, result: ReferenceResult): string;
export function markReferencePublicationDelivered(library: ReferenceLibrary, resultId: string, eventId: string): ReferenceLibrary;

export function projectReferenceTableLookup(library: ReferenceLibrary, audience?: 'master' | 'player'):
  Array<Pick<ReferenceTable, 'id' | 'title' | 'version' | 'gameId' | 'kindId'> &
    {rows: Array<{id: string; text: string}>}>;
