import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {build} from 'vite';
import {publicVttAssets,browserAssetSource} from '../vtt-preview/public-assets.mjs';
import {verifyPublicVttAssets} from './verify-public-assets.mjs';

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
const previewSource = new URL('scripts/vtt-preview/',base);
await copyFile(new URL('index.html',previewSource),new URL('vtt-room.page',client));
for (const [path, , file] of publicVttAssets) {
  const source = new URL(file,previewSource),target=new URL(path.slice(1),client);
  await mkdir(new URL('.',target),{recursive:true});
  if(file.endsWith('.ts'))await writeFile(target,browserAssetSource(path,stripTypeScriptTypes(await readFile(source,'utf8'))));
  else await copyFile(source,target);
}
await copyFile(new URL('node_modules/pdfjs-dist/LICENSE',base),new URL('crow-pdf-license.txt',client));
// The Sites deploy cannot proceed if any browser module is missing.
await verifyPublicVttAssets(client);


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
