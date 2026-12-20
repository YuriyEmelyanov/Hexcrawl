import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';
import {readHistoryContext} from '../vtt-preview/game-history.mjs';

export const REFERENCE_TABLE_FILE_SCHEMA = 'hexcrawl-reference-tables';
const cardTypes = new Set(['item', 'creature', 'rule']);
const methods = new Set(['range', 'pair', 'weighted', 'uniform']);
const actionKinds = new Set(['reference-save-card', 'reference-delete-card', 'reference-save-table',
  'reference-delete-table', 'reference-roll', 'reference-publish', 'reference-import', 'reference-bind-table']);
const visibilityValues = new Set(['master', 'public']);
const fallbackText = {'missing-row': 'Нет строки', 'card-unavailable': 'Карточка недоступна'};
const unitCount = 2 ** 53;
const uuid = () => crypto.randomUUID();

export class ReferenceLibraryError extends Error {
  constructor(code, message, rowIds) {
    super(message);
    this.name = 'ReferenceLibraryError';
    this.code = code;
    if (rowIds) {
      this.rowIds = rowIds;
      this.details = {rowIds};
    }
  }
}

function assert(condition, code, message, rowIds) {
  if (!condition) throw new ReferenceLibraryError(code, message, rowIds);
}

const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const idOf = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const revisionOf = value => Number.isSafeInteger(value) && value >= 0;
const titleOf = value => typeof value === 'string' && value.trim().length > 0;
const dieOf = value => Number.isInteger(value) && value >= 2 && value <= 999;
const isFace = (value, sides) => Number.isInteger(value) && value >= 1 && value <= sides;
const normalTitle = value => value.trim().normalize('NFC');
const findId = (entries, id) => entries.find(entry => entry.id === id);
const dropId = (entries, id) => entries.filter(entry => entry.id !== id);

function upsert(entries, value) {
  return findId(entries, value.id) ? entries.map(entry => entry.id === value.id ? value : entry) : [...entries, value];
}

export function emptyReferenceLibrary() {
  return {version: 1, cards: [], tables: [], results: []};
}

export function isReferenceAction(action) {
  return record(action) && actionKinds.has(action.kind);
}

function readTableLink(value) {
  if (value === undefined) return undefined;
  assert(record(value) && (value.id === undefined || idOf(value.id)) &&
    (value.title === undefined || titleOf(value.title)) && (value.id || value.title),
  'invalid-link', 'A table link needs an ID or a title');
  return {...(value.id && {id: value.id}), ...(value.title && {title: normalTitle(value.title)})};
}

function readAudience({readable, readerIds}) {
  assert(readerIds === undefined || (Array.isArray(readerIds) && readerIds.every(idOf)),
    'invalid-card', 'Invalid reader list');
  if (readable) return {readable:true};
  return readerIds?.length ? {readerIds:[...new Set(readerIds)]} : {};
}

function withoutReaders({readerIds, sections, ...card}) {
  return {...card, ...(sections && {sections:sections.map(({readerIds, ...section}) => section)})};
}

function readCard(value) {
  assert(record(value) && idOf(value.id) && cardTypes.has(value.type) && titleOf(value.title) &&
    typeof value.text === 'string' &&
    (value.crowsEquipment === undefined || (value.type === 'item' && ['wearable','armor'].includes(value.crowsEquipment))) &&
    (value.public === undefined || typeof value.public === 'boolean') &&
    (value.readable === undefined || typeof value.readable === 'boolean') &&
    (value.sections === undefined || Array.isArray(value.sections)),
  'invalid-card', 'Set a card type, title and text');
  const sections = (value.sections ?? []).map(section => {
    assert(record(section) && idOf(section.id) && titleOf(section.title) && typeof section.text === 'string' &&
      (section.readable === undefined || typeof section.readable === 'boolean'),
    'invalid-card', 'Set a section title and text');
    return {id:section.id, title:normalTitle(section.title), text:section.text,
      ...readAudience(section)};
  });
  assertDistinct(sections, 'duplicate-section');
  const tableLink = readTableLink(value.tableLink);
  return {id: value.id, type: value.type, title: normalTitle(value.title), text: value.text, public: value.public === true,
    ...(value.crowsEquipment && {crowsEquipment:value.crowsEquipment}),
    ...readAudience(value), ...(sections.length && {sections}),
    ...(tableLink && {tableLink})};
}

export function canReadReferencePart(part, playerId) {
  return part.readable === true || Boolean(playerId && part.readerIds?.includes(playerId));
}

export function projectReferenceReading(library, playerId) {
  const allows = part => canReadReferencePart(part, playerId);
  return (library?.cards ?? []).flatMap(card => {
    const sections = (card.sections ?? []).filter(allows)
      .map(({id, title, text}) => ({id, title, text}));
    if (!allows(card)) return sections;
    return [{id:card.id, title:card.title, text:card.text, ...(sections.length && {sections})}];
  });
}

function readRow(row, method, sides) {
  assert(record(row) && idOf(row.id) && (row.text === undefined || typeof row.text === 'string') &&
    (row.cardId === undefined || idOf(row.cardId)) && (row.cardUnavailable === undefined || typeof row.cardUnavailable === 'boolean') &&
    !(row.cardId && row.cardUnavailable), 'invalid-row', 'Invalid table row');
  const text = row.text?.trim();
  const tableLink = readTableLink(row.tableLink);
  assert(text || row.cardId || tableLink || row.cardUnavailable, 'invalid-row', 'Set a row label or link', [row.id, row.id]);
  const result = {id: row.id, ...(text && {text}), ...(row.cardId && {cardId: row.cardId}),
    ...(row.cardUnavailable && {cardUnavailable: true}), ...(tableLink && {tableLink})};
  if (method === 'range') {
    const max = row.max ?? row.min;
    assert(isFace(row.min, sides[0]) && isFace(max, sides[0]) && row.min <= max,
      'range', 'A range must be inside the die', [row.id, row.id]);
    return {...result, min: row.min, max};
  }
  if (method === 'pair') {
    assert(isFace(row.first, sides[0]) && isFace(row.second, sides[1]), 'pair', 'A pair must use the chosen dice', [row.id, row.id]);
    return {...result, first: row.first, second: row.second};
  }
  if (method === 'weighted') {
    assert(Number.isFinite(row.weight) && row.weight > 0, 'weight', 'A row weight must be a positive finite number', [row.id, row.id]);
    return {...result, weight: row.weight};
  }
  return result;
}

function assertDistinct(entries, code) {
  assert(new Set(entries.map(entry => entry.id)).size === entries.length, code, 'Duplicate ID');
}

function checkRanges(rows) {
  const ordered = [...rows].sort((a, b) => a.min - b.min);
  for (let index = 1; index < ordered.length; index++) {
    const left = ordered[index - 1];
    const right = ordered[index];
    assert(left.max < right.min, 'overlap', `Overlapping ranges ${left.min}–${left.max} and ${right.min}–${right.max}`,
      [left.id, right.id]);
  }
}

function checkPairs(rows) {
  const from = new Map();
  for (const row of rows) {
    const key = `${row.first},${row.second}`;
    const earlier = from.get(key);
    assert(!earlier, 'duplicate-pair', `Duplicate pair (${key})`, earlier && [earlier.id, row.id]);
    from.set(key, row);
  }
}

/** Half-open boundaries on the same lattice as the 53-bit source. An interval
 * with no representable draw would silently drop a row from the distribution. */
function weightBoundaries(rows) {
  const sum = rows.reduce((total, row) => total + row.weight, 0);
  const scale = Number.isFinite(sum) ? 1 : rows.reduce((max, row) => Math.max(max, row.weight), 0);
  const total = scale === 1 ? sum : rows.reduce((n, row) => n + row.weight / scale, 0);
  let cumulative = 0;
  let previousSlot = 0;
  return rows.map((row, index) => {
    cumulative += row.weight / scale;
    const boundary = index === rows.length - 1 ? 1 : cumulative / total;
    const slot = Math.ceil(boundary * unitCount);
    assert(slot > previousSlot && slot <= unitCount, 'weight-resolution',
      'The weights cannot give every row a drawable interval', [row.id, row.id]);
    previousSlot = slot;
    return boundary;
  });
}

export const referenceTableGames = Object.freeze(['common', 'classic', 'crows', 'knave', 'shadowdark', 'dolmenwood', 'mythic-bastionland', 'dnd5e', 'pathfinder2e', 'ose', 'root', 'other']);
export const referenceTablePurposes = Object.freeze(['encounters', 'treasure', 'rumors', 'weather', 'backgrounds', 'specializations', 'traits', 'relationships', 'items', 'other']);

export function validateReferenceTable(value) {
  assert(record(value) && idOf(value.id) && titleOf(value.title) && (methods.has(value.method) || value.method === 'lookup') &&
    (value.version === undefined || revisionOf(value.version)) && Array.isArray(value.rows) &&
    (value.public === undefined || typeof value.public === 'boolean'), 'invalid-table', 'Set a table title and method');
  assert(value.gameId === undefined || referenceTableGames.includes(value.gameId), 'invalid-table-game', 'Invalid table game');
  assert(value.kindId === undefined || referenceTablePurposes.includes(value.kindId), 'invalid-table-purpose', 'Invalid table purpose');
  const {method} = value;
  assert(value.usage === undefined || value.usage === 'lookup' && method === 'lookup' ||
    value.usage === 'dual' && method === 'pair', 'invalid-table-usage', 'Lookup and ordered-pair mode must match');
  const usage = method === 'lookup' ? 'lookup' : value.usage;
  assert(value.lookupAudience === undefined || usage && ['master','players'].includes(value.lookupAudience),
    'invalid-lookup-audience', 'Invalid table reading audience');
  assert(method !== 'lookup' || value.sides === undefined, 'invalid-table-usage', 'Lookup tables have no dice');

  const count = method === 'range' ? 1 : method === 'pair' ? 2 : 0;
  if (count) {
    assert(Array.isArray(value.sides) && value.sides.length === count && value.sides.every(dieOf),
      'dice', 'Use numeric dice from d2 to d999');
  } else {
    assert(value.rows.length > 0, 'empty-table', 'Add at least one row');
  }
  const sides = count ? [...value.sides] : undefined;
  const rows = value.rows.map(row => readRow(row, method, sides));
  assertDistinct(rows, 'duplicate-row');
  if (method === 'range') checkRanges(rows);
  if (method === 'pair') checkPairs(rows);
  if (method === 'weighted') weightBoundaries(rows);
  return {id: value.id, version: value.version ?? 0, title: normalTitle(value.title), method,
    ...(sides && {sides}), ...(value.gameId && {gameId:value.gameId}), ...(value.kindId && {kindId:value.kindId}), ...(usage && {usage}),
    ...(usage && value.lookupAudience && {lookupAudience:value.lookupAudience}), public: value.public === true, rows};
}

function assertTableLink(tables, entry) {
  assert(!entry.tableLink?.id || findId(tables, entry.tableLink.id), 'invalid-link', 'Table is outside the current campaign');
}

function assertRowLinks(cards, tables, row) {
  assert(!row.cardId || findId(cards, row.cardId), 'invalid-link', 'Card is outside the current campaign');
  assertTableLink(tables, row);
}

function readPublication(value) {
  if (value === undefined) return undefined;
  assert(record(value) && idOf(value.eventId) && revisionOf(value.receivedAt) &&
    typeof value.delivered === 'boolean' && titleOf(value.text), 'invalid-publication', 'Invalid reference publication');
  return {eventId: value.eventId, receivedAt: value.receivedAt, delivered: value.delivered, text: value.text};
}

function readReferenceHistory(value, faces) {
  if (value === undefined) return undefined;
  assert(record(value) && revisionOf(value.at) && Array.isArray(value.sides) &&
    value.sides.length === faces.length && value.sides.every((sides,index) => dieOf(sides) &&
      faces[index] <= sides), 'invalid-result', 'Invalid reference roll history');
  return {at:value.at, sides:[...value.sides], context:readHistoryContext(value.context)};
}

function readResult(value, cards, tables) {
  assert(record(value) && idOf(value.id) && idOf(value.tableId) && revisionOf(value.tableVersion) &&
    methods.has(value.method) && Array.isArray(value.faces) && value.faces.length ===
      (value.method === 'range' ? 1 : value.method === 'pair' ? 2 : 0) &&
    value.faces.every(face => isFace(face, 999)) && (value.rowId === null || idOf(value.rowId)) &&
    titleOf(value.text) && (value.rowText === undefined || titleOf(value.rowText)) &&
    (value.cardId === undefined || (idOf(value.cardId) && findId(cards, value.cardId))) &&
    (value.fallback === undefined || value.fallback === 'missing-row' || value.fallback === 'card-unavailable') &&
    visibilityValues.has(value.visibility), 'invalid-result', 'Invalid reference roll');
  const publication = readPublication(value.publication);
  const history = readReferenceHistory(value.history,value.faces);
  assert((value.visibility === 'public') === Boolean(publication),
    'invalid-publication', 'Publication and visibility do not match');
  const tableLink = readTableLink(value.tableLink);
  assertTableLink(tables, {tableLink});
  return {id: value.id, tableId: value.tableId, tableVersion: value.tableVersion,
    method: value.method, faces: [...value.faces], rowId: value.rowId, text: value.text,
    ...(value.cardId && {cardId: value.cardId}), ...(value.rowText && {rowText: value.rowText}),
    ...(value.fallback && {fallback: value.fallback}), ...(tableLink && {tableLink}),
    visibility: value.visibility, ...(publication && {publication}), ...(history && {history})};
}

export function readReferenceLibrary(value) {
  if (value === undefined) return emptyReferenceLibrary();
  assert(record(value) && value.version === 1 && Array.isArray(value.cards) && Array.isArray(value.tables) &&
    Array.isArray(value.results), 'invalid-backup', 'Unsupported reference library snapshot');
  const cards = value.cards.map(readCard);
  const tables = value.tables.map(validateReferenceTable);
  assertDistinct(cards, 'duplicate-card');
  assertDistinct(tables, 'duplicate-table');
  for (const card of cards) assertTableLink(tables, card);
  for (const table of tables) for (const row of table.rows) assertRowLinks(cards, tables, row);
  const results = value.results.map(result => readResult(result, cards, tables));
  assertDistinct(results, 'duplicate-result');
  const ids = results.flatMap(result => result.publication ? [{id:result.publication.eventId}] : []);
  assertDistinct(ids, 'duplicate-publication');
  return {version: 1, cards, tables, results};
}

// Server-side catalogue projection. Players never receive linked targets, dice or history.
export function projectReferenceTableLookup(library, audience = 'player') {
  return library.tables.flatMap(table => {
    if (!table.usage || (audience !== 'master' && table.lookupAudience !== 'players')) return [];
    return [{id:table.id, title:table.title, version:table.version,
      ...(table.gameId && {gameId:table.gameId}), ...(table.kindId && {kindId:table.kindId}),
      rows:table.rows.filter(row => typeof row.text === 'string' && row.text.trim()).map(({id, text}) => ({id, text}))}];
  });
}
function needsPortableV2(table) {
  return Boolean(table.gameId || table.kindId || table.usage || table.lookupAudience);
}

export function getReferenceTableCandidates(library, title) {
  if (!titleOf(title)) return [];
  const name = normalTitle(title);
  return library.tables.filter(table => normalTitle(table.title) === name);
}

function linkTitleOf(tables, entry) {
  const link = entry.tableLink;
  const title = link?.id && findId(tables, link.id)?.title;
  return title ? {...entry, tableLink:{id:link.id, title}} : entry;
}

export function exportReferenceTables(library, cardIds = []) {
  const requested = new Set(cardIds);
  const linked = new Set(library.tables.flatMap(table => table.rows.map(row => row.cardId).filter(Boolean)));
  const cards = library.cards.filter(card => requested.has(card.id) && linked.has(card.id))
    .map(card => linkTitleOf(library.tables, withoutReaders(card)));
  const tables = library.tables.map(table => ({...table, rows: table.rows.map(row => linkTitleOf(library.tables, row))}));
  // A file is a value independent of the currently open campaign.
  return structuredClone({schema: REFERENCE_TABLE_FILE_SCHEMA, version: tables.some(needsPortableV2) ? 2 : 1, cards, tables});
}

export function readReferenceTablesFile(file) {
  assert(record(file) && file.schema === REFERENCE_TABLE_FILE_SCHEMA && (file.version === 1 || file.version === 2) &&
    Array.isArray(file.tables) && (file.cards === undefined || Array.isArray(file.cards)),
  'invalid-import', 'Unsupported reference tables file');
  const tables = file.tables.map(validateReferenceTable);
  assert(file.version === 2 || !tables.some(needsPortableV2), 'invalid-import', 'Classified tables require file version 2');
  const cards = (file.cards ?? []).map(readCard);
  assertDistinct(tables, 'duplicate-table');
  assertDistinct(cards, 'duplicate-card');
  return {schema: REFERENCE_TABLE_FILE_SCHEMA, version: file.version, tables, cards};
}

function newIds(objects, existing, makeId) {
  const occupied = new Set(existing.map(entry => entry.id));
  const allocated = new Map();
  for (const source of objects) {
    const id = makeId();
    assert(idOf(id) && !occupied.has(id), 'duplicate-id', 'Could not allocate an unused ID');
    occupied.add(id);
    allocated.set(source.id, id);
  }
  return allocated;
}

function bindImportedLink(entry, tableIds, library) {
  const link = entry.tableLink;
  if (!link) return entry;
  const targetId = tableIds.get(link.id) ?? link.id;
  const byId = targetId && findId(library.tables, targetId);
  const byName = getReferenceTableCandidates(library, link.title);
  const target = byId || (byName.length === 1 && byName[0]);
  return {...entry, tableLink: target ? {id: target.id, title: target.title} : {title: link.title ?? link.id}};
}

export function importReferenceTables(library, file, {makeId = uuid} = {}) {
  const {tables: incomingTables, cards: incomingCards} = readReferenceTablesFile(file);
  const tableIds = newIds(incomingTables, library.tables, makeId);
  const cardIds = newIds(incomingCards, library.cards, makeId);
  const tableHeaders = incomingTables.map(({lookupAudience: _audience, ...table}) => ({
    ...table, id:tableIds.get(table.id), version:1
  }));
  const candidates = {tables:[...library.tables, ...tableHeaders]};
  const cards = incomingCards.map(withoutReaders).map(({readable, sections, ...card}) => bindImportedLink({
    ...card, id:cardIds.get(card.id),
    ...(sections && {sections:sections.map(({readable: _reading, ...section}) => section)})
  }, tableIds, candidates));
  const tables = tableHeaders.map(table => ({...table, rows:table.rows.map(row => {
    const {cardId, ...rest} = row;
    const linked = cardIds.get(cardId);
    const remapped = cardId ? {...rest, ...(linked ? {cardId: linked} : {cardUnavailable: true})} : rest;
    return bindImportedLink(remapped, tableIds, candidates);
  })}));
  return {...library, cards:[...library.cards, ...cards], tables:[...library.tables, ...tables]};
}

function versionAfter(version) {
  assert(revisionOf(version + 1), 'table-version', 'The table version cannot be advanced');
  return version + 1;
}

function randomUnitValue() {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2));
  return ((high >>> 5) * 2 ** 26 + (low >>> 6)) / unitCount;
}

function randomRowIndex(count) {
  const cutoff = unitCount - unitCount % count;
  let unit;
  do unit = randomUnitValue() * unitCount; while (unit >= cutoff);
  return unit % count;
}

function tableRoll(table, random, randomUnit) {
  assert(table.method !== 'lookup', 'lookup-only', 'This table is for reading only');
  if (table.method === 'weighted') {
    const position = randomUnit();
    assert(Number.isFinite(position) && position >= 0 && position < 1, 'random-position', 'Draw must be in [0, 1)');
    const index = weightBoundaries(table.rows).findIndex(boundary => position < boundary);
    return {faces:[], row:table.rows[index]};
  }
  if (table.method === 'uniform') {
    const count = table.rows.length;
    const position = (random ?? randomRowIndex)(count);
    assert(Number.isInteger(position) && position >= 0 && position < count,
      'random-position', 'Draw must select a row');
    return {faces:[], row:table.rows[position]};
  }
  const dice = parseChatDice(table.sides.map(sides => `1d${sides}`).join('+'));
  const faces = rollChatDice(dice, random).groups.flatMap(group => group.faces);
  assert(faces.every((value, index) => isFace(value, table.sides[index])),
    'random-position', 'Draw must select a die face');
  const row = table.method === 'range'
    ? table.rows.find(row => faces[0] >= row.min && faces[0] <= row.max)
    : table.rows.find(row => row.first === faces[0] && row.second === faces[1]);
  return {faces, row};
}

function resultFromDraw(library, table, draw, id) {
  const {row, faces} = draw;
  const card = row?.cardId && findId(library.cards, row.cardId);
  const linkedTable = row?.tableLink?.id && findId(library.tables, row.tableLink.id);
  const fallback = !row ? 'missing-row' : !card && !row.text && !linkedTable ? 'card-unavailable' : undefined;
  const text = row?.text || card?.title || linkedTable?.title || fallbackText[fallback];
  return {id, tableId:table.id, tableVersion:table.version, method:table.method, faces, rowId:row?.id ?? null,
    text, ...(card && {cardId:card.id}), ...(row?.text && {rowText:row.text}),
    ...(row?.tableLink && {tableLink:row.tableLink}), ...(fallback && {fallback}), visibility:'master'};
}

export function referencePublicationText(library, result) {
  if (result.rowText) return result.rowText;
  if (result.rowId === null) return fallbackText['missing-row'];
  const card = result.cardId && findId(library.cards, result.cardId);
  if (card?.public) return result.publication?.text ?? card.title;
  return fallbackText['card-unavailable'];
}

function publishResult(library, result, makeId, now) {
  if (result.publication) return {library, result, publication:result.publication};
  const eventId = makeId();
  const receivedAt = now();
  assert(idOf(eventId) && !library.results.some(row => row.publication?.eventId === eventId) && revisionOf(receivedAt),
    'invalid-publication', 'Unable to identify publication');
  const publication = {eventId, receivedAt, delivered:false, text:referencePublicationText(library, result)};
  const updated = {...result, visibility:'public', publication};
  return {library:{...library, results:upsert(library.results, updated)}, result:updated, publication};
}

export function markReferencePublicationDelivered(library, resultId, eventId) {
  const result = findId(library.results, resultId);
  if (!result?.publication || result.publication.eventId !== eventId || result.publication.delivered) return library;
  const updated = {...result, publication:{...result.publication, delivered:true}};
  return {...library, results:upsert(library.results, updated)};
}

function updateRows(table, change) {
  const rows = table.rows.map(change);
  return rows.some((row, index) => row !== table.rows[index]) ? {...table, rows, version:versionAfter(table.version)} : table;
}

function dropCardLink(entry, id) {
  if (entry.cardId !== id) return entry;
  const {cardId, ...rest} = entry;
  return rest;
}

function deleteCard(library, id) {
  if (!findId(library.cards, id)) return library;
  const tables = library.tables.map(table => updateRows(table, row =>
    row.cardId === id ? {...dropCardLink(row, id), cardUnavailable:true} : row));
  return {...library, cards:dropId(library.cards, id), tables, results:library.results.map(result => dropCardLink(result, id))};
}

function deleteTable(library, id) {
  const target = findId(library.tables, id);
  if (!target) return library;
  const detach = entry => entry.tableLink?.id === id ? {...entry, tableLink:{title:target.title}} : entry;
  return {...library, cards:library.cards.map(detach),
    tables:dropId(library.tables, id).map(table => updateRows(table, detach)), results:library.results.map(detach)};
}

function bindTable(library, source, targetId) {
  assert(record(source) && idOf(source.id), 'invalid-link', 'Invalid table link location');
  const target = targetId === null ? null : findId(library.tables, targetId);
  assert(targetId === null || target, 'invalid-link', 'Table is outside the current campaign');
  const update = entry => {
    assert(entry?.tableLink, 'invalid-link', 'The source does not have a table link');
    const title = target?.title ?? entry.tableLink.title ?? findId(library.tables, entry.tableLink.id)?.title;
    assert(titleOf(title), 'invalid-link', 'An unresolved table link needs a title');
    const tableLink = target ? {id:target.id, title} : {title};
    return {...entry, tableLink};
  };
  if (source.kind === 'card') {
    return {...library, cards:upsert(library.cards, update(findId(library.cards, source.id)))};
  }
  assert(source.kind === 'row', 'invalid-link', 'Invalid table link location');
  const table = findId(library.tables, source.tableId);
  const replacement = update(findId(table?.rows ?? [], source.id));
  const updated = updateRows(table, row => row.id === source.id ? replacement : row);
  return {...library, tables:upsert(library.tables, updated)};
}

export function applyReferenceAction(input, action, {random, randomUnit = randomUnitValue,
    makeId = uuid, now = Date.now, historyContext} = {}) {
  const library = input ?? emptyReferenceLibrary();
  assert(isReferenceAction(action), 'invalid-action', 'Invalid reference library action');
  switch (action.kind) {
    case 'reference-save-card': {
      const card = readCard(action.card);
      if (action.expectedCard !== undefined) {
        const expected = readCard(action.expectedCard);
        const current = findId(library.cards, card.id);
        assert(current && JSON.stringify(readCard(current)) === JSON.stringify(expected),
          'card-version', 'The card has changed. Reopen it before saving.');
      }
      assertTableLink(library.tables, card);
      return {library:{...library, cards:upsert(library.cards, card)}};
    }
    case 'reference-delete-card':
      return {library:deleteCard(library, action.cardId)};
    case 'reference-save-table': {
      const table = validateReferenceTable(action.table);
      const old = findId(library.tables, table.id);
      assert(table.version === (old?.version ?? 0), 'table-version', 'The table has changed. Reopen it before saving.');
      const next = {...table, version:versionAfter(table.version)};
      const tables = upsert(library.tables, next);
      for (const row of next.rows) assertRowLinks(library.cards, tables, row);
      return {library:{...library, tables}};
    }
    case 'reference-delete-table':
      return {library:deleteTable(library, action.tableId)};
    case 'reference-roll': {
      assert(idOf(action.requestId) && (action.visibility === undefined || visibilityValues.has(action.visibility)),
        'invalid-roll', 'Invalid reference roll');
      const prior = findId(library.results, action.requestId);
      if (prior) {
        assert(prior.tableId === action.tableId, 'request-id', 'Roll ID has already been used');
        return {library, result:prior, ...(prior.publication && {publication:prior.publication})};
      }
      const table = findId(library.tables, action.tableId);
      assert(table, 'missing-table', 'Table is unavailable');
      const result = resultFromDraw(library, table, tableRoll(table, random, randomUnit), action.requestId);
      if (historyContext) {
        result.history = readReferenceHistory({at:now(),sides:table.sides ?? [],context:historyContext},result.faces);
      }
      const next = {...library, results:[...library.results, result]};
      const visibility = action.visibility ?? (table.public ? 'public' : 'master');
      return visibility === 'public' ? publishResult(next, result, makeId, now) : {library:next, result};
    }
    case 'reference-publish': {
      const result = findId(library.results, action.resultId);
      assert(result, 'missing-result', 'Roll result is unavailable');
      return publishResult(library, result, makeId, now);
    }
    case 'reference-import':
      return {library:importReferenceTables(library, action.file, {makeId})};
    case 'reference-bind-table':
      return {library:bindTable(library, action.source, action.targetId)};
  }
}
