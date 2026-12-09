import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const capacity = 100;

export const chatRetentionMs = 120_000;
export const chatColors = ['#9fcbff', '#ffd080', '#9be1bd', '#f2a9ce', '#d3c0ff', '#ffae96'];
export const isChatClient = value => typeof value === 'string' && uuid.test(value);

/** Chat lives in the master's browser. Only player profiles can persist through the optional callbacks.
 * `readProfiles(room)` and `saveProfiles(room, records)` use ordered `{client, name, color}` records.
 */
export function createChatRelay({now = Date.now, random, epoch = crypto.randomUUID(), periodic = true,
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
      buffer = {instance: epoch, generation: crypto.randomUUID(), version: 0, sequence: 0, events: [],
        guestSequence: 0, guestEvents: [], guests: loadProfiles(room), receipts: new Map()};
      buffers.set(room, buffer);
    }
    return buffer;
  }

  function sweepBuffer(buffer, current) {
    const cutoff = current - chatRetentionMs;
    buffer.events = buffer.events.filter(event => event.at > cutoff);
    buffer.guestEvents = buffer.guestEvents.filter(event => event.at > cutoff);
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
      pending ||= buffer.events.length > 0 || buffer.guestEvents.length > 0 || buffer.receipts.size > 0;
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
    const player = role === 'player';
    const latest = player ? buffer.guestSequence : buffer.sequence;
    const streamGeneration = player ? `${buffer.generation}-player` : buffer.generation;
    const feed = player ? buffer.guestEvents : buffer.events;
    const token = `${buffer.instance}:${streamGeneration}:${latest}`;

    const id = player && isChatClient(client) ? client.toLowerCase() : undefined;
    if (player && !buffer.guests.has(id)) return {cursor: token, events: [], gap: Boolean(cursor)};

    const [instance, generation, raw, extra] = typeof cursor === 'string' ? cursor.split(':') : [];
    const seen = Number(raw);
    const currentStream = instance === buffer.instance && generation === streamGeneration && extra === undefined &&
      /^\d+$/.test(raw ?? '') && Number.isSafeInteger(seen) && seen <= latest;
    const after = currentStream ? seen : 0;
    const first = feed[0]?.sequence ?? latest + 1;
    const events = feed.filter(event => event.sequence > after).map(({guestSteps, ...event}) =>
      player && event.kind === 'movement' ? {...event, steps: guestSteps} : event);
    return {cursor: token, events, gap: Boolean(cursor) && (!currentStream || after < first - 1)};
  }

  function append(buffer, event, current) {
    const entry = {...event, at: current, sequence: ++buffer.sequence};
    buffer.version++;
    buffer.events.push(entry);
    if (buffer.events.length > capacity) buffer.events.shift();
    // Private rolls do not advance the players' cursor or evict their history.
    if (event.visibility !== 'gm') {
      buffer.guestEvents.push({...entry, sequence: ++buffer.guestSequence});
      if (buffer.guestEvents.length > capacity) buffer.guestEvents.shift();
    }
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
    } else if (input.kind === 'roll' || input.kind === 'gm-roll') {
      const visibility = input.kind === 'gm-roll' ? 'gm' : 'public';
      const dice = parseChatDice(input.formula);
      if (!dice || (input.visibility !== undefined && input.visibility !== visibility)) return null;
      const result = rollChatDice(dice, random);
      const [group] = dice.groups;
      const legacy = dice.groups.length === 1 && group.sign === 1 && !group.keep
        ? {count: group.count, sides: group.sides, faces: result.groups[0].faces, modifier: dice.modifier}
        : undefined;
      payload = {kind: 'roll', visibility, ...result, ...legacy};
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
    if (buffer.events.length || buffer.guestEvents.length || buffer.receipts.size) scheduleCleanup();
  }

  function dispose() {
    buffers.clear();
    clearInterval(cleanup);
    cleanup = undefined;
  }

  return {view, accept, profile, movement, version, snapshot, restore, clear, dispose};
}
