const randomUUID = () => crypto.randomUUID();
function randomInt(max) {
  const byte = new Uint8Array(1);
  const ceiling = 256 - 256 % max;
  do crypto.getRandomValues(byte); while (byte[0] >= ceiling);
  return byte[0] % max;
}

const standardDice = new Set([4, 6, 8, 10, 12, 20, 100]);
export const chatRetentionMs = 120_000;
const capacity = 100;
export const chatPresenceMs = 120_000;
const renewWithinMs = 90_000;
export const isChatTab = value => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value ?? '');

export const chatColors = ['#9fcbff','#ffd080','#9be1bd','#f2a9ce','#d3c0ff','#ffae96'];
const playerToken = /^[a-f0-9-]{36}$/i;

export function parseChatDice(formula) {
  if (typeof formula !== 'string' || formula.length > 32) return null;
  const match = /^(\d{1,2})d(\d{1,3}|f)([+-]\d{1,2})?$/i.exec(formula.trim());
  if (!match) return null;
  const count = Number(match[1]);
  const sides = match[2].toLowerCase() === 'f' ? 'F' : Number(match[2]);
  if (count < 1 || count > 20 || (sides !== 'F' && !standardDice.has(sides))) return null;
  return {count, sides, modifier: Number(match[3] ?? 0)};
}

/** One in-memory coordinator. Use only in an environment that routes a room to the same instance. */
export function createChatRelay({now = Date.now, random = randomInt, epoch = randomUUID(), periodic = true} = {}) {
  const buffers = new Map();
  function bufferFor(room) {
    if (!buffers.has(room)) buffers.set(room, {generation:randomUUID(), sequence:0, events:[], guests:new Map()});
    return buffers.get(room);
  }

  function profile(room, role, token, update) {
    if (role === 'master') return update ? null : {role};
    if (!playerToken.test(token ?? '')) return null;
    const guests = bufferFor(room).guests;
    if (!guests.has(token)) {
      if (guests.size >= 100) return null;
      const number = guests.size + 1;
      guests.set(token, {role, number, name:'', color:chatColors[(number - 1) % chatColors.length]});
    }
    const current = guests.get(token);
    if (!update) return current;
    if (typeof update.name !== 'string' || update.name.trim().length > 32 || !chatColors.includes(update.color)) return null;
    const next = {...current, name:update.name.trim(), color:update.color};
    guests.set(token, next);
    return next;
  }

  function sweepBuffer(buffer, current) {
    const cutoff = current - chatRetentionMs;
    if (buffer.presence) {
      buffer.presence = buffer.presence.filter(connection => connection.until > current);
      if (!buffer.presence.some(connection => !connection.closed)) {
        buffer.events = [];
        return;
      }
    }
    buffer.events = buffer.events.filter(event => event.at > cutoff);
  }

  function sweep() {
    const current = now();
    for (const buffer of buffers.values()) sweepBuffer(buffer, current);
  }

  function presence(room, tab, authority, kind = 'traffic') {
    if (!isChatTab(tab)) return false;
    const leave = kind === 'leave';
    const buffer = bufferFor(room);
    const current = now();
    sweepBuffer(buffer, current);
    if (!buffer.presence) {
      buffer.presence = [];
      buffer.events = [];
    }
    const existing = buffer.presence.find(connection => connection.tab === tab);
    if (existing && (existing.authority !== authority || existing.closed && !leave)) return false;
    if (existing?.closed) return true;
    if (!existing && buffer.presence.length >= 500) return false;
    // A successful heartbeat confirms a full lease. Only ordinary chat traffic
    // is allowed to reuse a recent write.
    if (kind !== 'traffic' || !existing || existing.until - current <= renewWithinMs) {
      buffer.presence = buffer.presence.filter(connection => connection.tab !== tab);
      buffer.presence.push({tab, authority, until:current + chatPresenceMs, ...(leave && {closed:true})});
    }
    if (leave) sweepBuffer(buffer, current);
    return true;
  }

  function revokePresence(room, authority) {
    const buffer = buffers.get(room);
    if (!buffer?.presence) return;
    buffer.presence = buffer.presence.map(connection =>
      connection.authority === authority ? {...connection, closed:true} : connection);
    sweepBuffer(buffer, now());
  }

  function view(room, cursor, role = 'master') {
    sweep();
    const buffer = buffers.get(room);
    const latest = buffer?.sequence ?? 0;
    const token = `${epoch}:${buffer?.generation ?? '-'}:${latest}`;
    if (!cursor) return {cursor:token, events:[], gap:false};
    const [instance, generation, raw] = cursor.split(':');
    const seen = Number(raw);
    const emptyCursor = generation === '-' && seen === 0;
    if (instance !== epoch || !/^\d+$/.test(raw ?? '') || !Number.isSafeInteger(seen) ||
        seen > latest || (!emptyCursor && generation !== buffer?.generation)) {
      return {cursor:token, events:[], gap:true};
    }
    const events = buffer?.events ?? [];
    const first = events[0]?.sequence ?? latest + 1;
    return {cursor:token, events:events.filter(event => event.sequence > seen).map(({guest, ...event}) => role === 'player' && guest ? {...event, steps:guest} : event), gap:seen < first - 1};
  }

  function append(room, event) {
    const buffer = bufferFor(room);
    sweepBuffer(buffer, now());
    if (buffer.presence && !buffer.presence.some(connection => !connection.closed)) return null;
    const entry = {...event, at:now(), sequence:++buffer.sequence};
    buffer.events.push(entry);
    if (buffer.events.length > capacity) buffer.events.shift();
    return entry;
  }

  function accept(room, role, input, author) {
    sweep();
    if (!input || typeof input !== 'object') return null;
    let payload;
    if (input.kind === 'message' && typeof input.text === 'string') {
      const text = input.text.trim();
      if (!text || text.length > 1000) return null;
      payload = {kind:'message', text};
    } else if (input.kind === 'roll') {
      const dice = parseChatDice(input.formula);
      if (!dice) return null;
      const faces = Array.from({length:dice.count}, () => dice.sides === 'F'
        ? random(3) - 1 : random(dice.sides) + 1);
      const total = faces.reduce((sum, face) => sum + face, dice.modifier);
      payload = {kind:'roll', ...dice, faces, total};
    } else return null;
    return append(room, {...payload, role, ...(author && {author})});
  }

  const movement = (room, steps, guest) => append(room, {kind:'movement', role:'system', steps, guest});

  const cleanup = periodic ? setInterval(sweep, 1000) : undefined;
  cleanup?.unref?.();
  return {view, accept, profile, movement, presence, revokePresence,
    restore(room, buffer) { if (buffer) buffers.set(room, {...buffer, guests:new Map(buffer.guests)}); },
    snapshot(room) { sweep(); const buffer = buffers.get(room); return buffer && {...buffer, guests:[...buffer.guests]}; },
    dispose() { clearInterval(cleanup); buffers.clear(); }};
}
