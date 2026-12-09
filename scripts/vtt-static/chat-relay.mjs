const standardDice = new Set([4, 6, 8, 10, 12, 20, 100]);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const capacity = 100;

export const chatRetentionMs = 120_000;
export const chatColors = ['#9fcbff', '#ffd080', '#9be1bd', '#f2a9ce', '#d3c0ff', '#ffae96'];
export const isChatClient = value => typeof value === 'string' && uuid.test(value);

function randomInt(max) {
  const byte = new Uint8Array(1);
  const ceiling = 256 - 256 % max;
  do crypto.getRandomValues(byte); while (byte[0] >= ceiling);
  return byte[0] % max;
}

export function parseChatDice(formula) {
  if (typeof formula !== 'string' || formula.length > 32) return null;
  const match = /^(\d{1,2})d(\d{1,3}|f)([+-]\d{1,2})?$/i.exec(formula.trim());
  if (!match) return null;
  const count = Number(match[1]);
  const sides = match[2].toLowerCase() === 'f' ? 'F' : Number(match[2]);
  if (count < 1 || count > 20 || (sides !== 'F' && !standardDice.has(sides))) return null;
  return {count, sides, modifier: Number(match[3] ?? 0)};
}

/** Chat lives in the master's browser. Only player profiles can persist through the optional callbacks.
 * `readProfiles(room)` and `saveProfiles(room, records)` use ordered `{client, name, color}` records.
 */
export function createChatRelay({now = Date.now, random = randomInt, epoch = crypto.randomUUID(), periodic = true,
    readProfiles, saveProfiles} = {}) {
  const buffers = new Map();
  let cleanup;

  function loadProfiles(room) {
    const guests = new Map();
    try {
      const records = readProfiles?.(room);
      if (!Array.isArray(records)) return guests;
      for (const record of records.slice(0, capacity)) {
        if (!isChatClient(record?.client) || typeof record.name !== 'string' || record.name.length > 32 ||
            !chatColors.includes(record.color)) continue;
        const client = record.client.toLowerCase();
        if (!guests.has(client)) guests.set(client, {role: 'player', number: guests.size + 1,
          name: record.name, color: record.color});
      }
    } catch { /* The active room still has profiles when storage is disabled. */ }
    return guests;
  }

  function persistProfiles(room, guests) {
    if (!saveProfiles) return;
    try {
      saveProfiles(room, Array.from(guests, ([client, {name, color}]) => ({client, name, color})));
    } catch { /* Keep the active profile in memory if storage is unavailable. */ }
  }

  function bufferFor(room) {
    let buffer = buffers.get(room);
    if (!buffer) {
      buffer = {instance: epoch, generation: crypto.randomUUID(), version: 0, sequence: 0, events: [], guests: loadProfiles(room),
        joinedAt: new Map(), receipts: new Map()};
      buffers.set(room, buffer);
    }
    return buffer;
  }

  function sweepBuffer(buffer, current) {
    const cutoff = current - chatRetentionMs;
    buffer.events = buffer.events.filter(event => event.at > cutoff);
    for (const [key, receipt] of buffer.receipts) {
      if (receipt.at > cutoff) break;
      buffer.receipts.delete(key);
    }
  }

  function sweep() {
    const current = now();
    let pending = false;
    for (const buffer of buffers.values()) {
      sweepBuffer(buffer, current);
      pending ||= buffer.events.length > 0 || buffer.receipts.size > 0;
    }
    if (!pending) {
      clearInterval(cleanup);
      cleanup = undefined;
    }
  }

  function profile(room, role, client, update) {
    if (role === 'master') return update === undefined ? {role} : null;
    if (role !== 'player' || !isChatClient(client)) return null;
    if (update !== undefined && (!update || typeof update.name !== 'string' ||
        update.name.trim().length > 32 || !chatColors.includes(update.color))) return null;

    const buffer = bufferFor(room);
    const guests = buffer.guests;
    const id = client.toLowerCase();
    let player = guests.get(id);
    if (!player) {
      if (guests.size >= capacity) return null;
      const number = guests.size + 1;
      player = {role, number, name: '', color: chatColors[(number - 1) % chatColors.length]};
      guests.set(id, player);
      buffer.version++;
      if (update === undefined) persistProfiles(room, guests);
    }
    if (update === undefined) return player;
    const next = {...player, name: update.name.trim(), color: update.color};
    guests.set(id, next);
    buffer.version++;
    persistProfiles(room, guests);
    return next;
  }

  function view(room, cursor, role = 'master', client) {
    const buffer = bufferFor(room);
    sweepBuffer(buffer, now());
    const latest = buffer.sequence;
    const token = `${buffer.instance}:${buffer.generation}:${latest}`;

    // An invite permits live participation. It does not grant retrospective access to the feed.
    const id = role === 'player' && isChatClient(client) ? client.toLowerCase() : undefined;
    if (role === 'player' && !buffer.guests.has(id)) return {cursor: token, events: [], gap: Boolean(cursor)};
    if (id && !buffer.joinedAt.has(id)) {
      buffer.joinedAt.set(id, latest);
      buffer.version++;
      return {cursor: token, events: [], gap: Boolean(cursor)};
    }
    if (!cursor) return {cursor: token, events: [], gap: false};

    const [instance, generation, raw, extra] = typeof cursor === 'string' ? cursor.split(':') : [];
    const seen = Number(raw);
    if (instance !== buffer.instance || generation !== buffer.generation || extra !== undefined ||
        !/^\d+$/.test(raw ?? '') || !Number.isSafeInteger(seen) || seen > latest) {
      return {cursor: token, events: [], gap: true};
    }
    const after = id ? Math.max(seen, buffer.joinedAt.get(id)) : seen;
    const first = buffer.events[0]?.sequence ?? latest + 1;
    const events = buffer.events.filter(event => event.sequence > after).map(({guestSteps, ...event}) =>
      role === 'player' && event.kind === 'movement' ? {...event, steps: guestSteps} : event);
    return {cursor: token, events, gap: after < first - 1};
  }

  function append(buffer, event, current) {
    const entry = {...event, at: current, sequence: ++buffer.sequence};
    buffer.version++;
    buffer.events.push(entry);
    if (buffer.events.length > capacity) buffer.events.shift();
    scheduleCleanup();
    return entry;
  }

  function scheduleCleanup() {
    if (periodic && cleanup === undefined) {
      cleanup = setInterval(sweep, 1000);
      cleanup?.unref?.();
    }
  }

  function accept(room, role, input, author, client) {
    if ((role !== 'master' && role !== 'player') || !isChatClient(client) || !isChatClient(input?.requestId)) return null;
    const buffer = bufferFor(room);
    const current = now();
    sweepBuffer(buffer, current);
    const key = `${role}:${client.toLowerCase()}:${input.requestId.toLowerCase()}`;
    const receipt = buffer.receipts.get(key);
    if (receipt) return buffer.events.find(event => event.sequence === receipt.sequence) ?? {sequence: receipt.sequence};

    let payload;
    if (input.kind === 'message' && typeof input.text === 'string') {
      const text = input.text.trim();
      if (!text || text.length > 1000) return null;
      payload = {kind: 'message', text};
    } else if (input.kind === 'roll') {
      const dice = parseChatDice(input.formula);
      if (!dice) return null;
      const faces = Array.from({length: dice.count}, () => dice.sides === 'F'
        ? random(3) - 1 : random(dice.sides) + 1);
      const total = faces.reduce((sum, face) => sum + face, dice.modifier);
      payload = {kind: 'roll', ...dice, faces, total};
    } else return null;

    const event = append(buffer, {...payload, role, ...(author && {author: {...author}})}, current);
    buffer.receipts.set(key, {at: current, sequence: event.sequence});
    return event;
  }

  function movement(room, steps, guestSteps = []) {
    const buffer = bufferFor(room);
    const current = now();
    sweepBuffer(buffer, current);
    return append(buffer, {kind: 'movement', role: 'system', steps, guestSteps}, current);
  }

  function clear(room) {
    buffers.delete(room);
    sweep();
  }

  function version(room) {
    return buffers.get(room)?.version;
  }

  function snapshot(room) {
    const buffer = buffers.get(room);
    if (!buffer) return undefined;
    sweepBuffer(buffer, now());
    return structuredClone(buffer);
  }

  function restore(room, backup) {
    if (!backup) return;
    const previous = buffers.get(room);
    if (previous?.generation === backup.generation && previous.version >= backup.version) return;
    const buffer = structuredClone(backup);
    sweepBuffer(buffer, now());
    buffers.set(room, buffer);
    if (buffer.events.length || buffer.receipts.size) scheduleCleanup();
  }

  function dispose() {
    buffers.clear();
    clearInterval(cleanup);
    cleanup = undefined;
  }

  return {view, accept, profile, movement, version, snapshot, restore, clear, dispose};
}
