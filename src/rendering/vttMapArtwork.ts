import {foggedTerrain} from './terrainBlend';
export type RoomArtwork = {
  position: {q: number; r: number} | null;
  rotated: boolean;
  proposal: number | null;
  proposedRoute?: number[];
  rememberedKeys?: readonly string[];
  crowRange?: {known:boolean;remaining?:number;plannedRemaining?:number;blocked?:number[];eligible?:number[];exhausted?:boolean};
  cells: {q: number; r: number; biome?: string | null; water?: string | null; edgeColors?: (string|null)[]}[];
  routes: {kind: keyof typeof routeColors; points: [number, number][]; width: number; faded?: boolean; solid?: boolean; arrowSize?: number; dashOffset?: number; riverName?: {ru?:string;en?:string}}[];
  marks: {kind: keyof typeof markLabels; x: number; y: number}[];
  pois: {q: number; r: number; icon: string; fill: string; label?: string; noteId?: string; fields?: {name?: string; description?: string}}[];
};

// A card may use only the glyph supplied by its editor or authorized room view.
export function pointPictogram(icon?: string | null, fill?: string | null) {
  if (!icon || !/^\/poi\/v2\/(?:unknown|(?:land|water)\/[\w-]+)\.svg$/.test(icon)) return undefined;
  return {src:icon, backgroundColor:fill && /^#[0-9a-f]{6}$/i.test(fill) ? fill : '#d8cfad'};
}

const key = ({q, r}: {q: number; r: number}) => `${q},${r}`;
export const vectors = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const markLabels = {bridge: 'Мост', ferry: 'Переправа', ford: 'Брод', waterfall: 'Водопад'};
const routeColors = {shore:'#159dac',river: '#159dac', road: '#8b6a3f', trail: '#8b6a3f', rail: '#4f3922',
  ferry: '#f6eed5', rapid: '#8bdbdd', 'river-arrow': '#8bdbdd'};

function shape<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) element.setAttribute(k, String(v));
  return element;
}

function drawRoutes(routes: RoomArtwork['routes'], defs: SVGDefsElement, prefix: string) {
  const group = shape('g', {'data-routes': '', 'pointer-events': 'none'});
  const arrowMarkers = new Set();
  // Memory and current observations can arrive in either order. The paint
  // order must remain geographic: water underneath road decks and rails.
  const paintOrder=(route:RoomArtwork['routes'][number])=>
    route.kind==='river'||route.kind==='shore'?0:route.kind==='river-arrow'||route.kind==='rapid'?1:
    route.kind==='road'||route.kind==='trail'?2:3;
  // Shore edges are geography/visibility controls, not rivers. The observed
  // lake tile and its terrain blend now describe the bank without a hard blue line.
  const ordered=routes.filter(route=>route.kind!=='shore').sort((a,b)=>paintOrder(a)-paintOrder(b));
  for (const {kind, width, faded, solid, points, arrowSize, dashOffset, riverName} of ordered) {
    const marker = kind === 'river-arrow' ? prefix + 'river-arrow-' + arrowSize : null;
    if (marker && !arrowMarkers.has(marker)) {
      arrowMarkers.add(marker);
      const head = shape('marker', {id: marker, viewBox: '0 0 8 8', refX: 7, refY: 4,
        markerWidth: arrowSize ?? 1, markerHeight: arrowSize ?? 1, orient: 'auto'});
      head.append(shape('path', {d: 'M 0 0 L 8 4 L 0 8 z', fill: '#8bdbdd'}));
      defs.append(head);
    }
    const lang=document.documentElement?.lang==='en'?'en':'ru';
    const titleText=kind==='river'&&(riverName?.[lang]??riverName?.[lang==='ru'?'en':'ru']);
    const stroke=shape('polyline', {
      points: points.map(([x, y]) => `${x},${y}`).join(' '),
      'data-route-kind': kind,
      class: `route-${kind}${faded ? ' route-faded' : ''}${solid ? ' route-solid' : ''}`,
      stroke: routeColors[kind], opacity: faded ? .42 : 1,
      'stroke-linecap': kind === 'trail' ? 'butt' : 'round', 'stroke-linejoin': 'round',
      'stroke-width': width,
      ...(kind === 'trail' && !solid ? {'stroke-dasharray': '4.04145 4.04145', 'stroke-dashoffset': 2.02073} : {}),
      ...(Number.isFinite(dashOffset) ? {style: 'stroke-dashoffset:' + dashOffset} : {}),
      ...(marker ? {'marker-end': `url(#${marker})`} : {}),
      ...(titleText?{'pointer-events':'stroke'}:{}),
      fill: 'none'
    });
    if(titleText){const title=shape('title',{});title.textContent=titleText;stroke.append(title);}
    group.append(stroke);
  }
  return group;
}

// Both surfaces draw the server's projection with the same artwork and
// coordinates. The app supplies its existing camera separately.
export function createRoomArtwork(
  {HEX_SIZE, toPixel, hexPoints, hexGridPath, getHexWidth, engravingLayout}: typeof import('./baseHexArtwork'),
  terrainTextures: typeof import('./terrainBlend').terrainTextures,
  engravingFor: (id: string) => {color: string; size: readonly number[]; bounds: readonly number[]; showEngraving?: boolean} | undefined
) {
  const defaultId = 'plain_deciduous_forest';
  const defaultEngraving = engravingFor(defaultId);
  if (!defaultEngraving) throw new Error('Missing default terrain artwork');

  const fallback = defaultEngraving;

  function drawTerrain(next: RoomArtwork, prefix: string) {
    const occupied = new Set(next.pois.map(key));
    const remembered = new Set(next.rememberedKeys);
    const cells = next.cells.map(cell => {
      const terrain = cell.water ?? cell.biome;
      const engraving = terrain ? engravingFor(terrain) : undefined;
      return {...cell, id: engraving ? terrain as string : defaultId, engraving: engraving ?? fallback,
        color: (engraving ?? fallback).color};
    });
    // A bounded, authorized edge colour may hint at adjacent terrain without drawing that neighbour.
    const {textures,fringe}=foggedTerrain(cells);
    const defs = shape('defs', {});
    const width = getHexWidth(HEX_SIZE);
    const terrain = cells.map(cell => {
      const {x, y} = toPixel(cell.q, cell.r);
      const k = key(cell);
      const points = hexPoints(x, y, HEX_SIZE);
      const group = shape('g', {});
      group.append(shape('polygon', {points, 'data-cell': k, 'data-legend-terrain': cell.id, fill: cell.color,...(textures.has(k)?{'fill-opacity':0,'pointer-events':'all'}:{})}));
      const texture = textures.get(k);
      if (texture) {
        const id = prefix + 'hex-clip-' + k;
        const clip = shape('clipPath', {id});
        clip.append(shape('polygon', {points}));
        defs.append(clip);
        group.append(shape('image', {href: texture, 'clip-path': `url(#${id})`, x: x - width / 2,
          y: y - HEX_SIZE, width, height: HEX_SIZE * 2, preserveAspectRatio: 'none', 'data-terrain-blend': k}));
      }
      if (!occupied.has(k) && cell.engraving.showEngraving !== false) {
        const {size, bounds} = cell.engraving;
        group.append(shape('image', {href: `/terrain/engravings/${cell.id}.png`,
          'data-engraving': cell.id, ...engravingLayout(size, bounds, x, y, HEX_SIZE, next.rotated)}));
      }
      if (remembered.has(k)) {
        // Tint the terrain while leaving separately revealed map objects readable.
        group.append(shape('polygon', {points, fill: '#192934', 'fill-opacity': .24,
          'data-remembered-fog': k, 'pointer-events': 'none', 'aria-hidden': 'true'}));
      }
      return group;
    });
    const mist=shape('g',{'data-fog-fringe':'','pointer-events':'none','aria-hidden':'true'});
    for(const cell of fringe){
      const texture=textures.get(key(cell));if(!texture)continue;
      const {x,y}=toPixel(cell.q,cell.r);
      mist.append(shape('image',{href:texture,x:x-width/2,y:y-HEX_SIZE,width,height:HEX_SIZE*2,preserveAspectRatio:'none'}));
    }
    return {defs, terrain:[mist,...terrain]};
  }

  function drawMarks(marks: RoomArtwork['marks'], rotated: boolean) {
    const labels = document.documentElement?.lang === 'en'
      ? {bridge:'Bridge', ferry:'Ferry', ford:'Ford', waterfall:'Waterfall'} : markLabels;
    const group = shape('g', {'data-route-marks': ''});
    for (const {kind, x, y} of marks) {
      const mark = shape('g', {'data-mark-kind': kind, role: 'img', 'aria-label': labels[kind]});
      const title = shape('title', {});
      title.textContent = labels[kind];
      mark.append(title);
      if (kind === 'waterfall') {
        const image = shape('image', {href: '/waterfall-color.svg', x: x - 8, y: y - 8, width: 16, height: 16});
        if (rotated) image.setAttribute('transform', `rotate(-90 ${x} ${y})`);
        mark.append(image);
      } else {
        // Bridge rails, the ford stroke and the ferry gap are already in the editor's route layer.
        mark.append(shape('circle', {cx: x, cy: y, r: 7, fill: 'transparent'}));
      }
      group.append(mark);
    }
    return group;
  }

  function drawPois(points: RoomArtwork['pois'], rotated: boolean, interactive: boolean, currentOnly?:string) {
    const layer = shape('g', {'pointer-events': 'none'});
    const drawn = new Set();
    const radius = HEX_SIZE * .425;
    const size = HEX_SIZE * .62;
    // The editor's primary marker comes first. The room has already filtered
    // the points by visibility, so a player can still see an allowed water marker.
    for (const point of points) {
      const k = key(point);
      if (drawn.has(k)) continue;
      drawn.add(k);
      const {icon, fill, noteId} = point;
      const canInspect=interactive&&(!currentOnly||currentOnly===k);
      const label = point.fields?.name ?? point.label;
      const {x, y} = toPixel(point.q, point.r);
      const group = shape('g', {'data-poi': k,
        ...(canInspect && noteId && {tabindex: 0, role: 'button', 'aria-label': label ?? 'Точка интереса',
          'data-vtt-note-id': noteId, 'pointer-events': 'visiblePainted'}),
        ...(rotated ? {transform: `rotate(-90 ${x} ${y})`} : {})});
      group.append(shape('circle', {cx: x, cy: y, r: radius, fill, stroke: '#f4ecd5', 'stroke-opacity': .75}));
      group.append(shape('image', {href: icon, x: x - size / 2, y: y - size / 2,
        width: size, height: size,
        ...(canInspect && noteId ? {'aria-hidden': 'true'} : {role: 'img', 'aria-label': label ?? 'Точка интереса'})}));
      layer.append(group);
    }
    return layer;
  }

  function drawRoomMap(next: RoomArtwork, {prefix = '', moving = false, transform, masterLayers, interactivePois = false}: {
    prefix?: string;
    moving?: boolean;
    interactivePois?: boolean;
    transform?: string;
    masterLayers?: {underMarks: SVGElement[]; aboveGrid: SVGElement};
  } = {}) {
    const {defs, terrain} = drawTerrain(next, prefix);
    const rotation = transform ?? (next.rotated ? 'rotate(90)' : '');
    const layer = shape('g', {'data-room-layer': '', ...(rotation && {transform: rotation})});
    const visibleCells=new Set(next.cells.map(key));
    const landmarkBases=shape('g',{'pointer-events':'none','data-landmark-bases':''});
    const isolated=new Set<string>();
    for(const poi of next.pois){
      const k=key(poi);
      if(visibleCells.has(k)||isolated.has(k))continue;
      isolated.add(k);
      const {x,y}=toPixel(poi.q,poi.r);
      // A POI can be visible without its surrounding terrain. Give it a
      // neutral hex-shaped base rather than inventing a visible biome.
      landmarkBases.append(shape('polygon',{points:hexPoints(x,y,HEX_SIZE-1),fill:'#30342f',
        stroke:'#9a9986','stroke-width':1.2,'stroke-opacity':.8,'stroke-dasharray':'4 3',
        'vector-effect':'non-scaling-stroke','data-landmark-hex':k}));
    }
    layer.append(...terrain,landmarkBases,drawRoutes(next.routes, defs, prefix));
    if (masterLayers) layer.append(...masterLayers.underMarks);
    layer.append(drawMarks(next.marks, next.rotated), drawPois(next.pois.map(p=>isolated.has(key(p))?{...p,fill:'#b7af93'}:p), next.rotated, interactivePois&&(!moving||!!next.position), moving&&next.position?key(next.position):undefined));
    layer.append(shape('path', {class: 'color-hex-grid',
      d: hexGridPath(next.cells.map(cell => toPixel(cell.q, cell.r)), HEX_SIZE),
      fill: 'none', stroke: '#575242', 'stroke-opacity': .22, 'stroke-width': .55,
      'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none'}));
    if (masterLayers) layer.append(masterLayers.aboveGrid);
    const party = next.position;
    if (!party) return {defs, layer};
    const {x, y} = toPixel(party.q, party.r);
    if (next.proposal !== null) {
      const marker = shape('marker', {id: prefix + 'route-tip', viewBox: '0 0 10 10', refX: 10, refY: 5,
        markerWidth: 4, markerHeight: 4, orient: 'auto'});
      marker.append(shape('path', {d: 'M0 0L10 5L0 10Z', fill: '#ffdc85'}));
      const routeDefs = shape('defs', {});
      routeDefs.append(marker);
      layer.append(routeDefs, shape('polyline', {
        points: [party, ...routePositions(next)].map(({q, r}) => {
          const {x, y} = toPixel(q, r);
          return `${x},${y}`;
        }).join(' '),
        stroke: '#ffdc85', fill: 'none', 'stroke-width': 3, 'data-proposal': next.proposal, 'marker-end': 'url(#' + prefix + 'route-tip)'
      }));
    }
    if (moving && next.crowRange?.known!==false) {
      const route = routePositions(next);
      const last = route[route.length - 1] ?? party;
      const visibleCells = new Set(next.cells.map(key));
      for (const [direction,[dq, dr]] of vectors.entries()) {
        const blocked=next.crowRange?.blocked?.includes(direction);
        const q = last.q + dq, r = last.r + dr;
        if (!visibleCells.has(key({q, r}))) continue;
        const {x, y} = toPixel(q, r);
        layer.append(shape('polygon', {points: hexPoints(x, y, HEX_SIZE - 2), fill: 'none',
          stroke: blocked?'#b57867':'#f7dc6f', 'stroke-width': 2, 'stroke-dasharray': '4 3',
          'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', [blocked?'data-vtt-next-blocked':'data-vtt-next-hex']: key({q, r})}));
      }
    }
    const hasPoi = next.pois.some(point => key(point) === key(party));
    layer.append(shape('circle', {cx: x, cy: y, r: hasPoi ? HEX_SIZE * .65 : 9,
      fill: hasPoi ? 'none' : '#ffdc85', stroke: hasPoi ? '#ffdc85' : '#654918',
      'stroke-width': hasPoi ? 2.5 : 1, 'data-party': ''}));
    return {defs, layer};
  }
  return drawRoomMap;
}

export const roomRoute = (state: RoomArtwork) => state.proposedRoute ?? (state.proposal === null ? [] : [state.proposal]);

export function routePositions(state: RoomArtwork) {
  if (!state.position) return [];
  let position = state.position;
  return roomRoute(state).map(direction => {
    const [dq, dr] = vectors[direction];
    position = {q: position.q + dq, r: position.r + dr};
    return position;
  });
}

