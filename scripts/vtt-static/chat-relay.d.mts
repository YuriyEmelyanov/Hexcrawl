type StoredChatProfile = {client: string; name: string; color: string};

export function createChatRelay(options?: {
  readProfiles?: (room: string) => StoredChatProfile[] | undefined;
  saveProfiles?: (room: string, profiles: StoredChatProfile[]) => void;
}): {
  clear(room: string): void;
  dispose(): void;
};
