import {overviewCanSeeWorld,overviewRelativePosition} from '../vtt-preview/connected-overview-room.mjs';
import {maxBattleBackupDocumentBytes} from '../vtt-preview/battle-image.mjs';
import {battleSceneAsset,isBattleSceneWrite,isGuestBattleSceneWrite,maxBattleUploadBytes,reconcileBattlePetRoster} from "../vtt-preview/battle-scene.mjs";
import {changeCrowLifecycle,isCrowLifecycle} from '../vtt-preview/crow-lifecycle.mjs';
import {crowCarriedInventory,retainCrowEquipment} from '../vtt-preview/inventory.mjs';
import {historyPage, historyPlaceSuggestions} from '../vtt-preview/game-history.mjs';
import {
  activeTravel, applyMasterBackup, canOpenRoom, candidateRoom, captureHistoryContext, chatMovement, confirmedMasterBackup, confirmedMasterView,
  confirmedRoomSnapshot, currentMasterDocument, editedRoom, exportCrowHero, guestTravelReplay, importedCrowHeroId, hydratePointDescriptions,
  initialiseRoomWidgets, isEditId, isEditRecovery, isRoomMapVersion, maxRoomActionBytes, needsPointDescriptions,
  nextRoom, projectHistoryContext, recoverMasterBackup, reopenedRoom, resolveRoomEdit, restoreRoom, roomLaunchLifetimeMs, roomMapVersion,
  roomHeroView, roomView, serialiseRoom, travelFrameView, withNotesRoomId
} from '../vtt-preview/room-model.mjs';
import {findHeroPlayer} from '../vtt-preview/hero-access.mjs';
import {travelResponse} from '../vtt-preview/room-playback.mjs';
import {movementHistoryPage, routeArchivePage} from '../vtt-preview/confirmed-route.mjs';
import {archivedRoll, rollHistoryPage} from '../vtt-preview/roll-history.mjs';
import {chatRetentionMs, createChatRelay, isChatClient} from './chat-relay.mjs';
import {nextPlaybackRevision} from '../vtt-preview/room.mjs';
import {applyReferenceAction, emptyReferenceLibrary, isReferenceAction, markReferencePublicationDelivered, referencePublicationText,
  ReferenceLibraryError} from './reference-library.mjs';
import {createLocalVttRoomStore} from './room-store.mjs';
import {guestChatEventId, isGuestChatReplayAge} from '../../src/vttChatEvent.ts';
import {parseInlineChatDice} from '../../src/vttDice.ts';
import {projectVttCalendar} from '../../src/vttCalendar.ts';

const playerPathPattern = /^\/play\/[\w-]{22}$/;
const maxWriteAttempts = 3;
const maxDocumentBytes = 16 * 1024 * 1024;
const maxChatActionBytes = 4096;
const guestChatKinds = new Set(['message', 'gm-message', 'roll', 'gm-roll']);
const encoder = new TextEncoder();
const token = size => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(size))))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const newPlayerPath = () => '/play/' + token(16);
const keyFrom = request => request.headers.get('authorization')?.match(/^Bearer ([\w-]{32})$/)?.[1];
const active = row => row && !row.deleted && row.activationExpiresAt === undefined;
const headers = {'cache-control': 'no-store'};
const answer = (status, data) => data === undefined ? new Response(null, {status, headers}) : Response.json(data, {status, headers});
const missing = revoked => answer(404, {error: 'Room unavailable', ...(revoked && {revoked:true})});
const changed = () => answer(409, {code: 'room-changed', error: 'Room changed'});

async function digestMap(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readJson(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) throw new TypeError('Missing body');
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new TypeError('Request too large');
      }
      text += decoder.decode(value, {stream:true});
    }
  } finally {
    reader.releaseLock();
  }
}

async function builtInPoiPaths() {
  const response = await fetch(new URL('./poi/v2/manifest.json', document.baseURI));
  if (!response.ok) throw new Error('Point-of-interest artwork is unavailable');
  const catalog = await response.json();
  const files = [catalog.fallback, ...Object.values(catalog.land), ...Object.values(catalog.water)].map(icon => icon.file);
  // Knave uses these two built-in symbols outside the generic export catalog.
  return new Set([...files, 'land/natural_place.svg', 'land/structure.svg'].map(file => '/poi/v2/' + file));
}

export function createLocalVttRoomService({makePlayerUrl, store = createLocalVttRoomStore(), poiPaths,
  chat = createChatRelay(), ownsChat = () => true, shareChatUpdate} = {}) {
  let cached;
  let artwork;
  const proposalAuthors = new Map();

  function getPoiPaths() {
    if (poiPaths) return poiPaths;
    artwork ??= builtInPoiPaths().catch(error => {
      artwork = undefined;
      throw error;
    });
    return artwork;
  }

  async function stored(row) {
    if (!active(row)) return null;
    if (cached?.writeId !== row.writeId) {
      const room = Promise.resolve(getPoiPaths()).then(paths => withNotesRoomId(restoreRoom(row.snapshot, paths), digestMap))
        .then(restored => needsPointDescriptions(restored) ? hydratePointDescriptions(restored) : restored)
        .catch(error => {
          if (cached?.room === room) cached = undefined;
          throw error;
        });
      cached = {writeId:row.writeId, room};
    }
    return cached.room;
  }

  async function isInviteRevoked(playerPath) {
    return playerPathPattern.test(playerPath) && Boolean(await store.revoked(await digestMap(playerPath)));
  }

  function playerView(room, playerId) {
    const view = roomView(room, false, undefined, playerId);
    return needsPointDescriptions(room, view, playerId)
      ? roomView(hydratePointDescriptions(room), false, undefined, playerId) : view;
  }

  async function masterView(room) {
    const view = roomView(room, true);
    if (room.playerPath && makePlayerUrl) view.playerUrl = await makePlayerUrl(room.playerPath, room.masterKey);
    return view;
  }

  async function createRoom(input, candidate, recovering) {
    if (!canOpenRoom(candidate)) return answer(400, {error: 'Select an existing hex'});
    const expiry = input.deferActivation === true ? Date.now() + roomLaunchLifetimeMs : undefined;
    const room = await withNotesRoomId({
      ...(recovering ? candidate : initialiseRoomWidgets(candidate)), masterKey: token(24), playerPath: newPlayerPath(),
      retiredPlayerKeys: [], activationExpiresAt: expiry
    }, digestMap);
    await store.create(serialiseRoom(room));
    return answer(200, {
      masterPath: '/master#' + room.masterKey, revision: room.state.revision, mapVersion: roomMapVersion(room),
      ...(expiry && {activationExpiresAt: expiry}), ...(recovering && {snapshot: confirmedRoomSnapshot(room)})
    });
  }

  async function resumeRoom(key, input, candidate) {
    if (!key) return missing();
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const row = await store.master(key);
      const room = await stored(row);
      if (!room) return row?.deleted ? answer(410,{code:'game-deleted'}) : missing();
      const masterPath = '/master#' + room.masterKey;
      if (Object.hasOwn(input, 'restoreBackup')) {
        const applied = await applyMasterBackup(room, input.restoreBackup, digestMap, await getPoiPaths());
        if (!applied.room) return answer(applied.status, {code:applied.code});
        if (await store.update(row, serialiseRoom(applied.room))) return answer(200, currentMasterDocument(applied.room));
        continue;
      }
      if (input.resolveEdit !== undefined) {
        const resolved = resolveRoomEdit(room, input.resolveEdit);
        if (!resolved) return changed();
        if (resolved.room !== room && !await store.update(row, serialiseRoom(resolved.room))) continue;
        return answer(200, {masterPath, applied: resolved.applied, view: await masterView(resolved.room)});
      }
      if (input.editRevision !== undefined) {
        if (input.editBase !== roomMapVersion(room)) return answer(409, {code:'map-changed', error:'Room map changed'});
        const edited = editedRoom(room, candidate, input.editRevision, input.editId);
        if (!edited) return changed();
        if (!await store.update(row, serialiseRoom(edited))) continue;
        return answer(200, {masterPath, view: await masterView(edited)});
      }
      const legacyMatch = room.mapDigest !== candidate.mapDigest &&
        room.mapDigest === await digestMap([candidate.state.mapMode, room.state.rotated, input.save.map]);
      if (room.mapDigest !== candidate.mapDigest && !legacyMatch) {
        return answer(409, {code:'different-map', error:'The room belongs to another map'});
      }
      if (input.verifyOnly === true) {
        return answer(200, {masterPath, snapshot: confirmedMasterView(room),
          artworkUpgradeNeeded: legacyMatch || candidate.crossingArtworkVersion > room.crossingArtworkVersion});
      }
      const reopened = reopenedRoom(room, candidate, legacyMatch);
      if (reopened === room || await store.update(row, serialiseRoom(reopened))) {
        return answer(200, {masterPath, revision:reopened.state.revision, mapVersion:roomMapVersion(reopened)});
      }
    }
    return changed();
  }

  async function openRoom(request, url, key) {
    if (request.method === 'HEAD') {
      const row = key && await store.header(key);
      return answer(active(row) ? 204 : row?.deleted ? 410 : row?.activationExpiresAt > Date.now() ? 202 : 404);
    }
    if (request.method === 'GET') {
      const room = key && await stored(await store.master(key));
      if (!room) return missing();
      if (url.searchParams.get('route-backup') === '1') {
        if (!room.authorSave || !room.state.position) return missing();
        return answer(200, {save:currentMasterDocument(room).save, snapshot:await confirmedMasterBackup(room, digestMap)});
      }
      return answer(200, url.searchParams.get('backup') === '1' ? await confirmedMasterBackup(room, digestMap)
        : url.searchParams.get('document') === '1' ? currentMasterDocument(room) : confirmedRoomSnapshot(room));
    }
    if (request.method === 'DELETE') {
      if (!key) return missing();
      // The ordinary DELETE still cancels only unactivated launches.
      // An explicit master deletion is revision-bound and atomic with room assets.
      if (url.searchParams.get('delete-game') === '1') {
        const raw = url.searchParams.get('revision');
        if (raw === null || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return answer(400,{code:'invalid-revision'});
        const row = await store.master(key);
        const room = await stored(row);
        if (!room) return missing();
        if (room.state.revision !== Number(raw)) return changed();
        // Keep only a non-revivable tombstone and hashed revoked invitations.
        // Neither the map nor the hero/battle/asset snapshot survives.
        const retiredPlayerKeys=[...new Set([...(room.retiredPlayerKeys??[]),
          ...(room.playerPath?[await digestMap(room.playerPath)]:[])])];
        if (!await store.update(row,{masterKey:key,deleted:true,retiredPlayerKeys})) return changed();
        proposalAuthors.delete(key);
        chat.clear(key);
        return answer(204);
      }
      const row = await store.header(key);
      if (row && !row.deleted && !active(row)) await store.update(row, null);
      return answer(204);
    }
    if (request.method !== 'POST') return missing();

    const recovering = url.searchParams.get('recover') === '1';
    const paths = await getPoiPaths();
    let input, candidate;
    try {
      const portableBackup=Boolean(key&&(recovering||
        url.searchParams.get('restore')==='1'&&active(await store.header(key))));
      input = await readJson(request, portableBackup ? maxBattleBackupDocumentBytes : maxDocumentBytes);
      if (!input || typeof input !== 'object') throw new TypeError('Invalid map');
      if (recovering) {
        if (!key || input.deferActivation !== true) return answer(400, {code:'invalid-backup'});
        candidate = await recoverMasterBackup(key, input, digestMap, paths);
      } else if (input.resolveEdit !== undefined) {
        if (!isEditRecovery(input.resolveEdit)) return answer(400, {error:'Invalid edit recovery'});
      } else if (!Object.hasOwn(input, 'restoreBackup')) {
        if (input.editRevision !== undefined && (!Number.isSafeInteger(input.editRevision) || input.resume !== true ||
            input.verifyOnly === true || !isEditId(input.editId) || !isRoomMapVersion(input.editBase))) {
          return answer(400, {error:'Invalid map revision'});
        }
        if (input.verifyOnly === true && input.resume !== true) return answer(400, {error:'A room is required'});
        candidate = candidateRoom(input, paths);
        candidate.mapDigest = await digestMap([candidate.state.mapMode, input.save.map]);
      }
    } catch {
      return answer(400, recovering ? {code:'invalid-backup'} : {error:'Invalid map'});
    }
    request.signal.throwIfAborted();
    if (recovering && active(await store.header(key))) return answer(200, {roomExists:true});
    request.signal.throwIfAborted();
    if (!recovering && (input.resume === true || input.resolveEdit !== undefined || Object.hasOwn(input, 'restoreBackup'))) {
      return resumeRoom(key, input, candidate);
    }
    return createRoom(input, candidate, recovering);
  }

  async function activateRoom(request, key) {
    if (request.method !== 'POST' || !key) return missing();
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const row = await store.master(key);
      if (active(row)) return answer(204);
      if (!row || row.deleted || row.activationExpiresAt <= Date.now()) return missing();
      request.signal.throwIfAborted();
      if (await store.update(row, {...row.snapshot, activationExpiresAt: undefined})) return answer(204);
    }
    return changed();
  }

  function playTravel(playerPath, {routeId, frames}, heroAccessToken) {
    const latest = async () => {
      const room = await stored(await store.guest(playerPath));
      const travel = room && activeTravel(room);
      if (!travel || (travel.revision !== routeId && !travel.previousRevisions?.some(entry => entry.revision === routeId))) return null;
      return {room, travel, revision: room.state.revision};
    };
    const project = async (frame, final, {room, travel, revision}) => {
      const player = await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
      if (final && travel.revision === routeId) return playerView(room, player?.id);
      const current = travel.revision === routeId;
      const projectedRevision = current ? revision : travel.previousRevisions.find(entry => entry.revision === routeId).throughRevision;
      const projected = travelFrameView(frame, current, room, projectedRevision);
      return projected && playerView(projected, player?.id);
    };
    return travelResponse(frames, project, latest);
  }

  async function roomChat(request, url, lookup, key, playerPath) {
    const receivedAt = request.method === 'POST' ? chat.now() : undefined;
    const client = request.headers.get('x-vtt-chat-client');
    if (!isChatClient(client)) return answer(400, {error:'Invalid chat client'});
    const role = key ? 'master' : 'player';
    const room = await stored(await lookup());
    if (!room) return missing(!key && await isInviteRevoked(playerPath));
    const roomKey = room.masterKey;
    if (request.signal.aborted || !ownsChat(roomKey)) return answer(503, {error:'Chat unavailable'});
    if (request.method === 'GET') {
      const after = url.searchParams.get('after');
      if (after && after.length > 128) return answer(400, {error:'Invalid chat cursor'});
      const version = chat.version(roomKey);
      // Rehydrate recent committed item actions when the relay moved or restarted.
      const cutoff=chat.now()-chatRetentionMs;
      for(const entry of (room.rollHistory??[]).filter(row=>!row.castPending&&(row.activation||row.opponentAction||row.restEvent)&&row.at>cutoff).sort((a,b)=>a.at-b.at)) {
        if(entry.restEvent)chat.crowRestEvent(roomKey,entry);
        else if(entry.opponentAction)chat.battleOpponentAction(roomKey,entry);
        else chat.itemActivation(roomKey,entry);
      }
      for(const row of (room.inventory?.receipts??[]).filter(row=>row.announcement?.at>cutoff).sort((a,b)=>a.announcement.at-b.announcement.at))
        chat.classicItemAction(roomKey,row);
      const profile = chat.profile(roomKey, role, client);
      if (!profile) return answer(409, {error:'Chat profile unavailable'});
      const proposal = proposalAuthors.get(roomKey);
      const proposalAuthor = proposal && room.state.proposal !== null && proposal.revision === room.state.proposalRevision
        ? proposal.profile : undefined;
      const result = chat.view(roomKey, after, role, client);
      if (result.events.some(event => event.kind === 'reference')) {
        // The event may have arrived after the first room read. Project from the
        // current room so a cached publication never carries a stale grant.
        const current = await stored(await lookup());
        if (!current) return missing(!key && await isInviteRevoked(playerPath));
        const library = current.referenceLibrary;
        const references = new Map(library?.results.map(result => [result.id, result]));
        result.events = result.events.map(({referenceResultId, ...event}) => {
          if (event.kind !== 'reference') return event;
          const reference = references.get(referenceResultId);
          if (!reference?.publication) return {...event, referenceLabel:'card-unavailable'};
          const projected = referencePublicationText(library, reference);
          const referenceLabel = reference.rowId === null ? 'no-row' :
            projected === 'Карточка недоступна' && reference.rowText !== projected ? 'card-unavailable' : undefined;
          return {...event, faces:reference.faces, ...(referenceLabel ? {referenceLabel} : {text:projected})};
        });
      }
      if (version !== chat.version(roomKey)) shareChatSnapshot(roomKey);
      return answer(200, {...result, profile, proposalAuthor, movementHistoryRevision:room.state.revision,
        calendarDisplay:projectVttCalendar(room.calendar),
        ...(role === 'player' && {guestChatClock:chat.now()})});
    }

    let action;
    try {
      action = await readJson(request, maxChatActionBytes);
    } catch {
      return answer(400, {error:'Invalid chat action'});
    }
    if (!action || !isChatClient(action.requestId)) return answer(400, {error:'Invalid chat action'});
    if (action.kind === 'guest-chat-replay') {
      const {action:queued, requestId, queuedAgeMs, replayDeadline} = action;
      if (role !== 'player' || !guestChatKinds.has(queued?.kind) || !isGuestChatReplayAge(queuedAgeMs) ||
          !Number.isSafeInteger(replayDeadline)) {
        return answer(400, {error:'Invalid queued chat action'});
      }
      action = {...queued, requestId, queuedAgeMs, replayDeadline};
    } else if (Object.hasOwn(action, 'queuedAgeMs') || Object.hasOwn(action, 'replayDeadline')) {
      return answer(400, {error:'Invalid chat action'});
    }
    const directRoll = action.kind === 'roll' || action.kind === 'gm-roll';
    if(action.crowTest!==undefined&&(!directRoll||room.state.mapMode!=='crows'))return answer(400,{error:'Invalid Crows test'});
    const recordsRoll = directRoll || ((action.kind === 'message' || action.kind === 'gm-message') &&
      typeof action.text === 'string' && parseInlineChatDice(action.text.trim()).length > 0);
    let eventId;
    if (role === 'player' && guestChatKinds.has(action.kind)) {
      eventId = await guestChatEventId(client, action.requestId);
      const currentRoom = await store.header(roomKey);
      if (!active(currentRoom) || currentRoom.playerPath !== playerPath) return missing(await isInviteRevoked(playerPath));
    }
    if (recordsRoll && !eventId) eventId = await digestMap(['master-roll',client.toLowerCase(),action.requestId.toLowerCase()]);
    const recorded = recordsRoll && room.rollHistory?.find(row => row.id === eventId);
    if (recorded) return answer(200, {ok:true,eventId,...(directRoll && {roll:recorded.rolls[0]})});
    if (request.signal.aborted || !ownsChat(roomKey)) return answer(503, {error:'Chat unavailable'});
    const profile = chat.profile(roomKey, role, client);
    if (!profile) return answer(409, {error:'Chat profile unavailable'});
    const accepted = action.kind === 'profile'
      ? role === 'player' && chat.profile(roomKey, role, client, action)
      : chat.accept(roomKey, role, action, profile, client, {eventId, receivedAt});
    if (!accepted) return answer(400, {error:'Invalid chat action'});
    shareChatSnapshot(roomKey);
    if (recordsRoll) {
      const audience = role === 'player' && accepted.visibility === 'gm'
        ? await rollHistoryAudience(client, await findHeroPlayer(room.heroAccess,request.headers.get('x-vtt-hero-access'),digestMap))
        : undefined;
      const result = archivedRoll(accepted,eventId,audience,
        captureHistoryContext(room,accepted.author ?? {role}, [room.state.position].filter(Boolean)));
      if (!result || !await persistChatRoll(roomKey,result,key ? undefined : playerPath)) {
        return answer(503, {error:'Roll history was not saved'});
      }
    }
    const roll = accepted.kind === 'roll' && {formula:accepted.formula, groups:accepted.groups, total:accepted.total,...(accepted.crowTest&&{crowTest:accepted.crowTest})};
    return answer(200, {ok:true, ...(eventId && {eventId}), ...(roll && {roll})});
  }

  async function rollHistoryAudience(client, player) {
    // The device identity is preserved for existing rows. A verified player
    // can regain access after restore without retaining their old credential.
    const author = await digestMap(['roll-history-author',client.toLowerCase()]);
    const verifiedAuthor = player && await digestMap(['roll-history-player',player.id]);
    return {author, ...(verifiedAuthor && {verifiedAuthor})};
  }

  async function persistChatRoll(roomKey, result, playerPath) {
    try {
      for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
        const row = await store.master(roomKey);
        const room = await stored(row);
        if (!room || (playerPath && room.playerPath !== playerPath)) return false;
        if (room.rollHistory?.some(entry => entry.id === result.id)) return true;
        const next = {...room,rollHistory:[...(room.rollHistory ?? []),result]};
        if (await store.update(row,serialiseRoom(next))) return true;
      }
    } catch { /* The chat can still display the accepted outcome. */ }
    return false;
  }

  function recordProposal(roomKey, next, action, master) {
    if (next.state.proposal === null) proposalAuthors.delete(roomKey);
    if (action.kind === 'propose' || action.kind === 'propose-route') {
      const profile = master ? chat.profile(roomKey, 'master') : isChatClient(action.chatClient)
        ? chat.profile(roomKey, 'player', action.chatClient) : undefined;
      if (profile) proposalAuthors.set(roomKey, {revision:next.state.proposalRevision, profile});
      else proposalAuthors.delete(roomKey);
    }
  }

  function shareChatSnapshot(roomKey) {
    if (!shareChatUpdate || !ownsChat(roomKey)) return;
    shareChatUpdate(roomKey, {kind:'chat-snapshot', backup:chat.snapshot(roomKey), proposal:proposalAuthors.get(roomKey)});
  }

  async function deliverReferencePublication(roomKey, {resultId, eventId}) {
    if (!ownsChat(roomKey) || !isChatClient(resultId) || !isChatClient(eventId)) return;
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const row = await store.master(roomKey);
      const room = await stored(row);
      const result = room?.referenceLibrary?.results.find(result => result.id === resultId);
      const publication = result?.publication;
      if (!ownsChat(roomKey) || !publication || publication.eventId !== eventId || publication.delivered) return;
      if (chat.now() - publication.receivedAt < chatRetentionMs) {
        if (!chat.referencePublication(roomKey, {resultId, eventId, receivedAt:publication.receivedAt})) return;
        shareChatSnapshot(roomKey);
      }
      const referenceLibrary = markReferencePublicationDelivered(room.referenceLibrary, resultId, eventId);
      if (await store.update(row, serialiseRoom({...room, referenceLibrary}))) return;
    }
  }

  async function recordReferencePublication(roomKey, result) {
    if (!result?.publication || result.publication.delivered) return;
    const update = {kind:'reference-publication', resultId:result.id, eventId:result.publication.eventId};
    try {
      if (ownsChat(roomKey)) await deliverReferencePublication(roomKey, update);
      else shareChatUpdate?.(roomKey, update);
    } catch {
      // The room write has committed. A retry in the chat window can finish delivery.
    }
  }

  // A restored relay may have no chat feed yet. Replay the committed rest
  // timeline before publishing a continuation, including earlier steps from
  // the paused rest. Relay receipts deduplicate live events and retries;
  // the ordinary retention window bounds replay, including remote handoff.
  function replayRestTimeline(roomKey, room) {
    const cutoff = chat.now() - chatRetentionMs;
    const version = chat.version(roomKey);
    for (const entry of room.rollHistory ?? []) {
      if (entry.restEvent && entry.at > cutoff) chat.crowRestEvent(roomKey, entry);
    }
    if (version !== chat.version(roomKey)) shareChatSnapshot(roomKey);
  }

  function receiveChatUpdate(roomKey, update) {
    if (!update) return;
    if (update.kind === 'chat-snapshot') {
      if (ownsChat(roomKey)) return;
      chat.restore(roomKey, update.backup);
      if (update.proposal) proposalAuthors.set(roomKey, update.proposal);
      else proposalAuthors.delete(roomKey);
      return;
    }
    if (!ownsChat(roomKey)) return;
    if (update.kind === 'crow-rest') {
      // A follower sends only a notification, not individual rows, which
      // could arrive out of order. Load the latest committed history from
      // the shared room store. Every notification is independently safe,
      // including duplicate or delayed notifications on relay handoff.
      return Promise.resolve(store.master(roomKey)).then(stored).then(room => {
        if (room && ownsChat(roomKey)) replayRestTimeline(roomKey, room);
      }).catch(() => { /* Next read rehydrates committed history. */ });
    }
    if (update.kind === 'battle-opponent') {
      chat.battleOpponentAction(roomKey, update.entry);
      shareChatSnapshot(roomKey);
      return;
    }
    if (update.kind === 'reference-publication') {
      void deliverReferencePublication(roomKey, update).catch(() => {});
      return;
    }
    if (update.kind === 'chat-snapshot-request') {
      shareChatSnapshot(roomKey);
    }
    if (update.kind === 'movement' && Array.isArray(update.steps?.master) && Array.isArray(update.steps.guest)) {
      chat.movement(roomKey, update.steps.master, update.steps.guest, update.eventId);
      shareChatSnapshot(roomKey);
    }
    if (update.kind === 'proposal' && Number.isSafeInteger(update.revision) &&
      update.revision > (proposalAuthors.get(roomKey)?.revision ?? -1)) {
      proposalAuthors.set(roomKey, {revision:update.revision, profile:chat.profile(roomKey, 'master')});
      shareChatSnapshot(roomKey);
    }
  }

  function recordChatAction(room, next, action, master) {
    const roomKey = room.masterKey;
    const local = ownsChat(roomKey);
    if (local) {
      const previous = proposalAuthors.get(roomKey);
      recordProposal(roomKey, next, action, master);
      if (action.kind !== 'confirm' && previous !== proposalAuthors.get(roomKey)) shareChatSnapshot(roomKey);
    }
    else if (master && (action.kind === 'propose' || action.kind === 'propose-route')) {
      shareChatUpdate?.(roomKey, {kind:'proposal', revision:next.state.proposalRevision});
    }
    if(local&&action.kind==='classic-use-item'){
      const row=next.inventory?.receipts.find(row=>row.id===action.requestId);
      if(row?.announcement) {
        try {
          chat.classicItemAction(roomKey,row);
          shareChatSnapshot(roomKey);
        } catch { /* The committed plain message is replayed on next chat read. */ }
      }
    }
    if (action.kind === 'battle-opponent-action'||action.kind==='crow-combat-action'||action.kind==='crow-play-reference') {
      const row=next.rollHistory?.at(-1);
      if(row?.opponentAction)try {
        const {id,at,visibility,opponentAction,rolls}=row;
        const update={kind:'battle-opponent',entry:{id,at,visibility,opponentAction,rolls}};
        if(local)receiveChatUpdate(roomKey,update);
        else shareChatUpdate?.(roomKey,update);
      } catch { /* Replay from committed history on next chat read. */ }
    }
    // A single rest command may commit start, multiple rolls, and finish.
    // A continuation after F5 must restore earlier committed rest events
    // before appending its newly committed ones, not only on a chat GET.
    if (next.rollHistory !== room.rollHistory) {
      const previous = new Set((room.rollHistory ?? []).map(row => row.id));
      if ((next.rollHistory ?? []).some(row => row.restEvent && !previous.has(row.id))) try {
        if (local) replayRestTimeline(roomKey, next);
        else shareChatUpdate?.(roomKey, {kind:'crow-rest'});
      } catch { /* Replay committed history on next chat read. */ }
    }
    if (action.kind === 'confirm') {
      // The room write has committed. Chat delivery must not change its result.
      try {
        const update = {kind:'movement', steps:chatMovement(room, next),
          eventId:next.routeJournal.active.turns.at(-1).id};
        if (local) receiveChatUpdate(roomKey, update);
        else shareChatUpdate?.(roomKey, update);
      } catch {
        // A missing artwork record or a closed host tab cannot invalidate a move.
      }
    }
  }

  async function referenceState(request, key) {
    if (!key || request.method !== 'POST') return missing();
    let action;
    try {
      action = await readJson(request, maxDocumentBytes);
      if (!isReferenceAction(action) ||
          (action.kind === 'reference-roll' && !isChatClient(action.requestId)) ||
          (action.kind === 'reference-publish' && !isChatClient(action.resultId))) {
        return answer(400, {error:'Invalid reference action'});
      }
    } catch {
      return answer(400, {error:'Invalid reference action'});
    }
    // Import appends remapped definitions to the current library. Unrelated
    // room changes, such as a guest joining, do not invalidate that merge.
    const usesLatestRoom = ['reference-import', 'reference-roll', 'reference-publish'].includes(action.kind);
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const row = await store.master(key);
      const room = await stored(row);
      if (!room) return missing();
      if (!usesLatestRoom && action.revision !== room.state.revision) return changed();
      const library = room.referenceLibrary ?? emptyReferenceLibrary();
      let applied;
      try {
        const historyContext = action.kind === 'reference-roll'
          ? captureHistoryContext(room,{role:'master'},[room.state.position].filter(Boolean))
          : undefined;
        applied = applyReferenceAction(library, action, {now:()=>chat.now(),historyContext});
      } catch (error) {
        if (!(error instanceof ReferenceLibraryError)) throw error;
        return answer(error.code === 'card-version' || error.code === 'table-version' ? 409 : 400,
          {code:error.code, error:error.message, ...(error.rowIds && {rowIds:error.rowIds})});
      }
      const placeReferences = action.kind === 'reference-delete-card' && room.placeReferences
        ? Object.fromEntries(Object.entries(room.placeReferences).filter(([,id]) => id !== action.cardId))
        : room.placeReferences;
      const next = applied.library === library ? room :
        {...room, referenceLibrary:applied.library, placeReferences,
          ...(room.state.mapMode === 'crows' && room.heroCards &&
            {heroCards:retainCrowEquipment(room.heroCards,crowCarriedInventory(room.inventory,room.roster),applied.library)}),
          state:nextPlaybackRevision(room.state)};
      if (next !== room && !await store.update(row, serialiseRoom(next))) continue;
      await recordReferencePublication(room.masterKey, applied.result);
      const current = applied.result?.publication ? await stored(await store.master(key)) : undefined;
      return answer(200, {ok:true, view:await masterView(current ?? next)});
    }
    return changed();
  }

  async function roomState(request, url, key, playerPath) {
    if (!key && !playerPathPattern.test(playerPath ?? '')) return missing();
    if (!['GET', 'POST'].includes(request.method)) return answer(405, {error:'Method unavailable'});
    const lookup = key ? () => store.master(key) : () => store.guest(playerPath);
    const mode = url.searchParams.get('view');
    if (mode === 'chat') return roomChat(request, url, lookup, key, playerPath);
    if (mode === 'reference') return referenceState(request, key);
    if (mode === 'game-history') {
      if (request.method !== 'GET') return missing();
      const client = request.headers.get('x-vtt-chat-client');
      const before = url.searchParams.get('after');
      const kind = url.searchParams.get('kind') ?? 'all';
      const field = url.searchParams.get('field') ?? 'place';
      const query = url.searchParams.get('query') ?? '';
      const until = url.searchParams.get('until');
      if (until !== null && !/^\d{1,16}$/.test(until)) return answer(400, {error:'Invalid history boundary'});
      const requestedLanguage = url.searchParams.get('lang');
      const language = requestedLanguage === 'ru' || requestedLanguage === 'en' ? requestedLanguage : undefined;
      if ((!key && !isChatClient(client)) || (before !== null && !isChatClient(before) && !/^[a-f0-9]{64}$/.test(before)) ||
          !['all','roll','movement'].includes(kind) || !['date','place','actor','any'].includes(field) || query.length > 120) {
        return answer(400, {error:'Invalid history request'});
      }
      const room = await stored(await lookup());
      if (!room) return missing(!key && await isInviteRevoked(playerPath));
      const identity = key ? undefined : await findHeroPlayer(room.heroAccess,request.headers.get('x-vtt-hero-access'),digestMap);
      const audience = key ? undefined : await rollHistoryAudience(client,identity);
      const canSee = ({q,r}) => {
        const hex = `${q},${r}`;
        return room.overview?overviewCanSeeWorld(room,{q,r}):room.cells.has(hex) && room.visibilityOverrides?.['hex:' + hex] !== 'hide';
      };
      const rows = [];
      if (kind !== 'roll') {
        const movement = movementHistoryPage(room.routeJournal,null,key ? undefined : canSee,Infinity,true).rows;
        for (const row of movement) rows.push({...row,...(!key&&room.overview&&{steps:row.steps.map(s=>({...s,from:overviewRelativePosition(room,s.from),to:overviewRelativePosition(room,s.to)}))}),kind:'movement'});
      }
      if (kind !== 'movement') {
        const rolls = rollHistoryPage(room.rollHistory,null,Boolean(key),audience,Infinity,true).rows;
        for (const row of rolls) rows.push({...row,kind:'roll'});
        const library = room.referenceLibrary;
        for (const result of library?.results ?? []) {
          const published = result.visibility === 'public' && Boolean(result.publication);
          if (!key && !published) continue;
          // The live feed receives the publication, possibly much later than the draw.
          // Keep the original draw time for ordering and explicit searches.
          if (until !== null && published && result.publication.receivedAt >= Number(until)) continue;
          const table = library.tables.find(table => table.id === result.tableId && table.version === result.tableVersion);
          const sides = result.history?.sides ?? table?.sides;
          const text = key ? result.text : referencePublicationText(library,result);
          const fallback = result.rowId === null ? 'missing-row'
            : text === 'Карточка недоступна' && result.rowText !== text ? 'card-unavailable' : undefined;
          rows.push({
            id:result.id, kind:'roll', at:result.history?.at ?? result.publication?.receivedAt ?? null,
            visibility:published ? 'public' : 'gm', context:result.history?.context ?? {actor:{role:'master'}},
            reference:{
              faces:result.faces,
              formula:sides?.length ? sides.map(sides => '1d' + sides).join('+') : '',
              ...(fallback ? {fallback} : {text})
            }
          });
        }
      }
      const projected = rows.map(({context,...row}) => ({...row,
        ...projectHistoryContext(room,context,Boolean(key),identity?.id,canSee,language)}));
      // A scrolled live feed already contains events from this instant onward.
      const older = until === null ? projected : projected.filter(row=>row.at == null || row.at < Number(until));
      const page = historyPage(older,before,kind,field,query);
      if (language && before === null && field === 'place') {
        const recent = query.trim() ? historyPage(projected,null,kind,field,'').rows : page.rows;
        return answer(200, {...page,placeSuggestions:historyPlaceSuggestions(recent)});
      }
      return answer(200,page);
    }
    if (mode === 'movement-history') {
      if (request.method !== 'GET') return missing();
      const before = url.searchParams.get('after');
      if (before !== null && !isChatClient(before)) return answer(400, {error:'Invalid history cursor'});
      const room = await stored(await lookup());
      if (!room) return missing(!key && await isInviteRevoked(playerPath));
      const canSee = key ? undefined : ({q,r}) => {
        const hex = `${q},${r}`;
        return room.overview?overviewCanSeeWorld(room,{q,r}):room.cells.has(hex) && room.visibilityOverrides?.['hex:' + hex] !== 'hide';
      };
      const page=movementHistoryPage(room.routeJournal,before,canSee);
      return answer(200,!key&&room.overview?{...page,rows:page.rows.map(row=>({...row,steps:row.steps.map(s=>({...s,from:overviewRelativePosition(room,s.from),to:overviewRelativePosition(room,s.to)}))}))}:page);
    }
    if (mode === 'roll-history') {
      if (request.method !== 'GET') return missing();
      const client = request.headers.get('x-vtt-chat-client');
      const before = url.searchParams.get('after');
      if ((!key && !isChatClient(client)) || (before !== null && !/^[a-f0-9]{64}$/.test(before))) {
        return answer(400, {error:'Invalid history request'});
      }
      const room = await stored(await lookup());
      if (!room) return missing(!key && await isInviteRevoked(playerPath));
      const identity = key ? undefined : await findHeroPlayer(room.heroAccess,request.headers.get('x-vtt-hero-access'),digestMap);
      const audience = key ? undefined : await rollHistoryAudience(client,identity);
      return answer(200, rollHistoryPage(room.rollHistory,before,Boolean(key),audience));
    }
    if (mode === 'route-archive') {
      if (!key || request.method !== 'GET') return missing();
      const offset = Number(url.searchParams.get('offset') ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return answer(400, {error:'Invalid archive page'});
      const room = await stored(await lookup());
      const page = room && routeArchivePage(room.routeJournal, url.searchParams.get('expedition'), offset, 10, url.searchParams.get('includeActive')==='1');
      return page ? answer(200, page) : missing();
    }
    const checkingHeroes = !key && mode === 'heroes';
    const checkingBattle = mode === 'battle-scene';
    const uploadingBattle = mode === 'battle-scene-upload';
    if (mode === 'battle-scene-asset') {
      if (request.method !== 'GET') return missing();
      const room=await stored(await lookup());
      const asset=room&&battleSceneAsset(room,Boolean(key),url.searchParams.get('asset'));
      return asset?new Response(asset.bytes,{headers:{'content-type':asset.mime,'cache-control':'private, no-store','x-content-type-options':'nosniff'}}):missing();
    }
    if (uploadingBattle && (!key || request.method !== 'POST' || !await stored(await lookup()))) return missing();
    const heroAccessToken = !key ? request.headers.get('x-vtt-hero-access') : undefined;
    const view = async room => {
      if (checkingHeroes) return roomHeroView(room, heroAccessToken, digestMap, true);
      if (key && mode !== 'player') return masterView(room);
      const player = await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
      return playerView(room, player?.id);
    };
    if (mode === 'crow-portable' && key && request.method === 'GET') {
      const room=await stored(await lookup());
      const bundle=room&&await exportCrowHero(room,url.searchParams.get('hero'),true,undefined,digestMap);
      return bundle?answer(200,bundle):missing();
    }
    let action;
    if (request.method === 'POST') {
      try {
        action = await readJson(request, uploadingBattle ? maxBattleUploadBytes : maxRoomActionBytes);
        if (!action || typeof action !== 'object') throw new TypeError('Invalid action');
      } catch {
        return answer(400, {error:'Invalid action'});
      }
    }
    if (action && (uploadingBattle ? action.kind!=='battle-create'
      : isBattleSceneWrite(action.kind) ? !checkingBattle || action.kind==='battle-create' || (!key && !isGuestBattleSceneWrite(action.kind))
      : checkingBattle)) return missing();
    if(action?.kind==='export-crow-hero'){
      if(!checkingHeroes||!heroAccessToken||Object.keys(action).some(k=>!['kind','id'].includes(k)))return missing();
      const room=await stored(await lookup());
      const bundle=room&&await exportCrowHero(room,action.id,false,heroAccessToken,digestMap);
      return bundle?answer(200,bundle):missing();
    }
    const result=async room=>({ok:true,view:await view(room),
      ...(action.kind==='import-crow-hero'&&{importedHeroId:importedCrowHeroId(room,action.requestId)})});
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const row = await lookup();
      const room = await stored(row);
      if (!room) return missing(!key && await isInviteRevoked(playerPath));
      if (!action) {
        const after = !key && !checkingHeroes && !checkingBattle && request.headers.get('x-vtt-travel-after');
        if (after === String(room.state.revision)) return answer(304);
        const replay = guestTravelReplay(room, after);
        return replay ? playTravel(playerPath, replay, heroAccessToken) : answer(200, await view(room));
      }
      const proposal = action.kind === 'confirm' ? proposalAuthors.get(room.masterKey) : undefined;
      const lifecycle=key&&isCrowLifecycle(action.kind)?changeCrowLifecycle(room,action):null;
      if(lifecycle?.reason)return answer(409,{error:'Action not applied',code:lifecycle.reason});
      let rejectedCode;
      const next = lifecycle?.room&&lifecycle.room!==room?reconcileBattlePetRoster(lifecycle.room):lifecycle?.room??await nextRoom(room, action, Boolean(key), {
        newPlayerPath, digestMap, heroAccessToken:checkingHeroes || checkingBattle || ['propose','propose-route','cancel','crow-village-service-request','crow-institution-purchase','crow-institution-sale'].includes(action.kind) ? heroAccessToken : undefined, sharedHeroControl:true, now:chat.now,
        rejected:code=>{rejectedCode=code;},
        historyActor:proposal?.revision === room.state.proposalRevision ? proposal?.profile : undefined
      });
      if (!next) return answer(409, {error:'Action not applied',...(rejectedCode&&{code:rejectedCode})});
      if (next === room) return answer(200, await result(next));
      if (await store.update(row, serialiseRoom(next))) {
        recordChatAction(room, next, action, Boolean(key));
        return answer(200, await result(next));
      }
    }
    return changed();
  }

  return {
    // Local master runtime only, deliberately not exposed through request().
    async listMasterRooms(){
      const rows=await store.listHeaders();
      return {active:rows.filter(active).map(row=>row.masterKey),
        deleted:rows.filter(row=>row.deleted).map(row=>row.masterKey)};
    },
    async listMasterGameAccess(){
      return Object.fromEntries((await store.listHeaders()).filter(active).map(row=>[row.masterKey,Boolean(row.playerPath)]));
    },
    isInviteRevoked,
    receiveChatUpdate,
    clearChat(roomKey) {
      proposalAuthors.delete(roomKey);
      chat.clear(roomKey);
    },
    async request(request) {
      const url = new URL(request.url);
      const playerPath = request.headers.get('x-preview-room');
      const key = playerPath === null ? keyFrom(request) : undefined;
      if (globalThis.location && url.origin !== location.origin) return missing();
      request.signal.throwIfAborted();
      try {
        if (url.pathname === '/state') return await roomState(request, url, key, playerPath);
        if (playerPath !== null) return missing();
        if (url.pathname === '/open') return await openRoom(request, url, key);
        if (url.pathname === '/activate') return await activateRoom(request, key);
        return missing();
      } catch (error) {
        if (error?.code === 'storage-busy') return new Response(null, {
          status:503, headers:{...headers,'x-vtt-storage-busy':'1'}
        });
        return answer(503, {error:'Room storage unavailable'});
      }
    }
  };
}
