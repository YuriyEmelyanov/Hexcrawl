import {crowManualFormula,crowManualResult} from '../vtt-preview/crow-manual-check.mjs';
import {parseChatDice, parseInlineChatDice, rollChatDice} from '../../src/vttDice.ts';
import {guestChatCapacity, guestChatRetentionMs, isGuestChatReplayAge} from '../../src/vttChatEvent.ts';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const capacity = guestChatCapacity;

export const chatRetentionMs = guestChatRetentionMs;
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
        guestSequence: 0, guestEvents: [], authorFeeds: new Map(), guests: loadProfiles(room), receipts: new Map()};
      buffers.set(room, buffer);
    }
    return buffer;
  }

  function sweepBuffer(buffer, current) {
    const cutoff = current - chatRetentionMs;
    buffer.events = buffer.events.filter(event => event.at > cutoff);
    buffer.guestEvents = buffer.guestEvents.filter(event => event.at > cutoff);
    for (const feed of buffer.authorFeeds.values()) feed.events = feed.events.filter(event => event.at > cutoff);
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
      pending ||= buffer.events.length > 0 || buffer.guestEvents.length > 0 || buffer.receipts.size > 0 ||
        Array.from(buffer.authorFeeds.values()).some(feed => feed.events.length > 0);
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
    const id = player && isChatClient(client) ? client.toLowerCase() : undefined;
    const authorFeed = buffer.authorFeeds.get(id);
    const latest = player ? authorFeed?.sequence ?? buffer.guestSequence : buffer.sequence;
    const streamGeneration = player ? `${buffer.generation}-player` : buffer.generation;
    const feed = player ? authorFeed?.events ?? buffer.guestEvents : buffer.events;
    const token = `${buffer.instance}:${streamGeneration}:${latest}`;

    if (player && !buffer.guests.has(id)) return {cursor: token, events: [], gap: Boolean(cursor)};

    const [instance, generation, raw, extra] = typeof cursor === 'string' ? cursor.split(':') : [];
    const seen = Number(raw);
    const currentStream = instance === buffer.instance && generation === streamGeneration && extra === undefined &&
      /^\d+$/.test(raw ?? '') && Number.isSafeInteger(seen) && seen <= latest;
    const after = currentStream ? seen : 0;
    const events = feed.filter(event => event.sequence > after).map(({guestSteps, ...event}) =>
      player && event.kind === 'movement' ? {...event, steps: guestSteps} : event);
    return {cursor: token, events, gap: Boolean(cursor) && (!currentStream || events.length < latest - after)};
  }

  function appendRecent(feed, entry) {
    feed.push(entry);
    if (feed.length <= capacity) return;
    // Delivery order stays sequential even if a replay was created earlier.
    let oldest = 0;
    for (let index = 1; index < feed.length; index++) {
      if (feed[index].at < feed[oldest].at) oldest = index;
    }
    feed.splice(oldest, 1);
  }

  function appendAuthorFeed(feed, entry) {
    appendRecent(feed.events, {...entry, sequence: ++feed.sequence});
  }

  function append(buffer, event, createdAt, privateAuthor) {
    const entry = {...event, at: createdAt, sequence: ++buffer.sequence};
    buffer.version++;
    appendRecent(buffer.events, entry);
    // Master-only activity cannot advance another player's feed or evict its history.
    if (event.visibility !== 'gm') {
      const guestEntry = {...entry, sequence: ++buffer.guestSequence};
      appendRecent(buffer.guestEvents, guestEntry);
      for (const feed of buffer.authorFeeds.values()) appendAuthorFeed(feed, guestEntry);
    } else if (privateAuthor) {
      let feed = buffer.authorFeeds.get(privateAuthor);
      if (!feed) {
        feed = {sequence: buffer.guestSequence, events: [...buffer.guestEvents]};
        buffer.authorFeeds.set(privateAuthor, feed);
      }
      appendAuthorFeed(feed, entry);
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

  function accept(room, role, input, author, client, {eventId, receivedAt} = {}) {
    if ((role !== 'master' && role !== 'player') || !isChatClient(client) || !isChatClient(input?.requestId)) return null;
    const queuedAge = input.queuedAgeMs;
    if (queuedAge !== undefined && (role !== 'player' || !isGuestChatReplayAge(queuedAge))) return null;
    const current = now();
    const queuedElapsed = queuedAge === undefined ? 0 : queuedAge + Math.max(0, current - (receivedAt ?? current));
    const createdAt = Math.min(current - queuedElapsed, (input.replayDeadline ?? Infinity) - chatRetentionMs);
    if (current - createdAt >= chatRetentionMs) return null;
    const buffer = bufferFor(room);
    sweepBuffer(buffer, current);
    const id = client.toLowerCase();
    const key = `${role}:${id}:${input.requestId.toLowerCase()}`;
    const receipt = buffer.receipts.get(key);
    if (receipt) return buffer.events.find(event => event.sequence === receipt.sequence) ?? {sequence: receipt.sequence};

    let payload;
    const privateAction = input.kind === 'gm-message' || input.kind === 'gm-roll';
    if (privateAction && role === 'player' && !buffer.guests.has(id)) return null;
    if ((input.kind === 'message' || input.kind === 'gm-message') && typeof input.text === 'string') {
      const text = input.text.trim();
      const visibility = privateAction ? 'gm' : 'public';
      if (!text || text.length > 1000 || (input.visibility !== undefined && input.visibility !== visibility)) return null;
      const rolls = parseInlineChatDice(text).map(({start, end, dice}) => ({start, end, ...rollChatDice(dice, random)}));
      payload = {kind: 'message', text, ...(rolls.length && {rolls}), ...(privateAction && {visibility})};
    } else if (input.kind === 'roll' || input.kind === 'gm-roll') {
      const visibility = input.kind === 'gm-roll' ? 'gm' : 'public';
      const dice = parseChatDice(input.formula);
      if (!dice || (input.crowTest!==undefined&&dice.formula!==crowManualFormula(input.crowTest)) || (input.visibility !== undefined && input.visibility !== visibility)) return null;
      const result = rollChatDice(dice, random);
      if(input.crowTest!==undefined)result.crowTest=crowManualResult(result,input.crowTest);
      const [group] = dice.groups;
      const legacy = dice.groups.length === 1 && group.sign === 1 && !group.keep
        ? {count: group.count, sides: group.sides, faces: result.groups[0].faces, modifier: dice.modifier}
        : undefined;
      payload = {kind: 'roll', visibility, ...result, ...legacy};
    } else return null;

    const event = append(buffer, {...payload, role, ...(eventId && {eventId}), ...(author && {author: {...author}})},
      createdAt,
      privateAction && role === 'player' ? id : undefined);
    buffer.receipts.set(key, {at: current, sequence: event.sequence});
    return event;
  }

  function referencePublication(room, {resultId, eventId, receivedAt}) {
    const current = now();
    if (!isChatClient(eventId) || !isChatClient(resultId) || !Number.isSafeInteger(receivedAt) ||
        receivedAt > current || current - receivedAt >= chatRetentionMs) return false;
    const buffer = bufferFor(room);
    sweepBuffer(buffer, current);
    const key = 'reference:' + eventId;
    if (buffer.receipts.has(key)) return true;
    const entry = append(buffer, {kind:'reference', role:'master', eventId, referenceResultId:resultId}, receivedAt);
    buffer.receipts.set(key, {at:current, sequence:entry.sequence});
    return true;
  }

  // A committed Classic use is already authoritative plain text. Never
  // pass it to the inline-roll parser, even when a hero is named "2d10".
  function classicItemAction(room,{id,announcement}){
    const current=now(),at=announcement?.at;
    if(!isChatClient(id)||!announcement||!Number.isSafeInteger(at)||
        at>current||current-at>=chatRetentionMs)return;
    const buffer=bufferFor(room);
    const key='classic-item:'+id;
    if(buffer.receipts.has(key))return;
    const event=append(buffer,{kind:'message',role:announcement.role,eventId:id,text:announcement.text,...(announcement.visibility==='gm'&&{visibility:'gm'})},at);
    buffer.receipts.set(key,{at:current,sequence:event.sequence});
  }

  function itemActivation(room, {id, at, visibility, activation, rolls,castPending}) {
    if(castPending||activation?.effect==='spell-pending')return;
    const current=now();
    if(!activation || at>current || current-at>=chatRetentionMs)return;
    const buffer=bufferFor(room);
    const key='crow-item:'+id;
    if(buffer.receipts.has(key))return;
    const event=append(buffer,{kind:'crow-item',role:activation.role,eventId:id,activation,itemRolls:rolls,...(visibility==='gm'&&{visibility})},at);
    buffer.receipts.set(key,{at:current,sequence:event.sequence});
  }

  function battleOpponentAction(room, {id, at, visibility, opponentAction, rolls}) {
    const current=now();
    if(!opponentAction||!["public","gm"].includes(visibility)||!Number.isSafeInteger(at)||at>current||current-at>=chatRetentionMs)return;
    const buffer=bufferFor(room);
    const key='battle-opponent:'+id;
    if(buffer.receipts.has(key))return;
    const event=append(buffer,{kind:'battle-opponent',role:opponentAction.role??'master',eventId:id,visibility,opponentAction,itemRolls:rolls},at);
    buffer.receipts.set(key,{at:current,sequence:event.sequence});
  }

  function crowRestEvent(room,{id,at,visibility,restEvent,rolls}){
    const current=now();
    if(!restEvent||!['gm','public'].includes(visibility)||!Number.isSafeInteger(at)||at>current||current-at>=chatRetentionMs)return;
    const buffer=bufferFor(room);
    const key='crow-rest:'+id;
    if(buffer.receipts.has(key))return;
    const event=append(buffer,{kind:'crow-rest',role:'system',eventId:id,visibility,restEvent,itemRolls:rolls},at);
    buffer.receipts.set(key,{at:current,sequence:event.sequence});
  }

  function movement(room, steps, guestSteps = [], eventId) {
    const buffer = bufferFor(room);
    const current = now();
    sweepBuffer(buffer, current);
    const key = isChatClient(eventId) ? 'movement:' + eventId : undefined;
    const receipt = key && buffer.receipts.get(key);
    if (receipt) return buffer.events.find(event => event.sequence === receipt.sequence);
    const event = append(buffer, {kind:'movement', role:'system', steps, guestSteps, ...(key && {eventId})}, current);
    if (key) buffer.receipts.set(key, {at:current, sequence:event.sequence});
    return event;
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
    buffer.authorFeeds ??= new Map();
    sweepBuffer(buffer, now());
    buffers.set(room, buffer);
    if (buffer.events.length || buffer.guestEvents.length || buffer.receipts.size || buffer.authorFeeds.size) scheduleCleanup();
  }

  function dispose() {
    buffers.clear();
    clearInterval(cleanup);
    cleanup = undefined;
  }

  return {now, view, accept, profile, movement, referencePublication, itemActivation, classicItemAction, battleOpponentAction, crowRestEvent, version, snapshot, restore, clear, dispose};
}
