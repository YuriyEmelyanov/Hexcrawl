import {compactVttCalendar, readVttCalendar} from '../../src/vttCalendar.ts';
import {clickVttEntry} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
// Exercise the shared room scenario for each supported editor profile.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rename, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {HEX_SIZE, getHexPolygonPoints, toPixel} from '../../src/rendering/baseHexArtwork.ts';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';
import {createGenerationHarness} from '../helpers/generation-harness.mjs';

const scenarios = [
  {mode: 'classic', label: 'Classic'},
  {mode: 'knave', label: 'Classic · Knave 2e', addOn: 'Knave 2e'},
  {mode: 'crows', label: 'Classic · Crows (Cornath)', addOn: 'Crows (Cornath)'},
  {mode: 'mythic', label: 'Mythic Bastionland', fixture: 'terrain-display-map.json'}
];

function terrainSnapshot() {
  const round = n => Math.round(n * 1e5) / 1e5 || 0;
  return [...document.querySelectorAll('polygon[data-hex-key], polygon[data-cell]')].map(polygon => {
    const engraving = polygon.parentElement.querySelector('[data-engraving]');
    const texture = polygon.parentElement.querySelector('.terrain-blend, [data-terrain-blend]');
    const points = polygon.getAttribute('points').split(' ').map(pair => pair.split(',').map(Number));
    const [centerX, centerY] = [0, 1].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    return {
      key: polygon.dataset.hexKey ?? polygon.dataset.cell,
      fill: getComputedStyle(polygon).fill,
      outline: points.map(([x, y]) => [round(x - centerX), round(y - centerY)]),
      engraving: engraving && {
        href: engraving.getAttribute('href'),
        size: ['width', 'height'].map(name => round(Number(engraving.getAttribute(name)))),
        offset: [round(Number(engraving.getAttribute('x')) - centerX),
          round(Number(engraving.getAttribute('y')) - centerY)],
       upright: engraving.hasAttribute('transform')
      },
      texture: texture?.getAttribute('href')
    };
  });
}

function verifyRouteBounds(view) {
  const {x, y} = toPixel(view.position.q, view.position.r);
  const hex = getHexPolygonPoints(x, y, HEX_SIZE);
  function verifyPoint(px, py) {
    for (let i = 0; i < hex.length; i++) {
      const a = hex[i], b = hex[(i + 1) % hex.length];
      assert.ok((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x) >= -1e-6,
        `feature point ${px},${py} falls outside the current hex ${view.position.q},${view.position.r}`);
    }
  }
  for (const route of view.routes) {
    const isArrow = route.kind === 'river-arrow';
    const dashedTrail = route.kind === 'trail' && !route.solid && !route.crossing;
    assert.deepEqual(Object.keys(route).sort(), [
      ...(isArrow ? ['arrowSize'] : []), ...(route.crossing ? ['crossing'] : []),
      ...(dashedTrail ? ['dashOffset'] : []), 'faded', 'kind', 'points', 'solid', 'width'
    ]);
    if (dashedTrail) assert.ok(route.dashOffset >= 0 && route.dashOffset < 2 * 4.04145);
    if (route.crossing) {
      verifyPoint(...route.crossing);
      const crossingKind = route.kind === 'rail' ? 'bridge' : route.kind === 'ferry' ? 'ferry' : 'ford';
      assert.ok(view.marks.some(mark => mark.kind === crossingKind &&
        mark.x === route.crossing[0] && mark.y === route.crossing[1]));
    } else if (isArrow || route.kind === 'rapid') {
      const [[x1, y1], [x2, y2]] = route.points;
      verifyPoint((x1 + x2) / 2, (y1 + y2) / 2);
    } else {
      for (const [px, py] of route.points) verifyPoint(px, py);
    }
  }
  for (const mark of view.marks) {
    assert.deepEqual(Object.keys(mark).sort(), ['kind', 'x', 'y']);
    verifyPoint(mark.x, mark.y);
  }
}

const gameEntry = page => page.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
const invite = page => page.getByRole('link', {name: /^(Ссылка игроков|Player link)$/});
const mapTools = page => page.getByRole('button', {name: /^(Создание карты|Map tools)$/});

async function verifyRollingChatHistory(page, sibling) {
  const chat = page.locator('.vtt-chat');
  const pattern = '**/chat?after=*';
  const {key, cache} = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => /^hexcrawl-chat:[a-f0-9]{64}$/.test(key));
    return {key, cache:JSON.parse(localStorage.getItem(key))};
  });
  const parts = cache.cursor.split(':');
  const sequence = Number(parts.pop());
  const stream = parts.join(':');
  const received = sequence + 1;
  const latest = sequence + 151;
  const eventAt = sequence => ({sequence, stream, at:sequence, role:'master', kind:'message', text:'Событие ' + sequence});
  const caughtUp = page.waitForResponse(response =>
    new URL(response.url()).searchParams.get('after') === stream + ':' + latest);
  await sibling.route(pattern, route => route.abort());
  await page.route(pattern, async route => {
    const after = new URL(route.request().url()).searchParams.get('after');
    if (after === cache.cursor) {
      const newer = {...cache, cursor:stream + ':' + latest,
        events:Array.from({length:150}, (_, i) => eventAt(received + i + 1))};
      await sibling.evaluate(({key, newer}) => localStorage.setItem(key, JSON.stringify(newer)), {key, newer});
      await route.fulfill({json:{cursor:stream + ':' + received, events:[eventAt(received)], gap:false}});
    } else if (after === stream + ':' + received || after === stream + ':' + latest) {
      await route.fulfill({json:{cursor:stream + ':' + latest, events:[], gap:after === stream + ':' + received}});
    } else await route.continue();
  });
  try {
    await caughtUp;
    assert.equal(await chat.locator('li').count(), 150);
    assert.equal(await chat.locator('[role=status]').textContent(), '',
      'evicting a delivered event from the 150-item history does not report it as missed');
  } finally {
    await page.unroute(pattern);
    await sibling.unroute(pattern);
  }
}

// The inline panel proves entry and cache ownership. The older room view is
// opened explicitly here to compare the stored guest artwork with its paired
// master projection, including snapshots written before the editor mode.
async function openArtworkComparison(editor, roomOrigin, launch = gameEntry(editor)) {
  const initialUrl = editor.url();
  const state = editor.waitForResponse(reply => reply.url() === roomOrigin + '/state' &&
    reply.request().method() === 'GET' && reply.ok());
  const [response] = await Promise.all([state, clickVttEntry(editor, launch)]);
  await invite(editor).waitFor();
  assert.equal(editor.url(), initialUrl, 'room entry keeps the editor URL');
  const authorization = (await response.request().allHeaders()).authorization;
  assert.match(authorization, /^Bearer [A-Za-z0-9_-]{32}$/);
  const master = await editor.context().newPage();
  await master.goto(roomOrigin + '/master#' + authorization.slice(7));
  await master.locator('#join').waitFor();
  await mapTools(editor).click();
  return master;
}

async function verifyRoom(browser, {mode, label, addOn, fixture = 'classic-six-regions-seed42.json'}) {
  const privateDir = mode === 'classic' ? await mkdtemp(join(tmpdir(), 'hexcrawl-vtt-')) : null;
  const storagePath = privateDir ? join(privateDir, 'room.json') : undefined;
  let preview;
  const contexts = [];
  const openPage = async viewport => {
    const context = await browser.newContext({viewport});
    contexts.push(context);
    return context.newPage();
  };
  try {
    preview = await startEditorPreview({storagePath});
    const {editorUrl, roomUrl} = preview;
    const editor = await openPage({width: 1120, height: 720});
    await editor.goto(editorUrl);
    const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    await launch.waitFor();
    assert.ok(await launch.isDisabled(), 'the empty editor cannot start a room');
    await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
    const save = JSON.parse(await readFile(new URL('../fixtures/' + fixture, import.meta.url), 'utf8'));
    save.ui.selectedHex = {q: 0, r: 1};
    const rotated = mode === 'mythic';
    save.ui.isMapRotated = rotated;
    save.map.gmNotesByHexKey = {'0,1': 'PRIVATE-EDITOR-FIXTURE'};
    save.map.poiDiscovery = mode === 'mythic' ? {'poi:1:0,1': 'passage'} : {
      'poi:1:0,1': 'interaction', 'poi:1:0,0': 'passage', 'poi:2:1,1': 'exploration'
    };
    await editor.locator('input[type=file]').setInputFiles({name: 'classic-map.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save))});
    await editor.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
    if (addOn) {
      const checkbox = editor.getByRole('checkbox', {name: addOn});
      await checkbox.check();
      assert.ok(await checkbox.isChecked());
    }
    if (process.env.VTT_EVIDENCE_DIR) {
      await editor.screenshot({path: process.env.VTT_EVIDENCE_DIR + '/' + mode + '-editor-entry.jpg', quality: 78});
    }
    const master = await openArtworkComparison(editor, preview.roomUrl, launch);
    await master.locator('#join').waitFor();
    const offeredLink = await master.locator('#join').getAttribute('href');
    const playerUrl = new URL(offeredLink, roomUrl).href;
    assert.equal(new URL(master.url()).origin, roomUrl);
    assert.equal(new URL(editor.url()).origin, editorUrl);
    assert.ok(await editor.locator('[data-selected-hex="0,1"]').count(), 'editor keeps its loaded map');
    const first = await openPage({width: 900, height: 600});
    const second = await openPage({width: 420, height: 700});
    const pages = [master, first, second];
    const waitPosition = q => Promise.all(pages.map(page =>
      page.waitForFunction(expected => document.querySelector('#position').value === expected, q)));
    await Promise.all([first.goto(playerUrl), second.goto(playerUrl)]);
    await waitPosition('0,1');
    if (mode === 'classic') {
      const sibling = await first.context().newPage();
      const chat = page => page.locator('.vtt-chat');
      const chatInput = page => chat(page).getByRole('textbox', {name:'Сообщение'});
      const openChat = async page => {
        await chat(page).locator('summary').click();
        await chat(page).locator('[data-message] button:enabled').waitFor();
      };
      try {
        await sibling.goto(playerUrl);
        await Promise.all([first, sibling, second].map(openChat));
        assert.equal(await first.getByRole('button', {name:'Очистить здесь'}).count(), 0);
        await first.waitForFunction(() => {
          const entry = Object.entries(localStorage).find(([key]) => /^hexcrawl-chat:[a-f0-9]{64}$/.test(key));
          return entry && JSON.parse(entry[1]).cursor;
        });
        await sibling.route('**/chat?after=*', route => route.abort());
        await chatInput(sibling).fill('Черновик в другой вкладке');
        await chatInput(second).fill('Сверяем дорогу перед перезагрузкой');
        await chatInput(second).press('Enter');
        await chat(first).locator('li').filter({hasText:'Сверяем дорогу перед перезагрузкой'}).waitFor();
        await first.reload();
        await openChat(first);
        assert.equal(await chatInput(first).inputValue(), 'Черновик в другой вкладке');
        assert.equal(await chat(first).locator('li').filter({hasText:'Сверяем дорогу перед перезагрузкой'}).count(), 1);

        const laterMessage = 'Сообщение с более ранним временем';
        await first.route('**/chat?after=*', async route => {
          const response = await route.fetch();
          if (!response.ok()) return route.fulfill({response});
          const feed = await response.json();
          for (const event of feed.events) {
            if (event.text === laterMessage) event.at -= 60_000;
          }
          await route.fulfill({response, json:feed});
        });
        const received = chat(first).locator('li').filter({hasText:/Сверяем дорогу перед перезагрузкой|Сообщение с более ранним временем/});
        await chatInput(second).fill(laterMessage);
        await chatInput(second).press('Enter');
        await received.filter({hasText:laterMessage}).waitFor();
        for (const afterReload of [false, true]) {
          if (afterReload) {
            await first.reload();
            await openChat(first);
          }
          assert.deepEqual((await received.allTextContents()).map(row => row.split(': ').at(-1)),
            ['Сверяем дорогу перед перезагрузкой', laterMessage], 'chat history follows the relay sequence despite clock skew');
        }
        await first.unroute('**/chat?after=*');

        await sibling.unroute('**/chat?after=*');
        await chat(sibling).locator('[data-message] button:enabled').waitFor();
        const sendFromOtherBrowser = async text => {
          await chatInput(second).fill(text);
          await chatInput(second).press('Enter');
        };
        const beforeGap = 'Начало общего диапазона';
        const recoveredMessage = 'Событие восстановлено из общего кэша';
        const afterGap = 'Конец общего диапазона';
        const sampledRange = Promise.withResolvers();
        const releaseRange = Promise.withResolvers();
        const nextRange = Promise.withResolvers();
        let heldCursor;
        let resumedCursor;
        await first.route('**/chat?after=*', async route => {
          const response = await route.fetch();
          if (!response.ok()) return route.fulfill({response});
          const feed = await response.json();
          const requested = new URL(route.request().url()).searchParams.get('after');
          if (feed.events.some(event => event.text === beforeGap) && !heldCursor) {
            heldCursor = feed.cursor;
            sampledRange.resolve();
            await releaseRange.promise;
          } else if (heldCursor && requested === heldCursor) {
            // The relay has expired one event which the sibling already saved.
            feed.events = feed.events.filter(event => event.text !== recoveredMessage);
            feed.gap = true;
            resumedCursor = feed.cursor;
          } else if (resumedCursor && requested === resumedCursor) nextRange.resolve();
          await route.fulfill({response, json:feed});
        });
        const rangeTimeout = setTimeout(() => {
          sampledRange.reject(new Error('Initial chat range was not sampled'));
          nextRange.reject(new Error('Resumed chat range did not advance'));
        }, 20_000);
        const rangeProgress = Promise.all([sampledRange.promise, nextRange.promise]);
        rangeProgress.catch(() => {});
        try {
          await Promise.all([sendFromOtherBrowser(beforeGap), sampledRange.promise]);
          await sendFromOtherBrowser(recoveredMessage);
          await chat(sibling).locator('li').filter({hasText:recoveredMessage}).waitFor();
          await sendFromOtherBrowser(afterGap);
          await chat(sibling).locator('li').filter({hasText:afterGap}).waitFor();
          releaseRange.resolve();
          await rangeProgress;
          const rangeRows = chat(first).locator('li').filter({hasText:/Начало общего диапазона|Событие восстановлено из общего кэша|Конец общего диапазона/});
          assert.deepEqual((await rangeRows.allTextContents()).map(row => row.split(': ').at(-1)),
            [beforeGap, recoveredMessage, afterGap]);
          assert.equal(await chat(first).locator('[role=status]').textContent(), '',
            'a proven complete same-stream cache suppresses a relay gap warning');
        } finally {
          clearTimeout(rangeTimeout);
          releaseRange.resolve();
          await first.unroute('**/chat?after=*');
        }
        // The rolling-history scenario advances a synthetic cursor past the live relay.
        // Use another browser context so the restart scenario keeps its real cursor.
        const rolling = await browser.newContext({viewport:{width:900,height:600}});
        try {
          const [rollingPage, rollingSibling] = await Promise.all([rolling.newPage(), rolling.newPage()]);
          await Promise.all([rollingPage, rollingSibling].map(page => page.goto(playerUrl)));
          await Promise.all([rollingPage, rollingSibling].map(openChat));
          await rollingPage.waitForFunction(() => {
            const entry = Object.entries(localStorage).find(([key]) => /^hexcrawl-chat:[a-f0-9]{64}$/.test(key));
            return entry && JSON.parse(entry[1]).cursor;
          });
          await verifyRollingChatHistory(rollingPage, rollingSibling);
        } finally {
          await rolling.close();
        }
        await sibling.route('**/chat?after=*', route => route.abort());
        const beforeRestart = 'Сообщение до перезапуска чата';
        const afterRestart = 'Сообщение после перезапуска чата';
        const missedMessage = 'Событие в недоставленном ответе';
        const olderSample = Promise.withResolvers();
        const deliverOlderSample = Promise.withResolvers();
        await first.route('**/chat?after=*', async route => {
          const response = await route.fetch();
          if (response.ok() && (await response.json()).events.some(event => event.text === beforeRestart)) {
            olderSample.resolve();
            await deliverOlderSample.promise;
          }
          await route.fulfill({response});
        });
        const sampleTimeout = setTimeout(() => olderSample.reject(new Error('Previous relay response was not sampled')), 20_000);
        try {
          await Promise.all([sendFromOtherBrowser(beforeRestart), olderSample.promise]);
          const missedAccepted = second.waitForResponse(response => new URL(response.url()).pathname === '/chat' &&
            response.request().method() === 'POST' && response.request().postDataJSON()?.text === missedMessage && response.ok());
          await sendFromOtherBrowser(missedMessage);
          await missedAccepted;
          await preview.restartRoom();
          await sibling.unroute('**/chat?after=*');
          await chat(sibling).getByRole('status').filter({hasText:'Часть событий пропущена'}).waitFor();
          await sendFromOtherBrowser(afterRestart);
          await chat(sibling).locator('li').filter({hasText:afterRestart}).waitFor();
        } finally {
          clearTimeout(sampleTimeout);
          deliverOlderSample.resolve();
        }
        await chat(first).getByRole('status').filter({hasText:'Часть событий пропущена'}).waitFor();
        const restartRows = chat(first).locator('li').filter({hasText:/Сообщение (до|после) перезапуска чата/});
        for (const afterReload of [false, true]) {
          if (afterReload) {
            await first.reload();
            await openChat(first);
          }
          await restartRows.filter({hasText:beforeRestart}).waitFor();
          await restartRows.filter({hasText:afterRestart}).waitFor();
          assert.equal(await chat(first).locator('li').filter({hasText:missedMessage}).count(), 0);
          assert.deepEqual((await restartRows.allTextContents()).map(row => row.split(': ').at(-1)),
            [beforeRestart, afterRestart], 'an older polled relay stream stays before the new stream');
        }
        await first.unroute('**/chat?after=*');
      } finally {
        await sibling.close();
        for (const page of [first, second]) {
          if (await chat(page).getAttribute('open') !== null) await chat(page).locator('summary').click();
        }
      }
    }
    for (const page of pages) assert.ok((await page.locator('#role').textContent()).includes(label));
    const firstCells = await first.locator('[data-cell]').count();
    const allCells = await master.locator('[data-cell]').count();
    assert.ok(firstCells > 0 && firstCells < allCells, 'player sees only local cells');
    assert.equal(await second.locator('[data-cell]').count(), firstCells);
    for (const guest of [first, second]) assert.equal(await guest.locator('.vtt-camera-tools').count(), 0);
    const snapshotPlayer = () => first.evaluate(async () => {
      const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
      return response.json();
    });
    const snapshotMaster = () => master.evaluate(async () => {
      const response = await fetch('/state', {headers: {
        authorization: 'Bearer ' + sessionStorage.getItem('vtt-preview-master')
      }});
      return response.json();
    });
    const verifyMasterFog = async () => {
      const view = await snapshotMaster();
      const current = new Set(view.currentKeys);
      const history = new Set(view.history);
      const expected = view.cells.flatMap(({q, r}) => {
        const key = `${q},${r}`;
        return current.has(key) ? [] : [[key, history.has(key) ? 'seen' : 'unseen']];
      }).sort();
      const fog = master.locator('[data-master-fog]');
      assert.equal(await fog.count(), 1, 'fog is a separate map layer');
      const layers = await master.locator('#map > g').evaluate(layer => {
        const children = [...layer.children];
        return ['[data-routes]', '.color-hex-grid', '[data-master-fog]', '[data-party]']
          .map(selector => children.findIndex(node => node.matches(selector)));
      });
      assert.ok(layers.every((index, i) => index >= 0 && (i === 0 || index > layers[i - 1])),
        'fog covers the map artwork but leaves the party marker above it');
      const rendered = await fog.locator('[data-fog-cell]').evaluateAll(cells => cells.map(cell =>
        [cell.dataset.fogCell, cell.dataset.fogState]).sort());
      assert.deepEqual(rendered, expected);
      const shades = await fog.locator('[data-fog-state]').evaluateAll(cells =>
        Object.fromEntries(cells.map(cell => [cell.dataset.fogState, Number(getComputedStyle(cell).fillOpacity)])));
      assert.ok(shades.unseen > 0 && shades.unseen < 1, 'the master can still read unseen geography');
      if (shades.seen !== undefined) assert.ok(shades.seen > 0 && shades.seen < shades.unseen);
      for (const player of [first, second]) {
        assert.equal(await player.locator('[data-master-fog]').count(), 0);
        assert.equal(await player.locator('#fog-legend').isVisible(), false);
      }
      assert.equal(await master.locator('#fog-legend').count(), 0, 'fog is shown on the map');
      return {seen: rendered.filter(([,state]) => state === 'seen').length,
        unseen: rendered.filter(([,state]) => state === 'unseen').length,
        current: current.size};
    };
    const verifyCrossingArtwork = async view => {
      const full = await snapshotMaster();
      const permitted = full.routes.filter(route => route.crossing && view.marks.some(mark =>
        mark.kind === (route.kind === 'rail' ? 'bridge' : 'ford') &&
        mark.x === route.crossing[0] && mark.y === route.crossing[1]));
      if (view.marks.some(mark => mark.kind === 'bridge')) {
        assert.equal(permitted.filter(route => route.kind === 'rail').length, 2, 'bridge has two complete rails');
      }
      assert.deepEqual(view.routes.filter(route => route.crossing),
        permitted.map(({visibilityKey, ...route}) => route),
        'player sees complete authorized symbols and no hidden crossing artwork');
    };
    const before = await snapshotPlayer();
    const fogBefore = await verifyMasterFog();
    assert.equal(fogBefore.seen, 0, 'a new room has no previously seen hexes outside current vision');
    assert.deepEqual(Object.keys(before).sort(), ['calendar', 'cells', 'mapMode', 'marks', 'notesRoomId', 'pois', 'position', 'proposal', 'revision', 'rotated', 'routes', 'visibilityMode']);
    const calendar = readVttCalendar(before.calendar);
    assert.equal(calendar?.mode, 'date-time');
    assert.match(calendar.time, /:00$/);
    assert.deepEqual((await snapshotMaster()).calendar, calendar);
    for (const page of pages) {
      const widget = page.locator('[data-vtt-calendar]');
      const compact = compactVttCalendar(calendar, await page.locator('html').getAttribute('lang') === 'en' ? 'en' : 'ru');
      assert.equal(await widget.locator('span').first().textContent(), compact.date);
      assert.equal(await widget.locator('strong').textContent(), compact.time);
    }
    assert.match(before.notesRoomId, /^[0-9a-f]{64}$/);
    assert.equal(before.visibilityMode, 'current');
    assert.equal(before.mapMode, mode);
    const editorIcons = await editor.locator('[data-engraved-poi]').evaluateAll(markers => markers.map(marker => [
      marker.dataset.engravedPoi, marker.querySelector('image').getAttribute('href'), marker.querySelector('circle').getAttribute('fill'),
      marker.querySelector('image').getAttribute('aria-label')
    ]));
    const readIcons = page => page.locator('[data-poi] > image').evaluateAll(icons => icons.map(icon => [
      icon.parentElement.dataset.poi, icon.getAttribute('href'), icon.previousElementSibling.getAttribute('fill'),
      icon.getAttribute('aria-label')
    ]));
    assert.ok(editorIcons.length > 1, 'the imported map has several real points of interest');
    assert.deepEqual((await readIcons(master)).sort(), editorIcons.sort());
    const verifyPoi = async (view, expected) => {
      const icons = expected ? editorIcons.filter(([key]) => key === expected) : [];
      assert.equal(icons.length, expected ? 1 : 0);
      const artwork = view.pois.map(({noteId, ...point}) => {
        assert.match(noteId, /^[0-9a-f-]{36}$/i);
        return point;
      });
      assert.deepEqual(artwork, icons.map(([key, icon, fill, label]) => {
        const [q, r] = key.split(',').map(Number);
        return {q, r, icon, fill, label};
      }));
      for (const page of [first, second]) assert.deepEqual(await readIcons(page), icons);
      if (expected) {
        assert.equal(await first.locator('[data-party]').getAttribute('fill'), 'none');
        const image = await first.request.get(new URL(icons[0][1], roomUrl).href);
        assert.equal(image.status(), 200);
        assert.equal(image.headers()['content-type'], 'image/svg+xml');
      }
    };
    await verifyPoi(before, mode === 'mythic' ? '0,1' : null);
    if (mode === 'mythic') {
      assert.match(await first.locator('[data-poi="0,1"]').getAttribute('transform'), /^rotate\(-90 /);
      const readLines = (page, selector, anchor) => page.locator(selector).evaluateAll((lines, anchor) => {
        const vertices = document.querySelector(anchor).getAttribute('points').split(' ')
          .map(pair => pair.split(',').map(Number));
        const [x, y] = [0, 1].map(axis => vertices.reduce((sum, point) => sum + point[axis], 0) / vertices.length);
        return lines.map(line => {
          const style = getComputedStyle(line);
          const coordinates = ['x1', 'y1', 'x2', 'y2'].map((name, axis) =>
            Math.round((Number(line.getAttribute(name)) - (axis % 2 ? y : x)) * 1000) || 0);
          return {coordinates, stroke: style.stroke, width: style.strokeWidth, dash: style.strokeDasharray};
        });
      }, anchor);
      for (const [editorLayer, roomLayer] of [
        ['.kingdom-boundaries', '[data-master-kingdoms]'], ['.obstacles-layer', '[data-master-obstacles]']
      ]) {
        const editorLines = await readLines(editor, editorLayer + ' > line', 'polygon[data-hex-key="0,1"]');
        assert.ok(editorLines.length > 0, 'the Mythic fixture contains ' + editorLayer);
        assert.deepEqual(await readLines(master, roomLayer + ' > line', 'polygon[data-cell="0,1"]'), editorLines);
        for (const player of [first, second]) assert.equal(await player.locator(roomLayer).count(), 0);
      }
    }
    const editorRoutes = editor.locator('.rivers-layer > polyline.river-polyline, .rivers-layer > .river-direction-arrow, .rivers-layer > .river-rapid-mark, .roads-layer .road-line, .roads-layer .trail-line, .roads-layer .bridge-rail');
    const editorRouteCount = await editorRoutes.count();
    assert.ok(editorRouteCount > 0, 'the imported map has real rivers and routes');
    assert.equal(await master.locator('[data-route-kind]').count(), await editorRoutes.count());
    assert.equal(await first.locator('[data-route-kind]').count(), before.routes.length);
    for (const page of pages) {
      const grid = page.locator('.color-hex-grid');
      assert.equal(await grid.getAttribute('stroke'), await editor.locator('.top-hex-grid > path').getAttribute('stroke'));
      assert.equal(await grid.getAttribute('stroke-opacity'), await editor.locator('.top-hex-grid > path').getAttribute('stroke-opacity'));
      assert.ok((await grid.getAttribute('d')).length > 0);
    }
    const editorMarkCount = await editor.locator('.river-crossing, .river-waterfall').count();
    assert.equal(await master.locator('[data-mark-kind]').count(), editorMarkCount);
    assert.equal(await first.locator('[data-mark-kind]').count(), before.marks.length);
    const markTypes = await master.locator('[data-mark-kind]').evaluateAll(marks => marks.map(mark => mark.dataset.markKind));
    assert.ok(markTypes.includes('bridge'));
    if (mode === 'mythic') {
      assert.ok(markTypes.includes('ferry'));
      assert.ok(markTypes.includes('waterfall'));
      const map = master.locator('#map');
      const frame = () => map.getAttribute('viewBox');
      const countOutside = () => map.evaluate(svg => {
        const box = svg.getBoundingClientRect();
        const layer = svg.querySelector(':scope > g');
        const matrix = layer.getScreenCTM();
        return [...layer.querySelectorAll('[data-cell]')].filter(cell => Array.from(cell.points).some(point => {
          const {x, y} = point.matrixTransform(matrix);
          return x < Math.max(0, box.left) - .5 || x > Math.min(innerWidth, box.right) + .5 ||
            y < Math.max(0, box.top) - .5 || y > Math.min(innerHeight, box.bottom) + .5;
        })).length;
      });
      const fit = await frame();
      assert.equal(await countOutside(), 0, 'full master map fits including the edges');
      await map.hover();
      await master.mouse.wheel(0, -600);
      await master.waitForFunction(original => document.querySelector('#map').getAttribute('viewBox') !== original, fit);
      const zoomed = await frame();
      assert.ok(Number(zoomed.split(' ')[2]) < Number(fit.split(' ')[2]));
      assert.ok(await countOutside() > 0, 'zoomed map can extend beyond the viewport');
      await map.press('ArrowDown');
      assert.notEqual(await frame(), zoomed);
      await master.reload();
      await master.waitForFunction(original => document.querySelector('#map').getAttribute('viewBox') === original, fit);
      assert.equal(await frame(), fit);
      assert.equal(await countOutside(), 0);
      if (process.env.VTT_EVIDENCE_DIR) {
        await master.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'mythic-master-full-map.jpg'), quality: 72});
      }
    }
    verifyRouteBounds(before);
    await verifyCrossingArtwork(before);
    assert.equal(before.rotated, rotated);
    assert.equal(await first.locator('#map > g').getAttribute('transform'), rotated ? 'rotate(90)' : null);
    assert.equal(await first.locator('[data-direction]').count(), 0, 'movement has no direction buttons');
    await first.locator('#movement').click();
    const highlighted = await first.locator('[data-vtt-next-hex]').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('data-vtt-next-hex')).sort());
    const adjacent = before.cells.filter(cell => {
      const q = cell.q - before.position.q, r = cell.r - before.position.r;
      return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 1;
    }).map(cell => `${cell.q},${cell.r}`).sort();
    assert.deepEqual(highlighted, adjacent, 'only known adjacent hexes are outlined to a player');
    const editorTerrain = new Map((await editor.evaluate(terrainSnapshot)).map(cell => [cell.key, cell]));
    const playerTerrain = await first.evaluate(terrainSnapshot);
    const masterTerrain = new Map((await master.evaluate(terrainSnapshot)).map(cell => [cell.key, cell]));
    assert.equal(Boolean(playerTerrain.find(cell => cell.key === '0,1').engraving), mode !== 'mythic',
      'player terrain reveals no sign of a secret current-hex point');
    assert.equal(masterTerrain.get('0,1').engraving, null, 'a native point replaces its terrain engraving');
    assert.deepEqual(playerTerrain.map(cell => cell.key).sort(), before.cells.map(cell => `${cell.q},${cell.r}`).sort());
    const comparable = playerTerrain.filter(cell => editorTerrain.get(cell.key)?.engraving);
    assert.ok(comparable.length > 0, 'at least one visible cell has editor terrain without a POI icon');
    for (const cell of comparable) {
      const editorCell = editorTerrain.get(cell.key);
      for (const actual of [cell, masterTerrain.get(cell.key)]) {
        assert.equal(actual.fill, editorCell.fill, cell.key);
        assert.deepEqual(actual.outline, editorCell.outline, cell.key);
        assert.deepEqual(actual.engraving, editorCell.engraving, cell.key);
      }
    }
    const textureMatches = playerTerrain.filter(cell => cell.texture && cell.texture === editorTerrain.get(cell.key)?.texture).length;
    assert.ok(textureMatches > 0, 'at least one authorized blend matches the editor pixel for pixel');
    const artwork = await first.request.get(new URL(comparable[0].engraving.href, roomUrl).href);
    assert.equal(artwork.status(), 200);
    assert.equal(artwork.headers()['content-type'], 'image/png');
    for (const cell of before.cells) {
      assert.deepEqual(Object.keys(cell).sort(), cell.water
        ? ['height', 'q', 'r', 'water'] : ['biome', 'height', 'q', 'r', 'water']);
    }
    assert.equal((await fetch(roomUrl + '/test/fixtures/classic-six-regions-seed42.json')).status, 404);
    assert.ok(!JSON.stringify(before).includes('PRIVATE-EDITOR-FIXTURE'));
    assert.equal((await fetch(roomUrl + '/open', {method: 'POST'})).status, 404);
    assert.equal(await first.locator('#confirm').isVisible(), false);

    await clickVttNeighbor(first, 2);
    await Promise.all(pages.map(page => page.locator('[data-proposal="2"]').waitFor({state:'attached'})));
    await waitPosition('0,1');
    const proposed = await snapshotPlayer();
    assert.deepEqual(proposed.cells, before.cells);
    assert.deepEqual(proposed.routes, before.routes);
    assert.deepEqual(proposed.marks, before.marks);
    assert.deepEqual(proposed.pois, before.pois);
    await master.reload();
    await master.locator('[data-proposal="2"]').waitFor({state:'attached'});
    assert.equal(await master.locator('#join').getAttribute('href'), offeredLink);
    if (process.env.VTT_EVIDENCE_DIR) {
      await master.screenshot({path: process.env.VTT_EVIDENCE_DIR + '/' + mode + '-master-before.jpg', quality: 78});
      await second.screenshot({path: process.env.VTT_EVIDENCE_DIR + '/' + mode + '-player-before.jpg', quality: 78});
    }
    if (privateDir) {
      await rename(privateDir, privateDir + '-unavailable');
      try {
        await master.locator('#confirm').click();
        await master.getByText('Не удалось сохранить состояние комнаты', {exact: true}).waitFor();
        await waitPosition('0,1');
        assert.deepEqual(await snapshotPlayer(), proposed, 'failed save leaves the confirmed position and its projection intact');
        if (process.env.VTT_EVIDENCE_DIR) {
          await master.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'classic-save-unavailable.jpg'), quality: 78});
        }
      } finally {
        await rename(privateDir + '-unavailable', privateDir);
      }
    }
    await master.locator('#confirm').click();
    await waitPosition('0,0');
    await Promise.all(pages.map(async page => {
      await page.locator('[data-proposal]').waitFor({state: 'detached'});
      await page.waitForFunction(() => {
        const author = document.querySelector('[data-chat-proposal-author]');
        return author?.hasAttribute('hidden') && author.textContent === '';
      });
    }));
    const after = await snapshotPlayer();
    assert.equal(after.notesRoomId, before.notesRoomId);
    const fogAfter = await verifyMasterFog();
    assert.ok(fogAfter.seen > 0, 'the confirmed journey leaves some hexes in past vision');
    await verifyPoi(after, mode === 'mythic' ? null : '0,0');
    verifyRouteBounds(after);
    await verifyCrossingArtwork(after);
    assert.equal(await first.locator('[data-route-kind]').count(), after.routes.length);
    assert.equal(await first.locator('[data-mark-kind]').count(), after.marks.length);
    if (mode === 'mythic') assert.ok(after.marks.some(mark => mark.kind === 'ferry'));
    else assert.ok(after.marks.some(mark => mark.kind === 'bridge'));
    assert.notDeepEqual(after.routes, before.routes, 'a move replaces the currently revealed route fragments');
    assert.ok(after.routes.length < await editorRoutes.count());
    assert.notDeepEqual(after.cells, before.cells, 'confirmed move updates the authorised projection');
    if (privateDir) {
      const masterAfter = await snapshotMaster();
      await preview.restartRoom();
      assert.deepEqual(await snapshotPlayer(), after, 'the original link still gives its existing player the same view');
      assert.deepEqual(await snapshotMaster(), masterAfter, 'the same browser retains master access and its map history');
      const freshPlayer = await openPage({width: 420, height: 700});
      assert.equal((await freshPlayer.goto(playerUrl)).status(), 200);
      await freshPlayer.waitForFunction(() => document.querySelector('#position').value === '0,0');
      // The server snapshot is available before existing tabs finish polling after a restart.
      await waitPosition('0,0');
      await verifyPoi(after, '0,0');
      assert.deepEqual(await readIcons(freshPlayer), await readIcons(first));
      assert.equal((await freshPlayer.request.get(roomUrl + '/room.json')).status(), 404);
      const editorFile = await freshPlayer.request.get(editorUrl + '/@fs' + storagePath);
      assert.equal(editorFile.status(), 403, 'the editor dev server also denies access to the private snapshot');
      if (process.env.VTT_EVIDENCE_DIR) {
        await freshPlayer.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'classic-player-after-restart.jpg'), quality: 78});
      }
    }
    await master.reload();
    await waitPosition('0,0');
    assert.equal(await master.locator('#join').getAttribute('href'), offeredLink);
    await second.reload();
    await waitPosition('0,0');
    assert.deepEqual(await snapshotPlayer(), after);
    if (mode === 'mythic') {
      await editor.getByRole('button', {name: /Вернуть исходный поворот|Restore original map rotation/}).click();
      await editor.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
    }
    const reopened = await openArtworkComparison(editor, preview.roomUrl, launch);
    await reopened.waitForFunction(() => document.querySelector('#position').value === '0,0');
    assert.equal(await reopened.locator('#join').getAttribute('href'), offeredLink);
    if (mode === 'mythic') {
      await first.waitForFunction(() => !document.querySelector('#map > g').hasAttribute('transform'));
      const unrotated = await snapshotPlayer();
      assert.deepEqual(unrotated, {...after, rotated: false, revision: after.revision + 1});
      for (const page of pages) assert.equal(await page.locator('#position').textContent(), '0,0');
    }
    await reopened.close();
    if (process.env.VTT_EVIDENCE_DIR) {
      await master.screenshot({path: process.env.VTT_EVIDENCE_DIR + '/' + mode + '-master-after.jpg', quality: 78});
      await second.screenshot({path: process.env.VTT_EVIDENCE_DIR + '/' + mode + '-player-after.jpg', quality: 78});
    }
    if (mode === 'classic') {
      for (const [direction, position] of [[5, '0,1'], [0, '1,1']]) {
        await clickVttNeighbor(first, direction);
        await master.locator(`[data-proposal="${direction}"]`).waitFor({state:'attached'});
        await master.locator('#confirm').click();
        await waitPosition(position);
        await verifyPoi(await snapshotPlayer(), null);
      }
      assert.ok(await master.locator('[data-poi="1,1"]').count(), 'a point requiring exploration is master-only on arrival');
      const currentView = await snapshotPlayer();
      const playerState = headers => first.request.get(roomUrl + '/state', {headers});
      const playerHeaders = {'x-preview-room': offeredLink};
      const playerCommand = (headers, kind) => first.request.post(roomUrl + '/state', {
        headers, data: {kind, revision: currentView.revision, direction: 2, expectedPlayerPath: offeredLink}
      });
      assert.equal(await first.locator('#share-controls').isVisible(), false);
      for (const kind of ['close-player-access', 'rotate-player-link']) {
        assert.equal((await playerCommand(playerHeaders, kind)).status(), 409);
      }
      assert.deepEqual(await snapshotPlayer(), currentView);

      const waitRevoked = async page => {
        await page.getByText('Доступ по этой ссылке закрыт', {exact: true}).waitFor();
        assert.equal((await page.locator('#position').textContent()).trim(), '—');
        assert.equal(await page.locator('#map > *').count(), 0);
        assert.equal(await page.locator('#movement:disabled').count(), 1);
      };
      const waitNewLink = previous => master.waitForFunction(old => {
        const anchor = document.querySelector('#join');
        const href = anchor.getAttribute('href');
        return href && href !== old && !anchor.hidden ? href : false;
      }, previous).then(handle => handle.jsonValue());
      const sameMap = ({revision, ...view}) => view;

      await master.getByRole('button', {name: 'Сменить ссылку'}).click();
      const rotatedLink = await waitNewLink(offeredLink);
      await Promise.all([waitRevoked(first), waitRevoked(second)]);
      assert.equal((await playerState(playerHeaders)).status(), 404);
      assert.equal((await playerCommand(playerHeaders, 'propose')).status(), 404);
      const newcomer = await openPage({width: 420, height: 700});
      assert.equal((await newcomer.goto(playerUrl)).status(), 404);
      await waitRevoked(newcomer);
      const rotatedUrl = new URL(rotatedLink, roomUrl).href;
      assert.equal((await newcomer.goto(rotatedUrl)).status(), 200);
      await newcomer.waitForFunction(() => document.querySelector('#position').value === '1,1');
      assert.deepEqual(sameMap(await (await playerState({'x-preview-room': rotatedLink})).json()), sameMap(currentView));
      if (process.env.VTT_EVIDENCE_DIR) {
        await second.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'classic-player-link-revoked.jpg'), quality: 78});
        await master.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'classic-master-link-rotated.jpg'), quality: 78});
      }

      await master.getByRole('button', {name: 'Закрыть доступ'}).click();
      await master.getByText('Доступ игроков закрыт', {exact: true}).waitFor();
      await waitRevoked(newcomer);
      await preview.restartRoom();
      await master.reload();
      await master.getByText('Доступ игроков закрыт', {exact: true}).waitFor();
      assert.equal(await master.locator('#join').getAttribute('href'), null);
      assert.equal(await master.locator('#position').textContent(), '1,1');
      for (const old of [offeredLink, rotatedLink]) {
        const retired = await playerState({'x-preview-room': old});
        assert.equal(retired.status(), 404);
        assert.equal((await retired.json()).revoked, true, 'explicit revocation is known after restart');
        assert.equal((await first.request.get(new URL(old, roomUrl).href)).status(), 404);
      }

      await master.getByRole('button', {name: 'Создать новую ссылку'}).click();
      const reopenedLink = await waitNewLink(rotatedLink);
      assert.notEqual(reopenedLink, offeredLink);
      await preview.restartRoom();
      assert.equal((await newcomer.goto(new URL(reopenedLink, roomUrl).href)).status(), 200);
      await newcomer.waitForFunction(() => document.querySelector('#position').value === '1,1');
      assert.deepEqual(sameMap(await (await playerState({'x-preview-room': reopenedLink})).json()), sameMap(currentView));
      for (const old of [offeredLink, rotatedLink]) {
        assert.equal((await playerState({'x-preview-room': old})).status(), 404);
      }
      if (process.env.VTT_EVIDENCE_DIR) {
        await newcomer.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'classic-player-new-link.jpg'), quality: 78});
      }
      await editor.locator('[data-fine-step]').selectOption('1');
      await editor.locator('[data-fine-world]').waitFor({state: 'attached'});
      assert.equal(await launch.count(), 0, 'one-mile editor view cannot open a game');

      // Generate the accepted pre-existing save shape through the real editor
      // adapter, then open it through the actual browser file input.
      const savedEditor = createGenerationHarness(42);
      savedEditor.render().addFallbackTractToMap({q: 0, r: 0});
      const adapter = savedEditor.render();
      assert.ok(adapter.applyOneMilePreview(adapter.previewOneMile()));
      const legacyFine = JSON.parse(JSON.stringify(savedEditor.render().createSaveData()));
      legacyFine.map.physicalGrid.viewStep = 1;
      legacyFine.ui.selectedHex = {q: 0, r: 0};
      legacyFine.ui.mapScale = 6;
      await editor.locator('input[type=file]').setInputFiles({name: 'saved-one-mile.json',
        mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacyFine))});
      await editor.waitForFunction(() => {
        const select = document.querySelector('[data-fine-step]');
        return select?.value === '1' && !select.disabled;
      });
      assert.equal(await launch.count(), 0);
      await editor.locator('[data-fine-step]').selectOption('6');
      await editor.locator('[data-selected-hex="0,0"]').waitFor({state: 'attached'});
      const pendingEditorCheck = route => route.request().method() === 'HEAD'
        ? route.fulfill({status: 503, headers: {'access-control-allow-origin': editorUrl}})
        : route.continue();
      await editor.route('**/open', pendingEditorCheck);
      await editor.route('**/activate', async route => {
        if (route.request().method() !== 'POST') return route.continue();
        const activated = await route.fetch();
        assert.equal(activated.status(), 204);
        await route.fulfill({status: 503, headers: {'access-control-allow-origin': editorUrl}});
      });
      await clickVttEntry(editor, launch);
      await editor.getByRole('alert').filter({hasText: /Не удалось подключиться|Unable to connect/}).waitFor();
      await editor.unroute('**/activate');
      const stored = JSON.parse(await readFile(storagePath, 'utf8'));
      const previousLink = stored.playerPath ?? stored.rooms.at(-1).playerPath;
      const cameraZoom = () => editor.locator('svg[data-render-phase]').evaluate(svg =>
        new DOMMatrix(getComputedStyle(svg).transform).a);
      const nativeZoom = await cameraZoom();
      // The master already entered, but the editor could not confirm it
      // during reload, even past the original reservation deadline.
      await editor.clock.setFixedTime(new Date(Date.now() + 6 * 60 * 1000));
      await editor.reload();
      await editor.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).waitFor();
      await editor.getByRole('alert').filter({hasText:/Не удалось проверить комнату|Unable to check the room/}).waitFor();
      await editor.locator('svg[data-render-phase="ready"]').waitFor();
      assert.equal(await editor.locator('[data-fine-step]').inputValue(), '6');
      assert.equal(await cameraZoom(), nativeZoom, 'restoring a legacy map preserves the current native camera');
      // Close the original tab without letting it verify the room. The
      // same browser must still find this game from a new editor tab.
      const reopenedEditor = await editor.context().newPage();
      await editor.close();
      await reopenedEditor.route('**/open', pendingEditorCheck);
      await reopenedEditor.goto(editorUrl);
      await reopenedEditor.getByRole('alert').filter({hasText:/Не удалось проверить комнату|Unable to check the room/}).waitFor();
      await reopenedEditor.reload();
      await reopenedEditor.getByRole('alert').filter({hasText:/Не удалось проверить комнату|Unable to check the room/}).waitFor();
      await reopenedEditor.unroute('**/open', pendingEditorCheck);
      const continueGame = reopenedEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
      const restoredLegacyMaster = await openArtworkComparison(reopenedEditor, preview.roomUrl, continueGame);
      await restoredLegacyMaster.locator('#join').waitFor();
      assert.equal(await restoredLegacyMaster.locator('#join').getAttribute('href'), previousLink);
      assert.equal(await restoredLegacyMaster.locator('#position').textContent(), '0,0');
      await restoredLegacyMaster.close();
    }
    console.log(JSON.stringify({mode, fixture, contexts: contexts.length,
      durableRoomRestart: Boolean(privateDir), failedSavePreservedMove: Boolean(privateDir),
      revokedOpenTabs: mode === 'classic' ? 2 : undefined, closedAndRotatedLinksSurvivedRestart: mode === 'classic' || undefined,
      nativeLaunchFromSavedFineView: mode === 'classic' || undefined,
      nativeZoomRetainedAfterRecovery: mode === 'classic' || undefined,
      allCells, firstCells, afterCells: after.cells.length, from: before.position, to: after.position,
      proposedDirection: 2, rotated, matchedEngravings: comparable.length, matchedBlends: textureMatches, editorRoutes: editorRouteCount, playerRoutesBefore: before.routes.length, playerRoutesAfter: after.routes.length, markTypes: [...new Set(markTypes)], marksBefore: before.marks.map(mark => mark.kind), marksAfter: after.marks.map(mark => mark.kind), masterPoints: editorIcons.length, playerPointsBefore: before.pois, playerPointsAfter: after.pois, editorImport: true, reopenedFromEditor: true, previewSurvivesReload: true, samePlayerLink: true}));
  } finally {
    try {
      await Promise.all(contexts.map(context => context.close()));
    } finally {
      try {
        await preview?.close();
      } finally {
        if (privateDir) await rm(privateDir, {recursive: true, force: true});
      }
    }
  }
}

async function verifyEditorRestore(browser) {
  const privateDir = await mkdtemp(join(tmpdir(), 'hexcrawl-vtt-ingress-'));
  const storagePath = join(privateDir, 'room.json');
  const masterContext = await browser.newContext({viewport: {width: 1120, height: 720}});
  const playerContext = await browser.newContext({viewport: {width: 420, height: 700}});
  const secondContext = await browser.newContext({viewport: {width: 880, height: 650}});
  masterContext.setDefaultTimeout(20000);
  playerContext.setDefaultTimeout(20000);
  secondContext.setDefaultTimeout(20000);
  let preview;
  try {
    preview = await startEditorPreview({storagePath, playerPort: 0});
    const editor = await masterContext.newPage();
    const player = await playerContext.newPage();
    const second = await secondContext.newPage();
    await editor.goto(preview.editorUrl);
    const seed = editor.getByRole('textbox', {name: /^(World seed|Seed мира)$/i});
    const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    await seed.fill('42');
    await seed.press('Tab');
    await editor.locator('polygon.hex.candidate').first().dispatchEvent('click');
    const selected = editor.locator('[data-selected-hex]');
    await selected.waitFor({state: 'attached'});
    const selection = await selected.getAttribute('data-selected-hex');
    const geography = await editor.evaluate(terrainSnapshot);
    const screenshot = async (page, label) => {
      if (process.env.VTT_EVIDENCE_DIR) {
        await page.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'generated-' + label + '.jpg'), quality: 78});
      }
    };
    await screenshot(editor, 'editor-before');
    const openRoom = async (live = true) => {
      const location = editor.url();
      if (live) {
        await clickVttEntry(editor, launch);
      } else {
        await launch.click();
      }
      await editor.locator('.vtt-game-controls').waitFor();
      if (live) await invite(editor).waitFor();
      assert.equal(editor.url(), location);
      return editor;
    };
    const activate = preview.roomUrl + '/activate';
    const interruptedActivation = route => route.request().method() === 'POST'
      ? route.fulfill({status: 503, headers: {'access-control-allow-origin': preview.editorUrl}})
      : route.continue();
    await masterContext.route(activate, interruptedActivation);
    const [firstOpen] = await Promise.all([
      editor.waitForRequest(request => request.url() === preview.roomUrl + '/open' && request.method() === 'POST'),
      clickVttEntry(editor, launch)
    ]);
    await editor.getByText(/Не удалось подключиться|Unable to connect/).waitFor();
    assert.equal(await editor.locator('.vtt-game-controls').count(), 0);
    await masterContext.unroute(activate);
    const firstRoom = JSON.parse(await readFile(storagePath, 'utf8'));
    await editor.reload();
    await editor.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).waitFor();
    assert.equal(await selected.getAttribute('data-selected-hex'), selection);
    const [retry, revivedMaster] = await Promise.all([
      editor.waitForRequest(request => request.url() === preview.roomUrl + '/open' && request.method() === 'POST'),
      openRoom()
    ]);
    assert.equal(retry.postDataJSON().resume, true);
    let master = revivedMaster;
    const originalLink = await invite(master).getAttribute('href');
    const playerUrl = new URL(originalLink).href;
    assert.equal(new URL(playerUrl).pathname, firstRoom.playerPath);
    assert.equal(await master.locator('[data-vtt-position]').textContent(), selection);
    assert.equal(new URL(playerUrl).origin, preview.playerUrl);
    assert.notEqual(preview.playerUrl, preview.roomUrl);
    assert.equal((await player.request.get(preview.playerUrl + '/master')).status(), 404);
    assert.equal((await firstOpen.allHeaders()).authorization, undefined,
      'the public editor does not receive or send a reusable room-service credential');
    assert.equal((await player.request.post(preview.playerUrl + '/open', {
      headers: {origin: preview.editorUrl}, data: firstOpen.postData()
    })).status(), 404);
    const masterKey = firstRoom.masterKey;
    assert.equal((await player.request.get(preview.playerUrl + '/state', {
      headers: {authorization: 'Bearer ' + masterKey}
    })).status(), 404);
    await Promise.all([player.goto(playerUrl), second.goto(playerUrl)]);
    await player.waitForFunction(value => document.querySelector('#position').value === value, selection);
    await second.waitForFunction(value => document.querySelector('#position').value === value, selection);
    const state = (page = player) => page.evaluate(async () => {
      const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
      if (!response.ok) throw new Error('Expected an active player view');
      return response.json();
    });
    const initial = await state();
    assert.deepEqual(await state(second), initial);
    assert.ok(initial.cells.length < await master.locator('.map-stage svg polygon[data-hex-key]:not(.candidate)').count());
    const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    const direction = directions.findIndex(([dq, dr]) =>
      initial.cells.some(cell => cell.q === initial.position.q + dq && cell.r === initial.position.r + dr));
    assert.notEqual(direction, -1, 'the generated map has a traversable adjacent hex');
    const propose = async dir => {
      await clickVttNeighbor(player, dir);
      await master.locator(`[data-vtt-proposal="${dir}"]`).waitFor({state:'attached'});
    };
    await propose(direction);
    await master.locator('[data-vtt-confirm]').click();
    const [dq, dr] = directions[direction];
    const destination = `${initial.position.q + dq},${initial.position.r + dr}`;
    await player.waitForFunction(value => document.querySelector('#position').value === value, destination);
    const confirmed = await state();
    await screenshot(player, 'player-before-service-restart');

    const restoreEditor = async (live = true) => {
      await editor.reload();
      await editor.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).waitFor();
      assert.equal(await selected.getAttribute('data-selected-hex'), selection);
      assert.equal(await seed.inputValue(), '42');
      assert.deepEqual(await editor.evaluate(terrainSnapshot), geography);
      master = await openRoom(live);
      if (!live) return;
      assert.equal(await invite(master).getAttribute('href'), originalLink);
      assert.equal(await master.locator('[data-vtt-position]').textContent(), destination);
      assert.equal(player.url(), playerUrl);
    };
    await preview.restartRoom();
    await restoreEditor();
    assert.deepEqual(await state(), confirmed);
    assert.deepEqual(await state(second), confirmed);
    await propose((direction + 3) % 6);
    const pending = await state();
    await restoreEditor();
    assert.equal(await master.locator('[data-vtt-proposal]').getAttribute('data-vtt-proposal'), String(pending.proposal));
    assert.deepEqual(await state(), pending);
    await second.reload();
    await second.waitForFunction(value => document.querySelector('#position').value === value, destination);
    assert.deepEqual(await state(second), pending);
    await screenshot(editor, 'editor-restored');
    await screenshot(master, 'master-after-reopen');
    await screenshot(player, 'player-original-link');

    const offlineNotice = /Комната недоступна\. Показано последнее сохранённое положение\.|Room unavailable\. Showing the last saved position\./;
    const savedRevision = await master.waitForFunction(async expected => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('hexcrawl-vtt', 2);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const records = await new Promise((resolve, reject) => {
          const request = db.transaction('confirmed-rooms').objectStore('confirmed-rooms').getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const snapshot = records.find(record => record.revision >= expected);
        return snapshot || false;
      } finally {
        db.close();
      }
    }, pending.revision).then(handle => handle.jsonValue());
    assert.equal(`${savedRevision.position.q},${savedRevision.position.r}`, destination);
    assert.ok(savedRevision.history.includes(destination));
    assert.equal(Object.hasOwn(savedRevision, 'proposal'), false, 'unconfirmed arrow stays in the live room');
    assert.equal(Object.hasOwn(savedRevision, 'playerPath'), false, 'browser fallback does not offer a stale link');
    await rename(storagePath, storagePath + '.held');
    const failedOpen = route => route.request().method() === 'POST' ? route.abort('connectionrefused') : route.continue();
    try {
      await preview.restartRoom();
      await editor.route('**/open', failedOpen);
      await restoreEditor(false);
      await master.getByText(offlineNotice).waitFor();
      assert.equal(await master.locator('[data-vtt-position]').textContent(), destination);
      assert.equal(await invite(master).isVisible(), false);
      assert.equal(await master.locator('[data-vtt-confirm]:enabled').count(), 0,
        'an offline room cannot confirm travel');
      assert.equal(await master.locator('[data-vtt-movement]:enabled').count(), 0,
        'the saved position does not allow starting a route');
      assert.equal(await master.locator('[data-vtt-proposal]').count(), 0);
      assert.equal((await master.request.get(playerUrl)).status(), 404, 'resume does not silently create a room');
      await player.getByText('Связь с комнатой потеряна', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await player.locator('[data-cell]').count(), 0);
      assert.equal(await player.locator('#movement:disabled').count(), 1);
      await screenshot(master, 'master-saved-position');
    } finally {
      await editor.unroute('**/open', failedOpen);
      await rename(storagePath + '.held', storagePath);
    }
    await preview.restartRoom();
    await invite(master).waitFor();
    assert.equal(await invite(master).getAttribute('href'), originalLink);
    assert.equal(await master.locator('[data-vtt-proposal]').getAttribute('data-vtt-proposal'), String(pending.proposal));
    await player.waitForFunction(value => document.querySelector('#position').value === value, destination);
    assert.equal(await player.locator('#movement:enabled').count(), 1);
    assert.deepEqual(await state(), pending);
    await screenshot(player, 'player-existing-tab-reconnected');
    console.log(JSON.stringify({mode: 'classic-generated-editor-restore', seed:42, startingHex:selection,
      confirmedHex:destination, sameEditorGeography:true, samePlayerLink:true,
      confirmedReload:true, pendingProposalReload:true, fileImport:false, distinctPlayerOrigin:true,
      playerContexts:2, deniedMasterRoutesOnPlayerOrigin:true, samePlayerLinkAfterServiceRestart:true,
      browserConfirmedSnapshot:true, offlineReadOnly:true, oldRoomReconnected:true,
      firstMasterLoadInterrupted:true, resumedOriginalRoomFromCachedMap:true, existingPlayerResumedWithoutReload:true}));
  } finally {
    try {
      await Promise.all([masterContext.close(), playerContext.close(), secondContext.close()]);
    } finally {
      try {
        await preview?.close();
      } finally {
        await rm(privateDir, {recursive: true, force: true});
      }
    }
  }
}

async function verifyLakeStartAndMove(browser) {
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  let preview;
  try {
    preview = await startEditorPreview({playerPort: 0});
    const [editor, player] = await Promise.all(contexts.map(context => context.newPage()));
    await editor.goto(preview.editorUrl);
    await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
    const save = JSON.parse(await readFile(new URL('../fixtures/terrain-display-map.json', import.meta.url), 'utf8'));
    const lake = '-2,12';
    assert.ok(!save.map.regions.some(region => region.hexes.some(({q, r}) => `${q},${r}` === lake)));
    assert.equal(save.map.terrainByHexKey[lake], undefined);
    save.map.terrainByHexKey[lake] = {terrainOverride: 'lake', lakeId: save.counters.nextLakeId++};
    save.ui.selectedHex = {q: -2, r: 12};
    await editor.locator('input[type=file]').setInputFiles({name: 'lake-map.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(save))});
    await editor.locator(`[data-selected-hex="${lake}"]`).waitFor({state: 'attached'});
    const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    const master = await openArtworkComparison(editor, preview.roomUrl, launch);
    await master.locator('#join').waitFor();
    const playerUrl = await master.locator('#join').getAttribute('href');
    await player.goto(playerUrl);
    const waitPosition = expected => Promise.all([master, player].map(page =>
      page.waitForFunction(position => document.querySelector('#position').value === position, expected)));
    const state = () => player.evaluate(async () =>
      (await fetch('/state', {headers: {'x-preview-room': location.pathname}})).json());
    async function verifyWater(expected) {
      await waitPosition(expected);
      const current = (await state()).cells.find(cell => `${cell.q},${cell.r}` === expected);
      assert.equal(current.water, 'lake');
      assert.ok(!Object.hasOwn(current, 'biome'), 'water view carries only its visible terrain');
    }
    async function move(direction, expected) {
      await clickVttNeighbor(player, direction);
      await master.locator(`[data-proposal="${direction}"]`).waitFor({state:'attached'});
      await master.locator('#confirm').click();
      await waitPosition(expected);
    }
    await verifyWater(lake);
    await move(2, '-2,11');
    await move(5, lake);
    await verifyWater(lake);
    await move(2, '-2,11');
    await move(2, '-2,10');
    await verifyWater('-2,10');
    await player.reload();
    await verifyWater('-2,10');
    assert.equal(player.url(), playerUrl);
    if (process.env.VTT_EVIDENCE_DIR) {
      await player.screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'player-after-water-entry.jpg'), quality: 72});
    }
    console.log(JSON.stringify({mode: 'lake-start-and-return', regionlessLake: lake,
      waterInRegion: '-2,10', waterBiomeOmittedAfterReload: true, playerLinkPreserved: true}));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
    await preview?.close();
  }
}

async function verifyPairedPois(browser) {
  const privateDir = await mkdtemp(join(tmpdir(), 'hexcrawl-vtt-pois-'));
  const fixture = await readFile(new URL('../fixtures/lake-reentry-map.json', import.meta.url), 'utf8');
  const hex = '-3,11';
  const hut = '/poi/v2/land/hut.svg';
  const rocks = '/poi/v2/water/rocks.svg';
  const variants = [
    {name: 'both-visible', discover: ['passage', 'passage'], guestIcons: [hut, rocks], marker: [hut, 'Hut']},
    {name: 'water-only', discover: ['interaction', 'passage'], guestIcons: [rocks], marker: [rocks, 'Rocks'], rotated: true},
    {name: 'neither-visible', discover: ['interaction', 'exploration'], guestIcons: [], marker: null},
  ];
  const readMarker = (page, groupSelector, centerSelector) =>
    page.locator(groupSelector + ' > image').evaluateAll((icons, centerSelector) => icons.map(image => {
      const polygon = document.querySelector(centerSelector);
      const vertices = polygon.getAttribute('points').split(' ').map(pair => pair.split(',').map(Number));
      const center = vertices.reduce(([x, y], p) => [x + p[0] / vertices.length, y + p[1] / vertices.length], [0, 0]);
      const hexCenter = new DOMPoint(...center).matrixTransform(polygon.getScreenCTM());
      const width = Number(image.getAttribute('width'));
      const height = Number(image.getAttribute('height'));
      const markerCenter = new DOMPoint(Number(image.getAttribute('x')) + width / 2,
        Number(image.getAttribute('y')) + height / 2).matrixTransform(image.getScreenCTM());
      const circle = image.previousElementSibling;
      return {
        marker: [image.getAttribute('href'), image.getAttribute('aria-label')],
        fill: circle.getAttribute('fill'),
        geometry: [width, height, Number(circle.getAttribute('r'))],
        centered: Math.hypot(markerCenter.x - hexCenter.x, markerCenter.y - hexCenter.y) < 0.1,
      };
    }), centerSelector);
  const roomIcons = async (page, master = false) => page.evaluate(async master => {
    const headers = master ? {authorization: 'Bearer ' + sessionStorage.getItem('vtt-preview-master')}
      : {'x-preview-room': location.pathname};
    const view = await (await fetch('/state', {headers})).json();
    return view.pois.filter(point => point.q === -3 && point.r === 11).map(point => point.icon);
  }, master);
  let preview;
  try {
    preview = await startEditorPreview({storagePath: join(privateDir, 'room.json'), playerPort: 0});
    for (const {name, discover, guestIcons, marker, rotated = false} of variants) {
      const contexts = await Promise.all([{width: 1100, height: 680}, {width: 900, height: 600},
        {width: 420, height: 700}].map(viewport => browser.newContext({viewport})));
      try {
        const [editor, ...players] = await Promise.all(contexts.map(context => context.newPage()));
        await editor.goto(preview.editorUrl);
        await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
        const save = JSON.parse(fixture);
        save.ui.selectedHex = {q: -3, r: 11};
        save.ui.isMapRotated = rotated;
        save.map.poiDiscovery = {'poi:17:-3,11': discover[0], 'waterPoi:-3,11': discover[1]};
        await editor.locator('input[type=file]').setInputFiles({name: 'lake-map.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(save))});
        await editor.locator('[data-selected-hex="-3,11"]').waitFor({state: 'attached'});
        await editor.locator('[data-engraved-poi="-3,11"] > image').waitFor({state: 'attached'});
        const editorMarkers = await readMarker(editor, '[data-engraved-poi="-3,11"]', 'polygon[data-hex-key="-3,11"]');
        assert.equal(editorMarkers.length, 1, 'editor draws one primary marker');
        const [editorMarker] = editorMarkers;
        assert.deepEqual(editorMarker.marker, [hut, 'Hut']);
        assert.equal(editorMarker.centered, true);
        const master = await openArtworkComparison(editor, preview.roomUrl);
        const invite = master.locator('#join');
        await invite.waitFor();
        const playerUrl = await invite.getAttribute('href');
        const verifyViews = async () => {
          await Promise.all([master, ...players].map(page => page.waitForFunction(
            expected => document.querySelector('#position')?.value === expected, hex)));
          assert.deepEqual(await roomIcons(master, true), [hut, rocks], 'master keeps both records');
          assert.deepEqual(await readMarker(master, '[data-poi="-3,11"]', 'polygon[data-cell="-3,11"]'),
            [editorMarker], name + ': master draws the editor marker');
          const expected = marker ? [{...editorMarker, marker}] : [];
          for (const player of players) {
            assert.deepEqual(await roomIcons(player), guestIcons, name + ': player receives only authorized records');
            assert.deepEqual(await readMarker(player, '[data-poi="-3,11"]', 'polygon[data-cell="-3,11"]'),
              expected, name + ': player draws the first authorized marker at full size');
            if (rotated) {
              assert.match(await player.locator('[data-poi="-3,11"]').getAttribute('transform'), /^rotate\(-90 /);
            }
          }
        };
        await Promise.all(players.map(player => player.goto(playerUrl)));
        await verifyViews();
        if (name === 'both-visible') {
          await preview.restartRoom();
          await Promise.all([master, ...players].map(page => page.reload()));
          await verifyViews();
          await invite.waitFor();
          assert.equal(await invite.getAttribute('href'), playerUrl);
        }
      } finally {
        await Promise.all(contexts.map(context => context.close()));
      }
    }
    console.log(JSON.stringify({mode: 'paired-pois', fixture: 'lake-reentry-map.json', hex,
      variants: variants.map(({name}) => name), playerContexts: 2, sameLinkAfterRestart: true}));
  } finally {
    await preview?.close();
    await rm(privateDir, {recursive: true, force: true});
  }
}

async function verifyTrailFerry(browser, duplicateTrail = false) {
  const masterContext = await browser.newContext({viewport: {width: 1100, height: 680}});
  const playerContext = await browser.newContext({viewport: {width: 900, height: 620}});
  const preview = await startEditorPreview({playerPort: 0});
  try {
    const [editor, player] = await Promise.all([masterContext.newPage(), playerContext.newPage()]);
    await editor.goto(preview.editorUrl);
    await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
    const fixture = JSON.parse(await readFile(new URL('../fixtures/e5-river-editor.json', import.meta.url), 'utf8'));
    const trail = fixture.map.roads[0].segments[0];
    trail.kind = 'trail';
    if (duplicateTrail) fixture.map.roads[0].segments.push({...trail, from: trail.to, to: trail.from});
    fixture.map.crossings[0].kind = 'ferry';
    fixture.map.terrainByHexKey['2,0'] = {terrainOverride: 'lake', lakeId: fixture.counters.nextLakeId++};
    await editor.locator('input[type=file]').setInputFiles({name: 'trail-ferry.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture))});
    await editor.locator('[data-selected-hex="0,0"]').waitFor({state: 'attached'});
    const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    const master = await openArtworkComparison(editor, preview.roomUrl, launch);
    await master.locator('#join').waitFor();
    const native = editor.locator('.river-crossing--ferry');
    assert.equal(await native.locator('line.trail-line').count(), 2, 'editor shows one trail approach per bank');
    assert.equal(await native.locator('.trail-ferry-mark').count(), 1, 'editor shows one ferry glyph per crossing');
    assert.equal(await master.locator('#map [data-route-kind="ferry"]').count(), 1);
    assert.equal(await master.locator('#map [data-mark-kind="ferry"]').count(), 1);
    const nativeGlyph = await native.locator('.trail-ferry-mark').evaluate(element => {
      const [x, y] = element.parentElement.dataset.vttCrossingAnchor.split(',').map(Number);
      return element.getAttribute('points').trim().split(/\s+/).map(point => {
        const [px, py] = point.split(',').map(Number);
        return [px - x, py - y];
      });
    });
    assert.ok(nativeGlyph.length > 4);
    const waitPosition = expected => player.waitForFunction(position =>
      document.querySelector('#position')?.value === position, expected);
    const state = () => player.evaluate(async () => {
      const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
      return response.json();
    });
    await player.goto(await master.locator('#join').getAttribute('href'));
    const moveEast = async expected => {
      await clickVttNeighbor(player, 0);
      await master.locator('[data-proposal="0"]').waitFor({state:'attached'});
      await master.locator('#confirm').click();
      await waitPosition(expected);
    };
    await waitPosition('0,0');
    for (const bank of ['0,0', '1,0']) {
      if (bank === '1,0') await moveEast(bank);
      const view = await state();
      verifyRouteBounds(view);
      const marks = view.marks.filter(item => item.kind === 'ferry');
      assert.equal(marks.length, 1);
      const [mark] = marks;
      const glyphs = view.routes.filter(route => route.kind === 'ferry');
      assert.equal(glyphs.length, 1);
      assert.equal(glyphs[0].points.length, nativeGlyph.length);
      for (const [[x, y], [dx, dy]] of glyphs[0].points.map((point, index) => [point, nativeGlyph[index]])) {
        assert.ok(Math.hypot(x - mark.x - dx, y - mark.y - dy) < 1e-6, 'complete native ferry geometry');
      }
      assert.equal(view.routes.filter(route => route.kind === 'trail').length, 1, 'only the current trail approach');
      assert.equal(await player.locator('#map [data-route-kind="ferry"]').count(), 1);
      if (bank === '0,0' && process.env.VTT_EVIDENCE_DIR) {
        await player.locator('#map').evaluate((map, crossing) =>
          map.setAttribute('viewBox', [crossing.x - 60, crossing.y - 45, 120, 90].join(' ')), mark);
        await player.locator('#map').screenshot({path: join(process.env.VTT_EVIDENCE_DIR, duplicateTrail ? 'trail-ferry-legacy-player.jpg' : 'trail-ferry-player.jpg'), quality: 72});
      }
    }
    await moveEast('2,0');
    const away = await state();
    assert.ok(!away.marks.some(mark => mark.kind === 'ferry'));
    assert.ok(!away.routes.some(route => route.kind === 'ferry' || route.kind === 'trail'));
    console.log(JSON.stringify({mode:duplicateTrail?'trail-ferry-legacy-reversed-copy':'trail-ferry',banks:['0,0','1,0'],nativeApproaches:2,wholeGlyph:true,
      visibleTrailApproachesPerBank:1,hiddenFrom:'2,0'}));
  } finally {
    await Promise.all([masterContext.close(), playerContext.close()]);
    await preview.close();
  }
}

async function verifyLegacyFord(browser) {
  const preview = await startEditorPreview({playerPort: 0});
  try {
    const views = [];
    for (const reverseCopy of [false, true]) {
      const masterContext = await browser.newContext();
      const playerContext = await browser.newContext();
      try {
        const [editor, player] = await Promise.all([masterContext.newPage(), playerContext.newPage()]);
        const fixture = JSON.parse(await readFile(new URL('../fixtures/e5-river-editor.json', import.meta.url), 'utf8'));
        const segments = fixture.map.roads[0].segments;
        const segment = segments[0];
        assert.equal(fixture.map.crossings[0].kind, 'ford');
        if (reverseCopy) segments.push({...segment, from: segment.to, to: segment.from});
        await editor.goto(preview.editorUrl);
        await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
        await editor.locator('input[type=file]').setInputFiles({name: 'legacy-ford.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(fixture))});
        await editor.locator('[data-selected-hex="0,0"]').waitFor({state: 'attached'});
        const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
        const master = await openArtworkComparison(editor, preview.roomUrl, launch);
        const invite = master.locator('#join');
        await invite.waitFor();
        await player.goto(await invite.getAttribute('href'));
        await player.waitForFunction(() => document.querySelector('#position').value === '0,0');
        const view = await player.evaluate(async () => {
          const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
          return response.json();
        });
        const [ford] = view.marks.filter(mark => mark.kind === 'ford');
        assert.ok(ford);
        const strokes = view.routes.filter(route => route.kind === 'road');
        assert.equal(strokes.filter(route => route.faded).length, 1, 'one faded ford stroke');
        assert.equal(await player.locator('#map [data-route-kind="road"].route-faded').count(), 1);
        if (reverseCopy && process.env.VTT_EVIDENCE_DIR) {
          await player.locator('#map').evaluate((map, crossing) =>
            map.setAttribute('viewBox', [crossing.x - 60, crossing.y - 45, 120, 90].join(' ')), ford);
          await player.locator('#map').screenshot({path: join(process.env.VTT_EVIDENCE_DIR, 'legacy-ford-player.jpg'), quality: 72});
        }
        views.push({ford, strokes});
      } finally {
        await Promise.all([masterContext.close(), playerContext.close()]);
      }
    }
    assert.deepEqual(views[1], views[0], 'the reverse copy does not alter ford or approach geometry');
    console.log(JSON.stringify({mode: 'ford-legacy-reversed-copy', fadedStrokes: 1, sameApproaches: true}));
  } finally {
    await preview.close();
  }
}

const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
try {
  for (const scenario of scenarios) await verifyRoom(browser, scenario);
  await verifyEditorRestore(browser);
  await verifyLakeStartAndMove(browser);
  await verifyPairedPois(browser);
  await verifyTrailFerry(browser);
  await verifyTrailFerry(browser, true);
  await verifyLegacyFord(browser);
} finally {
  await browser.close();
}
