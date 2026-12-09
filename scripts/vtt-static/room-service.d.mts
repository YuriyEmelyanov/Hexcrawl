import type {createChatRelay} from './chat-relay.mjs';

type RoomSnapshot = {
  masterKey: string;
  playerPath: string | null;
  retiredPlayerKeys: string[];
  activationExpiresAt?: number;
};

type RoomHeader = RoomSnapshot & {writeId: string};
type StoredRoom = RoomHeader & {snapshot: RoomSnapshot};
type RoomStore = {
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
}): {
  request(request: Request): Promise<Response>;
  isInviteRevoked(playerPath: string): Promise<boolean>;
  clearChat(room: string): void;
};
