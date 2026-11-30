import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from '../vtt-accept-f11/node_modules/playwright/index.mjs';
import {startEditorPreview} from '../vtt-accept-f11/scripts/vtt-preview/editor.mjs';

const fixture = new URL('../vtt-accept-f11/test/fixtures/e5-river-editor.json', import.meta.url);
const preview = await startEditorPreview({playerPort:0});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true});
const samples = [];
try {
  for (const duplicate of [false,true]) {
    const masterContext = await browser.newContext({viewport:{width:1100,height:690}});
    const guestContext = await browser.newContext({viewport:{width:950,height:690},deviceScaleFactor:3});
    try {
      const editor = await masterContext.newPage();
      const guest = await guestContext.newPage();
      await editor.goto(preview.editorUrl);
      await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
      const save = JSON.parse(await readFile(fixture,'utf8'));
      const startingHex = save.ui.selectedHex;
      const first = save.map.roads[0].segments[0];
      assert.equal(save.map.crossings[0].kind, 'ford');
      if (duplicate) save.map.roads[0].segments.push({...first, from:first.to, to:first.from});
      await editor.locator('input[type=file]').setInputFiles({
        name:'ford-legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))
      });
      await editor.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
      const [master] = await Promise.all([editor.waitForEvent('popup'),
        editor.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click()]);
      const invitation = master.locator('#join');
      await invitation.waitFor();
      const response = await guest.goto(await invitation.getAttribute('href'));
      assert.equal(response.status(),200);
      await guest.waitForFunction(() => document.querySelector('#position')?.value==='0,0');
      const stats = await guest.evaluate(async () => {
        const room = await fetch('/state',{headers:{'x-preview-room':location.pathname}}).then(r => r.json());
        const lines = [...document.querySelectorAll('#map [data-route-kind="road"].route-faded')];
        const segments = room.routes.filter(route => route.kind==='road' && route.crossing && route.faded);
        const normalize = points => points.map(pair => pair.map(value => Math.round(value * 1000)).join(',')).sort().join(';');
        return {position:document.querySelector('#position').value,
          fordMarks:room.marks.filter(mark => mark.kind==='ford').length,
          fordApproaches:segments.length, uniqueFordApproaches:new Set(segments.map(route => normalize(route.points))).size,
          renderedLines:lines.length, opacity:lines[0] && getComputedStyle(lines[0]).opacity};
      });
      const tiles = await Promise.all(['0,0','1,0'].map(hex =>
        guest.locator('polygon[data-cell="'+hex+'"]').boundingBox()));
      const x = Math.floor(Math.min(...tiles.map(tile => tile.x))) - 5;
      const y = Math.floor(Math.min(...tiles.map(tile => tile.y))) - 5;
      const width = Math.ceil(Math.max(...tiles.map(tile => tile.x+tile.width))-x) + 5;
      const height = Math.ceil(Math.max(...tiles.map(tile => tile.y+tile.height))-y) + 5;
      await guest.screenshot({path:join(import.meta.dirname,'screens','ford-'+(duplicate?'duplicate':'control')+'.jpg'),
        clip:{x,y,width,height},quality:95});
      samples.push({duplicate,startingHex,...stats});
    } finally {
      await guestContext.close();
      await masterContext.close();
    }
  }
  assert.equal(samples[0].fordMarks,1);
  assert.equal(samples[1].fordMarks,1);
  assert.equal(samples[0].fordApproaches,samples[0].uniqueFordApproaches);
  assert.equal(samples[1].uniqueFordApproaches,samples[0].uniqueFordApproaches);
  assert.equal(samples[1].fordApproaches,samples[0].fordApproaches*2);
  assert.equal(samples[1].renderedLines,samples[0].renderedLines*2);
  console.log(JSON.stringify({fixture:'e5-river-editor.json',samples,expected:'a repeated legacy edge renders once'}));
} finally {
  await browser.close();
  await preview.close();
}
