import type {BattleOpponentActionRecord} from '../vtt-preview/battle-opponent-action-text.mjs';
import type {DiceRoll} from '../../src/vttDice.ts';
import type {createChatRelay} from './chat-relay.mjs';

type RoomSnapshot = {
  masterKey: string;
  playerPath: string | null;
  retiredPlayerKeys: string[];
  activationExpiresAt?: number;
};

type RoomHeader = RoomSnapshot & {writeId: string};
type StoredRoom = RoomHeader & {snapshot: RoomSnapshot};
export type ChatUpdate =
  | {kind: 'movement'; steps: {master: unknown[]; guest: unknown[]}}
  | {kind: 'proposal'; revision: number}
  | {kind: 'reference-publication'; resultId: string; eventId: string}
  | {kind: 'crow-rest'}
  | {kind: 'battle-opponent'; entry:{id:string; at:number; visibility:'gm'|'public'; opponentAction:BattleOpponentActionRecord; rolls:DiceRoll[]}}
  | {kind: 'chat-snapshot-request'}
  | {kind: 'chat-snapshot'; backup?: object; proposal?: object};
type RoomStore = {
  listHeaders?(): Promise<RoomHeader[]>;
  header(masterKey: string): Promise<RoomHeader | null>;
  master(masterKey: string): Promise<StoredRoom | null>;
  guest(playerPath: string): Promise<StoredRoom | null>;
  revoked(retiredKey: string): Promise<unknown>;
  create(snapshot: RoomSnapshot): Promise<void>;
  update(previous: RoomHeader, snapshot: RoomSnapshot | null): Promise<boolean>;
};

export function createLocalVttRoomService(options?: {
  makePlayerUrl?: (playerPath: string, masterKey: string) => string | undefined | Promise<string | undefined>;
  store?: RoomStore;
  poiPaths?: Set<string>;
  chat?: ReturnType<typeof createChatRelay>;
  ownsChat?: (room: string) => boolean;
  shareChatUpdate?: (room: string, update: ChatUpdate) => void;
}): {
  request(request: Request): Promise<Response>;
  listMasterRooms(): Promise<{active:string[];deleted:string[]}>;
  listMasterGameAccess(): Promise<Record<string,boolean>>;
  isInviteRevoked(playerPath: string): Promise<boolean>;
  receiveChatUpdate(room: string, update: ChatUpdate): void | Promise<void>;
  clearChat(room: string): void;
};
