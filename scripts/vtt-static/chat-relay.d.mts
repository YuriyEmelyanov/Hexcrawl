type StoredChatProfile = {client: string; name: string; color: string};
type ChatBackup = object;

export function createChatRelay(options?: {
  now?: () => number;
  readProfiles?: (room: string) => StoredChatProfile[] | undefined;
  saveProfiles?: (room: string, profiles: StoredChatProfile[]) => void;
}): {
  now(): number;
  snapshot(room: string): ChatBackup | undefined;
  restore(room: string, backup: ChatBackup | undefined): void;
  clear(room: string): void;
  dispose(): void;
};
