function createExportSvgClone(svg: SVGSVGElement, styles: string, {
  includeCandidates = false,
  backgroundFill = pngBackground
} = {}): SVGSVGElement {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(includeCandidates ? '[data-editor-only]:not([data-editor-only="candidate"])' : '[data-editor-only]')
    .forEach(node => node.remove());
  const viewBox = clone.viewBox.baseVal;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(viewBox.width));
  clone.setAttribute('height', String(viewBox.height));
  clone.style.width = '';
  clone.style.height = '';
  clone.style.transform = '';
  clone.style.willChange = '';

  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = styles;
  clone.insertBefore(style, clone.firstChild);

  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('x', String(viewBox.x));
  background.setAttribute('y', String(viewBox.y));
  background.setAttribute('width', String(viewBox.width));
  background.setAttribute('height', String(viewBox.height));
  background.setAttribute('fill', backgroundFill);
  clone.insertBefore(background, style.nextSibling);

  return clone;
}

export async function prepareRasterSnapshot(svg: SVGSVGElement, styles: string): Promise<SVGSVGElement> {
  const clone = createExportSvgClone(svg, styles, {
    includeCandidates: true,
    backgroundFill: getComputedStyle(svg).backgroundColor
  });
  shareExportEngravings(clone);
  await inlineExportImageHrefs(clone);
  return clone;
}

// The fine grid repeats full-size source PNGs thousands of times. Embed each
// distinct engraving once and preserve its original position and transform.
function shareExportEngravings(svg: SVGSVGElement): void {
  const engravings = [...svg.querySelectorAll<SVGImageElement>('image.terrain-engraving')];
  if (!engravings.length) return;
  const namespace = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(namespace, 'defs');
  svg.prepend(defs);
  const references = new Map<string,string>();
  for (const image of engravings) {
    const href = image.getAttribute('href');
    if (!href) continue;
    let reference = references.get(href);
    if (!reference) {
      reference = `export-engraving-${references.size}`;
      references.set(href,reference);
      const source = document.createElementNS(namespace,'image');
      source.setAttribute('id',reference);
      source.setAttribute('href',href);
      source.setAttribute('width','1');
      source.setAttribute('height','1');
      source.setAttribute('preserveAspectRatio','none');
      defs.append(source);
    }
    const use = document.createElementNS(namespace,'use');
    const x = image.getAttribute('x'), y = image.getAttribute('y');
    const width = image.getAttribute('width'), height = image.getAttribute('height');
    const placement = `translate(${x} ${y}) scale(${width} ${height})`;
    const rotation = image.getAttribute('transform');
    use.setAttribute('transform',rotation ? `${rotation} ${placement}` : placement);
    use.setAttribute('href',`#${reference}`);
    image.replaceWith(use);
  }
}

export type PngExportFailure = 'read-image' | 'load-image' | 'prepare-svg' | 'canvas' | 'create-png';
export class PngExportError extends Error {
  readonly code: PngExportFailure;
  readonly asset?: string;

  constructor(code: PngExportFailure, asset?: string) {
    super(`PNG export: ${code}`);
    this.code = code;
    this.asset = asset;
  }
}
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new PngExportError('read-image'));
    reader.readAsDataURL(blob);
  });
}

async function inlineExportImageHrefs(svg: SVGSVGElement): Promise<void> {
  const cache = new Map<string, Promise<string>>();
  const images = Array.from(svg.querySelectorAll('image'));

  await Promise.all(images.map(async (image) => {
    const href = image.getAttribute('href') ?? image.getAttribute('xlink:href');
    if (!href || href.startsWith('data:')) return;

    const absoluteHref = new URL(href, window.location.href).toString();
    let pendingDataUrl = cache.get(absoluteHref);
    if (!pendingDataUrl) {
      pendingDataUrl = fetch(absoluteHref).then(async (response) => {
        if (!response.ok) throw new Error('Image request failed');
        const blob = await response.blob();
        if (href.startsWith('/terrain/engravings/')) {
          const decoded = await createImageBitmap(blob);
          decoded.close();
        }
        return blobToDataUrl(blob);
      }).catch(() => {
        throw new PngExportError('load-image',new URL(absoluteHref).pathname.split('/').pop());
      });
      cache.set(absoluteHref, pendingDataUrl);
    }

    const dataUrl = await pendingDataUrl;
    image.setAttribute('href', dataUrl);
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', dataUrl);
  }));
}

export async function createMapPng(svg: SVGSVGElement, options: MapPngOptions): Promise<Blob> {
  const scale = 2;
  const clone = await addLegend(createExportSvgClone(svg, options.styles ?? ''), options, scale);
  shareExportEngravings(clone);
  await inlineExportImageHrefs(clone);
  const viewBox = clone.viewBox.baseVal;
  const svgText = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();
    image.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new PngExportError('prepare-svg'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewBox.width * scale));
    canvas.height = Math.max(1, Math.ceil(viewBox.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new PngExportError('canvas');
    context.fillStyle = pngBackground;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PngExportError('create-png'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type Language = 'ru' | 'en';
type Label = Record<Language, string>;
type MapPngOptions = {
  language: Language;
  styles?: string;
  terrainLabel: (id: string) => string;
};
type LegendEntry = {label: string; sample: SVGElement; illustrated?: boolean};

const namespace = 'http://www.w3.org/2000/svg';
const pngBackground = '#0c1423';

const terrainLabels: Record<string, Label> = {
  lake: {ru: 'Озеро', en: 'Lake'},
  sea: {ru: 'Море', en: 'Sea'},
  deep_sea: {ru: 'Глубокое море', en: 'Deep sea'}
};
const featureLabels = {
  river: {ru: 'Река', en: 'River'},
  shore: {ru: 'Берег озера', en: 'Lake shore'},
  road: {ru: 'Дорога', en: 'Road'},
  trail: {ru: 'Тропа', en: 'Trail'},
  bridge: {ru: 'Мост', en: 'Bridge'},
  ford: {ru: 'Брод', en: 'Ford'},
  ferry: {ru: 'Переправа', en: 'Ferry'},
  rapid: {ru: 'Пороги', en: 'Rapids'},
  waterfall: {ru: 'Водопад', en: 'Waterfall'},
  'river-arrow': {ru: 'Течение реки', en: 'River flow'},
  'local-place': {ru: 'Местный объект', en: 'Local place'},
  border: {ru: 'Граница владения', en: 'Domain border'},
  obstacle: {ru: 'Препятствие', en: 'Obstacle'}
} satisfies Record<string, Label>;
type Feature = keyof typeof featureLabels;

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const element = document.createElementNS(namespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function imageSample(source: SVGImageElement, size: number) {
  const width = source.width.baseVal.value, height = source.height.baseVal.value;
  const scale = size / Math.max(width, height, 1);
  return shape('image', {
    href: source.getAttribute('href') ?? '',
    x: (32 - width * scale) / 2, y: (32 - height * scale) / 2,
    width: width * scale, height: height * scale
  });
}

function routeSample(kind: 'road' | 'trail', sources: NodeListOf<SVGElement>) {
  const styles = new Map<string, Record<string, string>>();
  for (const source of sources) {
    const ford = source.classList.contains(`${kind}-line--ford`);
    const explicit = source.hasAttribute('data-route-kind');
    const dash = source.style.strokeDasharray || source.getAttribute('stroke-dasharray') ||
      (kind === 'trail' && !ford && !explicit ? '4.04145 4.04145' : 'none');
    const style = {
      stroke: source.style.stroke || source.getAttribute('stroke') || '#8b6a3f',
      'stroke-width': source.style.strokeWidth || source.getAttribute('stroke-width') || (kind === 'trail' ? '2.25' : '3'),
      'stroke-linecap': source.style.strokeLinecap || source.getAttribute('stroke-linecap') ||
        (kind === 'trail' || explicit ? 'butt' : 'round'),
      'stroke-dasharray': dash,
      opacity: source.style.opacity || source.getAttribute('opacity') || (ford ? '0.42' : '1')
    };
    styles.set(JSON.stringify(style), style);
  }
  const sample = shape('g', {});
  for (const [index, style] of [...styles.values()].entries()) {
    const y = 32 * (index + 1) / (styles.size + 1);
    sample.append(shape('line', {x1: 3, y1: y, x2: 29, y2: y, ...style}));
  }
  return sample;
}

function featureSample(kind: Feature, source: SVGElement) {
  const sample = shape('g', {});
  const stroke = source.style.stroke || source.getAttribute('stroke');
  const water = kind === 'river' || kind === 'shore';
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, width: number, extra = {}) =>
    shape('line', {x1, y1, x2, y2, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', ...extra});

  switch (kind) {
    case 'waterfall':
      return imageSample(source as SVGImageElement, 18);
    case 'local-place':
      return shape('circle', {cx: 16, cy: 16, r: 3, fill: source.getAttribute('fill') ?? '#fff4ce',
        stroke: source.getAttribute('stroke') ?? '#352b22'});
    case 'bridge':
      sample.append(line(3, 16, 29, 16, '#8b6a3f', 3),
        line(6, 12, 26, 12, '#4f3922', 1.1), line(6, 20, 26, 20, '#4f3922', 1.1));
      break;
    case 'ford':
    case 'ferry':
      sample.append(line(3, 16, 11, 16, '#8b6a3f', 3), line(21, 16, 29, 16, '#8b6a3f', 3));
      if (kind === 'ford') sample.append(line(11, 16, 21, 16, '#8b6a3f', 3, {opacity: .42}));
      else sample.append(shape('path', {d: 'M10 16l3 3h6l3-3-3-3h-6z', stroke: '#f6eed5', fill: 'none'}));
      break;
    case 'shore':
      sample.append(line(3, 16, 29, 16, stroke || '#159dac', 1.6));
      break;
    case 'rapid':
      sample.append(line(13, 11, 11, 21, '#8bdbdd', 1.2), line(21, 11, 19, 21, '#8bdbdd', 1.2));
      break;
    case 'river-arrow':
      sample.append(line(5, 16, 22, 16, '#8bdbdd', 1.2),
        shape('path', {d: 'M21 12l6 4-6 4z', fill: '#8bdbdd'}));
      break;
    default:
      sample.append(line(3, 16, 29, 16, stroke || (water ? '#159dac' : '#8b6a3f'), 3,
        source.getAttribute('stroke-dasharray') ? {'stroke-dasharray': source.getAttribute('stroke-dasharray')!} : {}));
  }
  return sample;
}

const featureSelectors: [Feature, string][] = [
  ['river', '.river-polyline, [data-route-kind="river"]'],
  ['shore', '[data-route-kind="shore"]'],
  ['road', '.road-line, [data-route-kind="road"]'],
  ['trail', '.trail-line, [data-route-kind="trail"]'],
  ['bridge', '.river-crossing--bridge, [data-crossing-kind="bridge"], [data-mark-kind="bridge"]'],
  ['ford', '.river-crossing--ford, [data-crossing-kind="ford"], [data-mark-kind="ford"]'],
  ['ferry', '.river-crossing--ferry, [data-crossing-kind="ferry"], [data-mark-kind="ferry"]'],
  ['river-arrow', '.river-direction-arrow, [data-route-kind="river-arrow"]'],
  ['rapid', '.river-rapid-mark, [data-route-kind="rapid"]'],
  ['waterfall', 'image.river-waterfall, [data-mark-kind="waterfall"] image'],
  ['local-place', '[data-local-place]'],
  ['border', '.kingdom-boundaries line'],
  ['obstacle', '.obstacles-layer line']
];

type PoiCatalog = Record<string, Record<string, {label: Label}>>;
async function readLegend(svg: SVGSVGElement, {language, terrainLabel}: MapPngOptions) {
  const terrain = new Map<string, LegendEntry>();
  const lakeCores = new Set([...svg.querySelectorAll('[data-small-lake-shore-cell]')]
    .map(node => node.getAttribute('data-small-lake-shore-cell')));
  for (const cell of svg.querySelectorAll<SVGPolygonElement>('polygon[data-legend-terrain]')) {
    if (lakeCores.has(cell.parentElement?.getAttribute('data-fine-key') ?? null)) continue;
    const id = cell.dataset.legendTerrain!;
    const art = cell.parentElement?.querySelector<SVGImageElement>('image[data-engraving]:not([visibility="hidden"])');
    const previous = terrain.get(id);
    if (previous && (previous.illustrated || !art)) continue;
    const sample = shape('g', {});
    sample.append(shape('polygon', {points: '16,2 28,9 28,23 16,30 4,23 4,9',
      fill: cell.style.fill || cell.getAttribute('fill') || '#78836b'}));
    if (art) sample.append(imageSample(art, 24));
    terrain.set(id, {label: terrainLabels[id]?.[language] ?? terrainLabel(id), sample, illustrated: !!art});
  }
  const points = new Map<string, LegendEntry>();
  const markers = svg.querySelectorAll<SVGGElement>('[data-engraved-poi], [data-poi]');
  const needsCatalog = [...markers].some(marker => !marker.dataset.legendLabel);
  let catalog: PoiCatalog | undefined;
  if (needsCatalog) {
    const response = await fetch('/poi/v2/manifest.json');
    if (!response.ok) throw new PngExportError('load-image', 'manifest.json');
    catalog = await response.json() as PoiCatalog;
  }
  for (const marker of markers) {
    const icon = marker.querySelector<SVGImageElement>('image');
    if (!icon) continue;
    const href = icon.getAttribute('href') ?? '';
    const category = href.match(/\/poi\/v2\/(land|water)\/([\w-]+)\.svg$/);
    const label = href.endsWith('/water/lair.svg') ? (language === 'ru' ? 'Водное логово' : 'Water lair')
      : marker.dataset.legendLabel || (category && catalog?.[category[1]]?.[category[2]]?.label[language]) ||
        (language === 'ru' ? 'Точка интереса' : 'Point of interest');
    const key = href + '|' + label;
    if (points.has(key)) continue;
    const sample = shape('g', {});
    sample.append(shape('circle', {cx: 16, cy: 16, r: 12,
      fill: marker.querySelector('circle')?.getAttribute('fill') ?? '#d8cfad', stroke: '#f4ecd5'}),
      imageSample(icon, 18));
    points.set(key, {label, sample});
  }
  const sorted = (values: Map<string, LegendEntry>) => [...values.values()]
    .sort((a, b) => a.label.localeCompare(b.label, language));
  const features = featureSelectors.flatMap(([kind, selector]) => {
    if (kind === 'road' || kind === 'trail') {
      const sources = svg.querySelectorAll<SVGElement>(selector);
      return sources.length ? [{label: featureLabels[kind][language], sample: routeSample(kind, sources)}] : [];
    }
    const source = svg.querySelector<SVGElement>(selector);
    return source ? [{label: featureLabels[kind][language], sample: featureSample(kind, source)}] : [];
  });
  return [...sorted(terrain), ...sorted(points), ...features];
}

const padding = 12;
const gap = 8;
const header = 24;
const lineHeight = 16;
const font = '12px system-ui, sans-serif';
const titleSize = 13;
const titleWeight = 700;

function wrapLabel(label: string, context: CanvasRenderingContext2D, width: number) {
  const rows: string[] = [];
  let row = '';
  for (const word of label.split(/\s+/)) {
    const joined = row ? row + ' ' + word : word;
    if (row && context.measureText(joined).width > width) {
      rows.push(row);
      row = word;
    } else row = joined;
  }
  return [...rows, row];
}

function layoutLegend(entries: LegendEntry[], title: string, context: CanvasRenderingContext2D,
  mapWidth: number, mapHeight: number, scale: number) {
  context.font = `${titleWeight} ${titleSize}px system-ui, sans-serif`;
  const titleWidth = Math.ceil(context.measureText(title).width);
  context.font = font;
  const measure = (label: string) => Math.ceil(context.measureText(label).width);
  const longestWord = Math.max(...entries.flatMap(entry => entry.label.split(/\s+/).map(measure)));
  const desired = Math.max(...entries.map(entry => measure(entry.label)));
  const itemWidth = Math.max(longestWord, Math.min(desired, 156)) + 40;
  const items = entries.map(entry => {
    const lines = wrapLabel(entry.label, context, itemWidth - 40);
    return {...entry, lines, height: Math.max(32, lines.length * lineHeight)};
  });
  const assemble = (side: 'bottom' | 'right') => {
    const placements: {item: typeof items[number]; x: number; y: number}[] = [];
    let x = padding, y = padding + header, rowHeight = 0, width = titleWidth + 2 * padding, height = 0;
    for (const item of items) {
      if (side === 'bottom' && x > padding && x + itemWidth + padding > mapWidth) {
        x = padding;
        y += rowHeight + gap;
        rowHeight = 0;
      }
      if (side === 'right' && y > padding + header && y + item.height + padding > mapHeight) {
        x += itemWidth + gap;
        y = padding + header;
      }
      placements.push({item, x, y});
      width = Math.max(width, x + itemWidth + padding);
      height = Math.max(height, y + item.height + padding);
      rowHeight = Math.max(rowHeight, item.height);
      if (side === 'bottom') x += itemWidth + gap;
      else y += item.height + gap;
    }
    const outputWidth = side === 'right' ? mapWidth + gap + width : Math.max(width, mapWidth);
    const outputHeight = side === 'bottom' ? mapHeight + gap + height : Math.max(height, mapHeight);
    const area = Math.ceil(outputWidth * scale) * Math.ceil(outputHeight * scale);
    return {side, placements, width, height, outputWidth, outputHeight, area};
  };
  const below = assemble('bottom'), right = assemble('right');
  return right.area < below.area ? right : below;
}

async function addLegend(svg: SVGSVGElement, options: MapPngOptions, scale: number) {
  const entries = await readLegend(svg, options);
  if (entries.length === 0) return svg;
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new PngExportError('canvas');
  const titleText = options.language === 'ru' ? 'Условные обозначения' : 'Legend';
  const {width, height} = svg.viewBox.baseVal;
  const layout = layoutLegend(entries, titleText, context, width, height, scale);
  const output = shape('svg', {xmlns: namespace, width: layout.outputWidth, height: layout.outputHeight,
    viewBox: `0 0 ${layout.outputWidth} ${layout.outputHeight}`});
  output.append(svg);
  const panel = shape('g', {'data-map-legend': layout.side, transform: layout.side === 'bottom'
    ? `translate(0 ${height + gap})` : `translate(${width + gap} 0)`});
  panel.append(shape('rect', {width: layout.width, height: layout.height, rx: 8, fill: '#172435'}));
  const title = shape('text', {x: padding, y: padding + 13, fill: '#f4f8ff',
    'font-family': 'system-ui, sans-serif', 'font-size': titleSize, 'font-weight': titleWeight});
  title.textContent = titleText;
  panel.append(title);
  for (const {item, x, y} of layout.placements) {
    const group = shape('g', {transform: `translate(${x} ${y})`, 'data-legend-entry': item.label});
    const sample = shape('g', {transform: `translate(0 ${(item.height - 32) / 2})`});
    sample.append(item.sample);
    group.append(sample);
    item.lines.forEach((line, index) => {
      const label = shape('text', {x: 38, y: (item.height - item.lines.length * lineHeight) / 2 + 12 + index * lineHeight,
        fill: '#e5edf6', 'font-family': 'system-ui, sans-serif', 'font-size': 12});
      label.textContent = line;
      group.append(label);
    });
    panel.append(group);
  }
  output.append(panel);
  return output;
}
