import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../vtt-first-review/node_modules/playwright/index.mjs';
import {startEditorPreview} from '../vtt-first-review/scripts/vtt-preview/editor.mjs';

const key = '-3,11';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  headless: true,
});
let preview;

const describeMarkers = (page, selector) => page.locator(selector).evaluate(group => {
  const circle = group.querySelector('circle');
  return [...group.querySelectorAll('image')].map(image => ({
    label: image.getAttribute('aria-label'),
    asset: image.getAttribute('href'),
    width: Number(image.getAttribute('width')),
    radius: Number(circle.getAttribute('r')),
  }));
});

try {
  preview = await startEditorPreview();
  const editor = await browser.newPage({viewport: {width: 1120, height: 720}});
  await editor.goto(preview.editorUrl);
  await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
  const fixture = new URL('../vtt-first-review/test/fixtures/lake-reentry-map.json', import.meta.url);
  const save = JSON.parse(await readFile(fixture, 'utf8'));
  save.ui.selectedHex = {q: -3, r: 11};
  await editor.locator('input[type=file]').setInputFiles({
    name: 'lake-reentry-map.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await editor.locator('[data-selected-hex="-3,11"]').waitFor({state: 'attached'});

  const editorMarkers = await describeMarkers(editor, `[data-engraved-poi="${key}"]`);
  const [master] = await Promise.all([
    editor.waitForEvent('popup'),
    editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/}).click(),
  ]);
  const join = master.locator('#join');
  await join.waitFor();
  const link = new URL(await join.getAttribute('href'), preview.roomUrl).href;
  const guests = await Promise.all([
    browser.newPage({viewport: {width: 900, height: 650}}),
    browser.newPage({viewport: {width: 420, height: 700}}),
  ]);
  await Promise.all(guests.map(guest => guest.goto(link)));
  await Promise.all([master, ...guests].map(page => page.waitForFunction(
    expected => document.querySelector('#position')?.value === expected, key,
  )));
  const [masterMarkers, ...guestMarkers] = await Promise.all(
    [master, ...guests].map(page => describeMarkers(page, `[data-poi="${key}"]`)),
  );
  const report = {fixture: 'lake-reentry-map.json', key, editorMarkers, masterMarkers, guestMarkers};
  console.log(JSON.stringify(report, null, 2));
  assert.equal(editorMarkers.length, 1);
  assert.equal(masterMarkers.length, 2);
  for (const markers of guestMarkers) assert.deepEqual(markers, masterMarkers);
  assert.equal(editorMarkers[0].asset, masterMarkers[0].asset);
  assert.ok(masterMarkers[0].width < editorMarkers[0].width);
} finally {
  await browser.close();
  await preview?.close();
}
