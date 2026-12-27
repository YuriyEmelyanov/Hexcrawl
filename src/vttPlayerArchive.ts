import type {RoomArtwork} from './rendering/vttMapArtwork';

const schema = 'hexcrawl-player-map';
const routeKinds = new Set(['river', 'road', 'trail', 'rail', 'ferry', 'rapid', 'river-arrow', 'shore']);
const markKinds = new Set(['bridge', 'ferry', 'ford', 'waterfall']);
const modeIds = new Set(['classic', 'knave', 'crows', 'mythic']);

export type PlayerArchive = {
  schema: typeof schema;
  version: 1;
  id: string;
  room?: string;
  mode: string;
  map: RoomArtwork;
  notes: {point?: string; text: string}[];
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Invalid player document record');
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new TypeError('Invalid player document list');
  return value;
}

function number(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Invalid map geometry');
  return value;
}

function text(value: unknown, limit = Infinity) {
  if (typeof value !== 'string' || value.length > limit) throw new TypeError('Invalid player document text');
  return value;
}

function hex(input: unknown) {
  const value = record(input), q = number(value.q), r = number(value.r);
  if (!Number.isSafeInteger(q) || !Number.isSafeInteger(r)) throw new TypeError('Invalid hex coordinates');
  return {q, r};
}

function mapView(raw: unknown): RoomArtwork {
  const source = record(raw);
  const cells = list(source.cells).map(input => {
    const value = record(input);
    const edgeColors=value.edgeColors===undefined?undefined:list(value.edgeColors).map(color=>{
      if(color===null)return null;
      const hint=text(color,7);
      if(!/^#[0-9a-f]{6}$/i.test(hint))throw new TypeError('Invalid terrain edge colour');
      return hint;
    });
    if(edgeColors&&edgeColors.length!==6)throw new TypeError('Invalid terrain edge count');
    return {...hex(value),...(edgeColors&&{edgeColors}),
      ...(value.biome != null && {biome: text(value.biome, 100)}),
      ...(value.water != null && {water: text(value.water, 10)})};
  });
  const routes = list(source.routes).map(input => {
    const value = record(input);
    const kind = text(value.kind, 20) as RoomArtwork['routes'][number]['kind'];
    if (!routeKinds.has(kind)) throw new TypeError('Invalid map route kind');
    const points = list(value.points).map(input => {
      const pair = list(input);
      if (pair.length !== 2) throw new TypeError('Invalid route point');
      return [number(pair[0]), number(pair[1])] as [number, number];
    });
    const names=kind==='river'&&value.riverName!=null?record(value.riverName):{};
    const riverName={...(names.ru!=null&&{ru:text(names.ru,80)}),...(names.en!=null&&{en:text(names.en,80)})};
    return {kind, points, width: number(value.width), ...(Object.keys(riverName).length&&{riverName}),
      ...(value.faded === true && {faded:true}), ...(value.solid === true && {solid:true}),
      ...(value.arrowSize != null && {arrowSize:number(value.arrowSize)}),
      ...(value.dashOffset != null && {dashOffset:number(value.dashOffset)})};
  });
  const marks = list(source.marks).map(input => {
    const value = record(input), kind = text(value.kind, 20) as RoomArtwork['marks'][number]['kind'];
    if (!markKinds.has(kind)) throw new TypeError('Invalid map mark');
    return {kind, x:number(value.x), y:number(value.y)};
  });
  const pois = list(source.pois).map(input => {
    const value = record(input), icon = text(value.icon, 160), fill = text(value.fill, 7);
    if (!/^\/poi\/v2\/(?:(?:land|water)\/[A-Za-z0-9_-]+|unknown)\.svg$/.test(icon) ||
        !/^#[\da-f]{6}$/i.test(fill)) throw new TypeError('Invalid point artwork');
    const field = value.fields == null ? {} : record(value.fields);
    const fields = {
      ...(field.name != null && {name:text(field.name, 160)}),
      ...(field.description != null && {description:text(field.description)})
    };
    return {...hex(value), icon, fill, ...(value.label != null && {label:text(value.label, 160)}),
      ...(value.noteId != null && {noteId:text(value.noteId, 190)}),
      ...(Object.keys(fields).length && {fields})};
  });
  const knownCells=new Set(cells.map(({q,r})=>q+','+r));
  const rememberedKeys=source.rememberedKeys===undefined?undefined:list(source.rememberedKeys).map(key=>text(key,80)).filter(key=>knownCells.has(key));
  return {position:source.position === null ? null : hex(source.position), rotated:source.rotated === true, proposal:null, cells, routes, marks, pois,
    ...(rememberedKeys&&{rememberedKeys})};
}

function archive(input: unknown): PlayerArchive {
  const value = record(input);
  if (value.schema !== schema || value.version !== 1) throw new TypeError('Unknown player document version');
  const id = text(value.id, 36), mode = text(value.mode, 20);
  if (!/^[\da-f-]{36}$/i.test(id) || !modeIds.has(mode)) throw new TypeError('Invalid player document identity');
  const room = value.room == null ? undefined : text(value.room, 64);
  if (room !== undefined && !/^[\da-f]{64}$/i.test(room)) throw new TypeError('Invalid note namespace');
  const map = mapView(value.map);
  const points = new Set(map.pois.flatMap(point => point.noteId ? [point.noteId] : []));
  const notes = list(value.notes).map(input => {
    const item = record(input);
    const point = item.point == null ? undefined : text(item.point, 190);
    if (point !== undefined && !points.has(point)) throw new TypeError('Note points outside the saved view');
    return {...(point && {point}), text:text(item.text, 4000)};
  });
  return {schema, version:1, id, ...(room && {room}), mode, map, notes};
}

export const isPlayerArchive = (value: unknown) => !!value && typeof value === 'object' &&
  'schema' in value && value.schema === schema;

export const readPlayerArchive = archive;

export function makePlayerArchive(view: RoomArtwork & {mapMode: string; notesRoomId?: string},
  ownNotes: {id: string; text: string}[]): PlayerArchive {
  const points = new Set(view.pois.map(point => point.noteId));
  return archive({schema, version:1, id:crypto.randomUUID(), room:view.notesRoomId, mode:view.mapMode,
    map:view, notes:ownNotes.map(({id, text}) => ({...(points.has(id) && {point:id}), text}))});
}


export function playerArchiveFrame(map: RoomArtwork, toPixel: (q: number, r: number) => {x: number; y: number},
  padding: number): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (x: number, y: number) => {
    if (map.rotated) [x, y] = [-y, x];
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  };
  for (const hex of [...(map.position ? [map.position] : []), ...map.cells, ...map.pois]) {
    const {x, y} = toPixel(hex.q, hex.r);
    include(x, y);
  }
  for (const route of map.routes) for (const [x, y] of route.points) include(x, y);
  for (const {x, y} of map.marks) include(x, y);
  return [minX - padding, minY - padding, maxX - minX + 2 * padding, maxY - minY + 2 * padding];
}
