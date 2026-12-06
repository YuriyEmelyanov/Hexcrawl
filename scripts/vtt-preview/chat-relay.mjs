import {randomInt, randomUUID} from 'node:crypto';

const standardDice = new Set([4, 6, 8, 10, 12, 20, 100]);
const ttl = 120_000;
const capacity = 100;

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
export function createChatRelay({now = Date.now, random = randomInt, epoch = randomUUID()} = {}) {
  const buffers = new Map();

  function sweep() {
    const cutoff = now() - ttl;
    for (const buffer of buffers.values()) {
      buffer.events = buffer.events.filter(event => event.at > cutoff);
    }
  }

  function view(room, cursor) {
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
    return {cursor:token, events:events.filter(event => event.sequence > seen), gap:seen < first - 1};
  }

  function accept(room, role, input) {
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
    const buffer = buffers.get(room) ?? {generation:randomUUID(), sequence:0, events:[]};
    const event = {...payload, role, at:now(), sequence:++buffer.sequence};
    buffer.events.push(event);
    if (buffer.events.length > capacity) buffer.events.shift();
    buffers.set(room, buffer);
    return event;
  }

  const cleanup = setInterval(sweep, 1000);
  cleanup.unref?.();
  return {view, accept, dispose() { clearInterval(cleanup); buffers.clear(); }};
}
