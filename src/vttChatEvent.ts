export const guestChatRetentionMs = 120_000;
export const guestChatCapacity = 100;

export function isGuestChatReplayAge(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < guestChatRetentionMs;
}

// The same guest request can be seen through more than one host stream.
// Hash its identity so other recipients never receive the guest client ID.
export async function guestChatEventId(client: string, requestId: string): Promise<string> {
  const identity = `hexcrawl:chat-event:v1:${client.toLowerCase()}:${requestId.toLowerCase()}`;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}
