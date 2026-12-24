import {HEX_SIZE, getHexPolygonPoints, toPixel} from '../../src/rendering/baseHexArtwork.ts';
import {getHexEdgesAsVertexPairs} from '../../src/riverModel/regionGeometry.ts';

const kinds = new Set(['river', 'road', 'trail', 'rapid', 'rail', 'river-arrow', 'ferry', 'shore']);
const markKinds = new Set(['bridge', 'ford', 'ferry', 'waterfall']);
const epsilon = 1e-7;
// Match the editor's .trail-line stroke in src/styles.css.
const trailDashPeriod = 2 * 4.04145;
const trailInitialDashOffset = 2.02073;
const samePoint = ([ax, ay], [bx, by]) => Math.abs(ax - bx) < epsilon && Math.abs(ay - by) < epsilon;
const finitePoint = point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

export const isVisibilityKey = value => typeof value === 'string' && /^(?:hex|poi|road|river|shore):[a-z0-9:,_-]{1,100}$/i.test(value);

export function readRoutes(routes, {legacyFordMarks} = {}) {
  if (!Array.isArray(routes)) throw new Error('Invalid routes');
  const strokes = routes.map(route => {
    const {kind, width, points, faded, solid, arrowSize, crossing, visibilityKey} = route;
    if (!kinds.has(kind) || !Number.isFinite(width) || width <= 0 || width > HEX_SIZE ||
        !Array.isArray(points) || points.length < 2 || !points.every(finitePoint)) {
      throw new Error('Invalid route stroke');
    }
    if ((kind === 'rapid' || kind === 'river-arrow') && points.length !== 2) throw new Error('Invalid river symbol');
    if (kind === 'river-arrow' && (!Number.isFinite(arrowSize) || arrowSize <= 0 || arrowSize > HEX_SIZE)) {
      throw new Error('Invalid river arrow');
    }
    if (kind === 'ferry' && crossing === undefined) throw new Error('Missing ferry anchor');
    if (crossing !== undefined && (!finitePoint(crossing) ||
      !['rail', 'road', 'trail', 'ferry'].includes(kind) || points.some(point => Math.hypot(
        point[0] - crossing[0], point[1] - crossing[1]) > HEX_SIZE))) {
      throw new Error('Invalid crossing artwork');
    }
    return {kind, width, points, ...(isVisibilityKey(visibilityKey) && {visibilityKey}), faded: faded === true, solid: solid === true,
      ...(crossing ? {crossing} : {}),
      ...(kind === 'river-arrow' ? {arrowSize} : {})};
  });
  return legacyFordMarks ? restoreLegacyFordStrokes(strokes, legacyFordMarks) : strokes;
}

function undirectedEnds([start, end]) {
  const ordered = start[0] < end[0] || (start[0] === end[0] && start[1] <= end[1]);
  return ordered ? [start, end] : [end, start];
}

function fordApproachKey(before, after) {
  if (before.crossing || after.crossing || before.faded || after.faded ||
      (before.kind !== 'road' && before.kind !== 'trail') ||
      before.kind !== after.kind || before.width !== after.width || before.solid !== after.solid ||
      before.points.length !== 2 || after.points.length !== 2) return;
  const [start, inner1] = before.points;
  const [inner2, end] = after.points;
  const length = distance(start, end);
  if (samePoint(inner1, inner2) || length < epsilon ||
      [inner1, inner2].some(point => Math.abs(distance(start, point) + distance(point, end) - length) > epsilon)) return;
  return JSON.stringify([before.kind, before.width, before.solid,
    undirectedEnds([start, end]), undirectedEnds([inner1, inner2])]);
}

const isRoadCrossing = route => route.crossing && (route.kind === 'road' || route.kind === 'trail');
const fordAnchor = point => JSON.stringify(point);
const isCentered = ({crossing, points: [a, b]}) =>
  samePoint(crossing, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);

function mergeMixedFordGroups(strokes, groups, loosePairs, markCounts) {
  const spans = new Map();
  for (const [key, indices] of groups) {
    const first = indices[0];
    const {crossing} = strokes[first];
    if (markCounts.get(fordAnchor(crossing)) !== 1 || !isCentered(strokes[first]) ||
        indices.some(i => !samePoint(crossing, strokes[i].crossing))) continue;
    const ends = undirectedEnds([strokes[first - 1].points[0], strokes[first + 1].points[1]]);
    const span = JSON.stringify([crossing, ends]);
    const styles = spans.get(span) ?? [];
    styles.push(key);
    spans.set(span, styles);
  }

  // Old captures can have a road and trail copy with different gap lengths.
  // Match complete groups by their one mark and shared banks; keep first style.
  for (const [firstKey, copyKey, ...others] of spans.values()) {
    if (!copyKey || others.length) continue;
    const first = groups.get(firstKey), copies = groups.get(copyKey);
    if (strokes[first[0]].kind === strokes[copies[0]].kind) continue;
    groups.set(firstKey, [...first, ...copies]);
    groups.delete(copyKey);
    loosePairs.set(firstKey, [...(loosePairs.get(firstKey) ?? []), ...(loosePairs.get(copyKey) ?? [])]);
  }
}

function findOverlappingFordCopies(strokes, completeCenters, markCounts) {
  const centersByAnchor = new Map();
  for (const [index, stroke] of strokes.entries()) {
    if (!isRoadCrossing(stroke)) continue;
    const anchor = fordAnchor(stroke.crossing);
    if (!(markCounts.get(anchor) > 1)) continue;
    const centers = centersByAnchor.get(anchor) ?? [];
    centers.push(index);
    centersByAnchor.set(anchor, centers);
  }

  const duplicates = [];
  for (const [anchor, centers] of centersByAnchor) {
    if (centers.length !== markCounts.get(anchor) + 1 ||
        centers.some(i => !completeCenters.has(i) || !isCentered(strokes[i]))) continue;

    // The old editor used the last segment's direction for the shared ford.
    // A reversed copy thus has opposite banks but the same center direction.
    // Separate roads have independent centers. Without one clear pair, keep all.
    const pairs = [];
    for (let j = 1; j < centers.length; j++) {
      const first = centers[j - 1], copy = centers[j];
      const start = strokes[first - 1].points[0], end = strokes[first + 1].points[1];
      const [a, b] = strokes[first].points, [c, d] = strokes[copy].points;
      if (samePoint(start, strokes[copy + 1].points[1]) && samePoint(end, strokes[copy - 1].points[0]) &&
          distance(start, a) > distance(start, b) && distance(start, c) > distance(start, d)) {
        pairs.push([first, copy]);
      }
    }
    if (pairs.length === 1) duplicates.push(pairs[0]);
  }
  return duplicates;
}

function alignFordGroup(strokes, index, replacements) {
  const [before, ford, after] = [strokes[index - 1], strokes[index], strokes[index + 1]];
  const start = before.points[0], end = after.points[1];
  const [a, b] = ford.points;
  // Keep the first direction so a trail approaches from the same bank as in
  // the editor, with the gap endpoints ordered along that direction.
  const [near, far] = distance(start, a) <= distance(start, b) ? [a, b] : [b, a];
  replacements.set(index - 1, {...before, points: [start, near]});
  replacements.set(index, {...ford, points: [near, far]});
  replacements.set(index + 1, {...after, points: [far, end]});
}

function restoreLegacyFordStrokes(strokes, marks) {
  const markCounts = new Map();
  for (const {kind, x, y} of marks) {
    if (kind !== 'ford') continue;
    const key = fordAnchor([x, y]);
    markCounts.set(key, (markCounts.get(key) ?? 0) + 1);
  }
  const groups = new Map();
  const matched = new Set();
  const completeCenters = new Set();
  for (let i = 1; i < strokes.length - 1; i++) {
    const [before, ford, after] = [strokes[i - 1], strokes[i], strokes[i + 1]];
    if (!ford.crossing || !ford.faded || (ford.kind !== 'road' && ford.kind !== 'trail') ||
        matched.has(i - 1) ||
        ford.points.length !== 2 || ford.kind !== before.kind || ford.width !== before.width ||
        !samePoint(before.points[1], ford.points[0]) || !samePoint(after.points[0], ford.points[1])) continue;
    const key = fordApproachKey(before, after);
    if (!key) continue;
    const indices = groups.get(key) ?? [];
    indices.push(i);
    groups.set(key, indices);
    matched.add(i - 1).add(i).add(i + 1);
    completeCenters.add(i);
  }

  // Some snapshots were resaved after an earlier fix dropped the second center.
  // In that form its two approaches still follow one another in the saved array.
  const loosePairs = new Map();
  for (let i = 0; i < strokes.length - 1; i++) {
    if (matched.has(i) || matched.has(i + 1)) continue;
    const key = fordApproachKey(strokes[i], strokes[i + 1]);
    if (!groups.has(key)) continue;
    const indices = loosePairs.get(key) ?? [];
    indices.push(i);
    loosePairs.set(key, indices);
    i++;
  }
  mergeMixedFordGroups(strokes, groups, loosePairs, markCounts);

  const replacements = new Map();
  const removed = new Set();
  for (const [first, copy] of findOverlappingFordCopies(strokes, completeCenters, markCounts)) {
    alignFordGroup(strokes, first, replacements);
    removed.add(copy - 1).add(copy).add(copy + 1);
  }
  for (const [key, [first, ...copies]] of groups) {
    const peers = loosePairs.get(key) ?? [];
    const ford = strokes[first];
    if (markCounts.get(fordAnchor(ford.crossing)) > 1 || (!copies.length && !peers.length) ||
        copies.some(i => !samePoint(ford.crossing, strokes[i].crossing))) continue;
    alignFordGroup(strokes, first, replacements);
    for (const i of copies) removed.add(i - 1).add(i).add(i + 1);
    for (const i of peers) removed.add(i).add(i + 1);
  }

  // Keep the earlier center-only repair for snapshots missing full approaches.
  const seen = new Set();
  const restored = [];
  for (const [index, stroke] of strokes.entries()) {
    if (removed.has(index)) continue;
    const route = replacements.get(index) ?? stroke;
    const {kind, width, faded, solid, crossing, points} = route;
    if (isRoadCrossing(route) && points.length === 2 && !(markCounts.get(fordAnchor(crossing)) > 1)) {
      const key = JSON.stringify([kind, width, faded, solid, crossing, undirectedEnds(points)]);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    restored.push(route);
  }
  return restored;
}

export function readMarks(marks) {
  if (!Array.isArray(marks)) throw new Error('Invalid marks');
  return marks.map(({kind, x, y, visibilityKey}) => {
    if (!markKinds.has(kind) || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid map mark');
    return {kind, x, y, ...(isVisibilityKey(visibilityKey) && {visibilityKey})};
  });
}

export function readMasterLines(lines) {
  if (lines === undefined) return undefined;
  if (!Array.isArray(lines)) throw new Error('Invalid master map artwork');
  return lines.map(({kind, from, to, stroke}) => {
    const validStroke = kind === 'kingdom' ? /^hsl\([0-9]+ 65% 68%\)$/.test(stroke)
      : kind === 'obstacle' && stroke === '#a95650';
    if (!validStroke || !finitePoint(from) || !finitePoint(to)) throw new Error('Invalid master map line');
    return {kind, from, to, stroke};
  });
}

function hexPolygon({q, r}) {
  const {x, y} = toPixel(q, r);
  return getHexPolygonPoints(x, y, HEX_SIZE);
}

function edgeSide(from, to, x, y) {
  return (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
}

function containsPoint(hex, x, y) {
  return hex.every((from, i) => edgeSide(from, hex[(i + 1) % hex.length], x, y) >= -epsilon);
}

export function marksAt(marks, position) {
  const hex = hexPolygon(position);
  return marks.filter(({x, y}) => containsPoint(hex, x, y));
}

// Intersect each segment with the six half planes of the current hex.
function clipSegment(a, b, polygon) {
  let start = 0, end = 1;
  for (let i = 0; i < polygon.length; i++) {
    const from = polygon[i], to = polygon[(i + 1) % polygon.length];
    const da = edgeSide(from, to, ...a);
    const db = edgeSide(from, to, ...b);
    if (da < -epsilon && db < -epsilon) return null;
    if (da < -epsilon) start = Math.max(start, da / (da - db));
    if (db < -epsilon) end = Math.min(end, da / (da - db));
    if (end <= start) return null;
  }
  const pointAt = t => t === 0 ? a : t === 1 ? b :
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const first = pointAt(start), last = pointAt(end);
  return samePoint(first, last) ? null : [first, last];
}

function routeSections(route, sections) {
  const result = [];
  const dashed = route.kind === 'trail' && !route.solid;
  let dashOffset = route.dashOffset ?? trailInitialDashOffset;
  let current = null;
  for (let i = 1; i < route.points.length; i++) {
    const from = route.points[i - 1], to = route.points[i];
    const segmentOffset = dashOffset;
    if (dashed) dashOffset = (dashOffset + distance(from, to)) % trailDashPeriod;
    const parts = sections(from, to);
    for (const [first, last] of parts) {
      if (current && samePoint(from, first) && samePoint(current.at(-1), first)) current.push(last);
      else {
        current = [first, last];
        // Retain only the phase needed to draw the allowed stroke.
        const phase = dashed ? (segmentOffset + distance(from, first)) % trailDashPeriod : undefined;
        result.push({...route, points: current, ...(Number.isFinite(phase) ? {dashOffset: phase} : {})});
      }
    }
    if (!parts.length || !samePoint(parts.at(-1)[1], to)) current = null;
  }
  return result;
}

// Short river symbols belong to their anchor on the hex edge, like crossings.
function symbolAnchor(route) {
  if (route.kind !== 'rapid' && route.kind !== 'river-arrow') return;
  const [[x1, y1], [x2, y2]] = route.points;
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}

const cellKey=({q,r})=>q+','+r;
const edgeSection=edge=>edge.replace(/\./g,'d').replace(/\|/g,'_');
// Identify a whole authored water edge by topology, not by whether its curved
// painted stroke happens to lie inside the geometric hex polygon.
function waterSection(item) {
  const id=item.visibilityKey;
  if(typeof id!=='string')return null;
  if(id.startsWith('shore:'))return {kind:'shore',id:id.slice(6)};
  if(!['river','river-arrow','rapid'].includes(item.kind))return null;
  const match=/^river:[^:]+:(-?\d+(?:d\d+)?,-?\d+(?:d\d+)?_-?\d+(?:d\d+)?,-?\d+(?:d\d+)?)(?::[^:]+)?$/.exec(id);
  return match?{kind:'river',id:match[1]}:null;
}
function waterEdgeOfHex(item,position){
  const section=waterSection(item);
  if(!section)return null;
  if(section.kind==='shore')return section.id.split('_').includes(cellKey(position));
  return getHexEdgesAsVertexPairs(position).some(edge=>edgeSection(edge.edgeKey)===section.id);
}
// Automatic rivers and shorelines are shown only on shared boundaries of
// two displayed hexes. A deliberately shown/pinned object is a GM exception.
export function interiorWaterArtwork(cells,items,overrides={},position=null){
  const visible=new Set(cells.map(cellKey)),interior=new Set();
  for(const cell of cells)for(const edge of getHexEdgesAsVertexPairs(cell)){
    if(visible.has(cellKey(edge.neighborHex)))interior.add(edgeSection(edge.edgeKey));
  }
  const localEdges=new Set(position?getHexEdgesAsVertexPairs(position).map(edge=>edgeSection(edge.edgeKey)):[]);
  return items.filter(item=>{
    if(overrides[item.visibilityKey]==='hide')return false;
    if(['show','pin'].includes(overrides[item.visibilityKey]))return true;
    const section=waterSection(item);
    if(!section)return true; // legacy/unsectioned artwork keeps geometric clipping
    if(section.kind==='shore')return section.id.split('_').every(coord=>visible.has(coord))||Boolean(position&&section.id.split('_').includes(cellKey(position)));
    return interior.has(section.id)||localEdges.has(section.id);
  });
}
// Extend only a road/trail that really intersects the current hex, for a
// few pixels into visible adjacent cells. Clip the extension to authorized
// terrain so it cannot trace a hidden route across unobserved hexes.
function shortRoadContinuation(route,position,visibleNeighbors,bridge=false){
  const current=hexPolygon(position);
  if(!route.points.slice(1).some((b,i)=>clipSegment(route.points[i],b,current)))return null;
  const center=toPixel(position.q,position.r);
  const expanded=getHexPolygonPoints(center.x,center.y,HEX_SIZE*(bridge?1.5:1.25));
  const allowed=[current,...visibleNeighbors.filter(p=>cellKey(p)!==cellKey(position)&&
    Math.max(Math.abs(p.q-position.q),Math.abs(p.r-position.r),Math.abs(p.q-position.q+p.r-position.r))===1).map(hexPolygon)];
  return routeSections(route,(a,b)=>{
    const segment=clipSegment(a,b,expanded);
    if(!segment)return [];
    const dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy;
    if(!len2)return [];
    const offset=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len2;
    const intervals=allowed.flatMap(poly=>{
      const clipped=clipSegment(segment[0],segment[1],poly);
      return clipped?[[offset(clipped[0]),offset(clipped[1])]]:[];
    }).sort((u,v)=>u[0]-v[0]);
    const merged=[];
    for(const pair of intervals){
      const last=merged.at(-1);
      if(last&&pair[0]<=last[1]+epsilon)last[1]=Math.max(last[1],pair[1]);
      else merged.push([...pair]);
    }
    const point=t=>[a[0]+t*dx,a[1]+t*dy];
    return merged.map(([s,e])=>[point(s),point(e)]);
  });
}
export function routesAt(routes, position, visibleMarks,{wholeWaterEdges=false,roadStubNeighbors}={}) {
  const polygon = hexPolygon(position);
  const crossings = new Set(visibleMarks.filter(mark => mark.kind !== 'waterfall')
    .map(({kind, x, y}) => `${kind}:${x},${y}`));
  return routes.flatMap(route => {
    if(wholeWaterEdges){
      const onEdge=waterEdgeOfHex(route,position);
      if(onEdge!==null)return onEdge?[route]:[];
    }
    if (route.crossing) {
      const kind = route.kind === 'rail' ? 'bridge' : route.kind === 'ferry' ? 'ferry' : 'ford';
      return crossings.has(`${kind}:${route.crossing.join(',')}`) ? [route] : [];
    }
    const anchor = symbolAnchor(route);
    if (anchor) return containsPoint(polygon, ...anchor) ? [route] : [];
    if(roadStubNeighbors&&['road','trail'].includes(route.kind)){
      const bridge=visibleMarks.some(mark=>mark.kind==='bridge'&&typeof mark.visibilityKey==='string'&&mark.visibilityKey.replace(/:bridge$/,'')===route.visibilityKey);
      const extension=shortRoadContinuation(route,position,roadStubNeighbors,bridge);
      if(extension)return extension;
    }
    return routeSections(route, (a, b) => {
      const inside = clipSegment(a, b, polygon);
      return inside ? [inside] : [];
    });
  });
}

export function artworkOutside(area, position, keep) {
  const polygon = hexPolygon(position);
  const marks = area.marks.filter(mark => keep(mark) || !containsPoint(polygon, mark.x, mark.y));
  const routes = area.routes.flatMap(route => {
    if (keep(route)) return [route];
    const anchor = route.crossing ?? symbolAnchor(route);
    if (anchor) return containsPoint(polygon, ...anchor) ? [] : [route];
    let overlaps = false;
    const outside = routeSections(route, (a, b) => {
      const inside = clipSegment(a, b, polygon);
      if (!inside) return [[a, b]];
      overlaps = true;
      const [first, last] = inside;
      return [[a, first], [last, b]].filter(([from, to]) => !samePoint(from, to));
    });
    return overlaps ? outside : [route];
  });
  return {...area, marks, routes};
}

// A remembered polyline may have been clipped again when an adjacent hex
// was revisited. Match its surviving segments against the upstream stroke.
export function routeCovers(route, remembered) {
  if (route.kind !== remembered.kind || route.width !== remembered.width ||
      route.faded !== remembered.faded || route.solid !== remembered.solid ||
      route.arrowSize !== remembered.arrowSize || Boolean(route.crossing) !== Boolean(remembered.crossing) ||
      (route.crossing && !samePoint(route.crossing, remembered.crossing))) return false;
  if (route.crossing || symbolAnchor(route)) {
    return route.points.length === remembered.points.length &&
      route.points.every((point, i) => samePoint(point, remembered.points[i]));
  }
  const offsetOnSegment = (point, from, to) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const [px, py] = [point[0] - from[0], point[1] - from[1]];
    const length = Math.hypot(dx, dy);
    if (length < epsilon) return samePoint(point, from) ? 0 : NaN;
    const along = (dx * px + dy * py) / length;
    return Math.abs(dx * py - dy * px) / length < epsilon &&
      along >= -epsilon && along <= length + epsilon ? along : NaN;
  };
  const dashed = route.kind === 'trail' && !route.solid;
  let routeLength = route.dashOffset ?? trailInitialDashOffset;
  const segments = route.points.slice(1).map((to, i) => {
    const from = route.points[i];
    const offset = routeLength;
    routeLength += distance(from, to);
    return {from, to, offset};
  });
  let observedLength = remembered.dashOffset ?? trailInitialDashOffset;
  for (let i = 1; i < remembered.points.length; i++) {
    const start = remembered.points[i - 1], end = remembered.points[i];
    const matches = segments.some(({from, to, offset}) => {
      const first = offsetOnSegment(start, from, to), last = offsetOnSegment(end, from, to);
      if (!Number.isFinite(first) || !Number.isFinite(last)) return false;
      if (!dashed) return true;
      // Reversed or differently phased dashes can overlap the same line
      // without being the same observed approach.
      const delta = offset + first - observedLength;
      return last > first && Math.abs(delta - Math.round(delta / trailDashPeriod) * trailDashPeriod) < epsilon;
    });
    if (!matches) return false;
    observedLength += distance(start, end);
  }
  return true;
}

// A fullness edit can change the paint and the size of a symbol without
// moving its physical river edge. This comparison never substitutes new art.
export function resizedRiverCovers(route, remembered) {
  if (!route.visibilityKey?.startsWith('river:') || route.kind !== remembered.kind) return false;
  if (route.kind === 'river') return routeCovers({...route, width: remembered.width}, remembered);
  const anchor = symbolAnchor(route);
  if (!anchor || !samePoint(anchor, symbolAnchor(remembered))) return false;
  const unitDirection = ([from, to]) => {
    const length = distance(from, to);
    return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  };
  return samePoint(unitDirection(route.points), unitDirection(remembered.points));
}

// Group explicitly disclosed artwork by hex so revisiting one section can
// replace that section without refreshing still-hidden geometry elsewhere.
export function artworkAtCells(cells, {pois, marks, routes}) {
  const poiByCell = Map.groupBy(pois, ({q, r}) => `${q},${r}`);
  const candidates = new Map();
  const add = (coord, group, artwork) => {
    if (!candidates.has(coord)) candidates.set(coord, {pois: poiByCell.get(coord) ?? [], marks: new Set(), routes: new Set()});
    candidates.get(coord)[group].add(artwork);
  };
  const index = (points, group, item) => {
    const [a, b = a] = points;
    const r0 = Math.ceil((Math.min(a[1], b[1]) - HEX_SIZE) / (1.5 * HEX_SIZE));
    const r1 = Math.floor((Math.max(a[1], b[1]) + HEX_SIZE) / (1.5 * HEX_SIZE));
    const width = Math.sqrt(3) * HEX_SIZE;
    // Range over stored cells for very long strokes. Bounds come from map
    // artwork and are never used to allocate an unbounded coordinate grid.
    if (r1 - r0 > cells.size || Math.abs(a[0] - b[0]) / width > cells.size ||
        !Number.isSafeInteger(r0) || !Number.isSafeInteger(r1)) {
      for (const coord of cells.keys()) add(coord, group, item);
      return;
    }
    for (let r = r0; r <= r1; r++) {
      const q0 = Math.ceil(Math.min(a[0], b[0]) / width - r / 2 - .5000001);
      const q1 = Math.floor(Math.max(a[0], b[0]) / width - r / 2 + .5000001);
      if (!Number.isSafeInteger(q0) || !Number.isSafeInteger(q1)) continue;
      for (let q = q0; q <= q1; q++) {
        const coord = `${q},${r}`;
        if (cells.has(coord)) add(coord, group, item);
      }
    }
  };
  for (const coord of poiByCell.keys()) candidates.set(coord, {pois: poiByCell.get(coord), marks: new Set(), routes: new Set()});
  for (const mark of marks) index([[mark.x, mark.y]], 'marks', mark);
  for (const route of routes) {
    for (let i = 1; i < route.points.length; i++) index([route.points[i - 1], route.points[i]], 'routes', route);
  }
  return [...candidates].flatMap(([coord, area]) => {
    const position = cells.get(coord);
    const marks = marksAt([...area.marks], position);
    const routes = routesAt([...area.routes], position, marks);
    return area.pois.length || marks.length || routes.length ? [[coord, {pois: area.pois, marks, routes}]] : [];
  });
}
