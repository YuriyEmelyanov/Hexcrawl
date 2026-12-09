export type HeroPlayer = {id: string; name: string; hasAccess: boolean};
export type HeroAssignments = Record<string, string | string[]>;
export type HeroAccessManagement = {
  kind: 'add-hero-player' | 'assign-hero' | 'set-hero-access';
  id: string;
  name?: string;
  playerId?: string | null;
  playerIds?: string[];
  digest?: string | null;
  accessRevision?: number;
};

const roomPath = /^\/play\/[\w-]{22}$/;
export const isHeroAccessToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function linkWithVttHeroAccess(playerUrl: string, token: string): string {
  const url = new URL(playerUrl);
  const fragment = new URLSearchParams(url.hash.slice(1));
  fragment.set('hero-access', token);
  url.hash = fragment.toString();
  return url.href;
}

export function readVttHeroInvitation(hash: string) {
  const fragment = new URLSearchParams(hash);
  const token = fragment.get('hero-access');
  fragment.delete('hero-access');
  return {token, remainingHash: fragment.toString()};
}

export async function newHeroAccess() {
  const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(token)));
  return {token, digest:hex(new Uint8Array(hash))};
}

export function heroAccessFile(path: string, token: string) {
  return {schema:'hexcrawl-hero-access', version:1, path, token};
}

export function readHeroAccessFile(value: unknown, path: string): string | null {
  if (!value || typeof value !== 'object' || !roomPath.test(path)) return null;
  const file = value as Record<string, unknown>;
  return file.schema === 'hexcrawl-hero-access' && file.version === 1 && file.path === path &&
    isHeroAccessToken(file.token) ? file.token : null;
}
