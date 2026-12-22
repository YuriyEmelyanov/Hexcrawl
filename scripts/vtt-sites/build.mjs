import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {build} from 'vite';

const base = new URL('../../', import.meta.url);
const poiPaths = ['/poi/v2/unknown.svg'];
for (const layer of ['land', 'water']) {
  const path = '/poi/v2/' + layer + '/';
  const assets = await readdir(new URL('public' + path, base), {withFileTypes: true});
  for (const asset of assets) {
    if (asset.isFile() && asset.name.endsWith('.svg')) poiPaths.push(path + asset.name);
  }
}

process.env.HEXCRAWL_VTT_PREVIEW_URL = '/';
await build({build: {outDir: 'dist/client', emptyOutDir: true}});
const client = new URL('dist/client/', base);
await mkdir(client, {recursive: true});
for (const [from, to] of [
  ['scripts/vtt-preview/index.html', 'vtt-room.page'],
  ['scripts/vtt-preview/hero-player-ui.mjs', 'hero-player-ui.mjs'],
  ['scripts/vtt-preview/hero-identity.mjs', 'hero-identity.mjs'],
  ['scripts/vtt-preview/crow-pt3-base-items.mjs', 'crow-pt3-base-items.mjs'],
  ['scripts/vtt-preview/crow-reference-catalog.mjs', 'crow-reference-catalog.mjs'],
  ['scripts/vtt-preview/crow-pt3-reference-view.mjs', 'crow-pt3-reference-view.mjs'],
  ['scripts/vtt-preview/crow-pt3-trait-effects.mjs', 'crow-pt3-trait-effects.mjs'],
  ['scripts/vtt-preview/crow-pt3-page-bounds.mjs', 'crow-pt3-page-bounds.mjs'],
  ['scripts/vtt-preview/crow-item-activation-text.mjs', 'crow-item-activation-text.mjs'],
  ['scripts/vtt-preview/crow-item-catalogue.mjs', 'crow-item-catalogue.mjs'],
  ['scripts/vtt-preview/item-position.mjs', 'item-position.mjs'],
  ['scripts/vtt-preview/compendium-item.mjs', 'compendium-item.mjs'],
  ['scripts/vtt-preview/crow-pt3-item-notes.mjs', 'crow-pt3-item-notes.mjs'],
  ['scripts/vtt-preview/crow-equipment.mjs', 'crow-equipment.mjs'],
  ['scripts/vtt-preview/crow-trade-ui.mjs', 'crow-trade-ui.mjs'],
  ['scripts/vtt-preview/crow-item-activation.mjs', 'crow-item-activation.mjs'],
  ['scripts/vtt-preview/crow-activation-retry.mjs', 'crow-activation-retry.mjs'],
  ['scripts/vtt-preview/crow-weapon-recipes.mjs', 'crow-weapon-recipes.mjs'],
  ['scripts/vtt-preview/crow-item-icons.mjs', 'crow-item-icons.mjs'],
  ['scripts/vtt-preview/crow-osr-item-art.mjs', 'crow-osr-item-art.mjs'],
  ['scripts/vtt-preview/crow-osr-spell-art.mjs', 'crow-osr-spell-art.mjs'],
  ['scripts/vtt-preview/crow-osr-gear-art.mjs', 'crow-osr-gear-art.mjs'],
  ['scripts/vtt-preview/crow-osr-combat-art.mjs', 'crow-osr-combat-art.mjs'],
  ['node_modules/pdfjs-dist/legacy/build/pdf.min.mjs', 'crow-pdf.min.mjs'],
  ['node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'crow-pdf.worker.min.mjs'],
  ['node_modules/pdfjs-dist/LICENSE', 'crow-pdf-license.txt'],
  ['scripts/vtt-preview/crow-profile-locale.mjs', 'crow-profile-locale.mjs'],
  ['scripts/vtt-preview/crow-pt3.mjs', 'crow-pt3.mjs'],
  ['scripts/vtt-preview/crow-advancement.mjs', 'crow-advancement.mjs'],
  ['scripts/vtt-preview/crow-sheet.mjs', 'crow-sheet.mjs'],
  ['scripts/vtt-preview/crow-packing.mjs', 'crow-packing.mjs'],
  ['scripts/vtt-preview/crow-sheet-edit.mjs', 'crow-sheet-edit.mjs'],
  ['scripts/vtt-preview/crow-mobile-edit.mjs', 'crow-mobile-edit.mjs'],
  ['scripts/vtt-preview/crow-walking.mjs', 'crow-walking.mjs'],
  ['scripts/vtt-preview/crow-wearables.mjs', 'crow-wearables.mjs'],
  ['scripts/vtt-preview/inventory-ui.mjs', 'inventory-ui.mjs'],
  ['scripts/vtt-preview/ui.mjs', 'ui.mjs'],
  ['scripts/vtt-preview/room-view.mjs', 'room-view.mjs'],
  ['scripts/vtt-preview/style.css', 'style.css'],
  ['src/styles.css', 'vtt-app.css'],
  ['src/rendering/engravingCatalog.json', 'engraving-catalog.json']
]) {
  await copyFile(new URL(from, base), new URL(to, client));
}
for (const [from, to] of [
  ['src/rendering/mapPng.ts', 'map-png.mjs'],
  ['src/crowsTransport.ts', 'crow-pet-catalog.mjs'],
  ['src/rendering/terrainNames.ts', 'terrain-names.mjs'],
  ['src/vttPlayerArchive.ts', 'vtt-player-archive.mjs'],
  ['src/vttMapCache.ts', 'vtt-map-cache.mjs'],
  ['src/vttEffectResize.ts', 'vtt-effect-resize.mjs'],
  ['src/vttCalendar.ts', 'vtt-calendar.mjs'],
  ['src/vttHeroAccess.ts', 'vtt-hero-access.mjs'],
  ['src/vttWeather.ts', 'vtt-weather.mjs'],
  ['src/rendering/baseHexArtwork.ts', 'base-hex-artwork.mjs'],
  ['src/rendering/vttMapArtwork.ts', 'vtt-map-artwork.mjs'],
  ['src/rendering/terrainBlend.ts', 'terrain-blend.mjs']
]) {
  const source = await readFile(new URL(from, base), 'utf8');
  await writeFile(new URL(to, client), stripTypeScriptTypes(source));
}

await build({
  configFile: false,
  plugins: [{
    name: 'vtt-sites-artwork',
    resolveId(id) {
      if (id === 'vtt-sites-artwork') return '\0' + id;
    },
    load(id) {
      if (id === '\0vtt-sites-artwork') return 'export const poiPaths = new Set(' + JSON.stringify(poiPaths) + ')';
    }
  }],
  build: {
    ssr: 'scripts/vtt-sites/worker.mjs',
    outDir: 'dist/server',
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: {output: {entryFileNames: 'index.js'}}
  }
});
