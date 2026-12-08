import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {clickVttEntry} from './vtt-start.mjs';

const liveRelays = process.env.VTT_TEST_LIVE_RELAYS === '1';
const simulateRtc = process.env.VTT_TEST_MOCK_RTC === '1';
assert.ok(!liveRelays || !simulateRtc, 'Use real WebRTC when testing the public relays.');
const contextOptions = {viewport:{width:980, height:760}, acceptDownloads:true};
const playerLink = page => page.getByRole('link', {name:/^(Ссылка игроков|Player link)$/});
const vttEntry = page => page.getByRole('button', {name:/^(Гекскроул|Hexcrawl)$/});
const waitPosition = (page, position) => page.waitForFunction(coordinate =>
  (document.querySelector('[data-vtt-position]')?.textContent ?? document.querySelector('#position')?.value) === coordinate,
position, {timeout:30000});
const guestProgress = (page, text) => page.getByText(text, {exact:true});
const waitingForMaster = 'Ожидание подключения мастера…';
const unavailableInvite = 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.';

async function waitForUnavailableInvite(page, navigate, loopback) {
  // Signaling starts once the WebRTC connection timeout has been scheduled.
  await Promise.all([loopback.waitForRelay(page.context()), navigate()]);
  await guestProgress(page, waitingForMaster).waitFor();
  await page.clock.fastForward(25000);
  await guestProgress(page, unavailableInvite).waitFor({timeout:5000});
  assert.ok(await page.locator('#movement').isDisabled());
}

async function openPlayerHeroes(page) {
  const heroes = page.locator('#player-heroes');
  if (!await heroes.evaluate(element => element.open)) await heroes.locator(':scope > summary').click();
  const identity = page.locator('#hero-player-name');
  await identity.waitFor();
  const name = (await identity.textContent()).replace(/^Вы: /, '');
  assert.ok(name);
  return name;
}

const guestHero = (page, name) => page.locator('#assigned-heroes').getByRole('button', {name, exact:true});

async function exerciseSharedHero(master, [creator, collaborator, third], invitation) {
  await third.goto(invitation);
  await waitPosition(third, '0,1');
  const players = await Promise.all([creator, collaborator, third].map(openPlayerHeroes));
  assert.equal(new Set(players).size, players.length, 'each browser has a distinct player identity');
  const heroName = 'Мира';
  const masterHeroes = master.locator('[data-vtt-section="heroes"]');
  await masterHeroes.locator(':scope > summary').click();
  const masterHero = masterHeroes.getByRole('button', {name:heroName, exact:true});

  await creator.locator('#create-assigned-hero').click();
  await creator.locator('#assigned-hero-name').fill(heroName);
  await creator.locator('#assigned-hero-description').fill('Лист создал игрок');
  await creator.locator('#save-assigned-hero').click();
  await Promise.all([guestHero(creator, heroName).waitFor(), masterHero.waitFor()]);
  assert.equal(await guestHero(collaborator, heroName).count(), 0);
  assert.equal(await guestHero(third, heroName).count(), 0);

  await masterHero.click();
  const masterDescription = masterHeroes.getByRole('textbox', {name:/^(Описание|Description)$/});
  assert.equal(await masterDescription.inputValue(), 'Лист создал игрок');
  await masterDescription.fill('Лист отредактировал мастер');
  await masterHeroes.getByRole('button', {name:/^(Сохранить героя|Save hero)$/}).click();
  await masterDescription.waitFor({state:'detached'});

  await guestHero(creator, heroName).click();
  await creator.locator('#assigned-hero-share-player').selectOption({label:players[1]});
  await creator.locator('#share-assigned-hero').click();
  await guestHero(collaborator, heroName).click();
  assert.equal(await collaborator.locator('#assigned-hero-description').inputValue(), 'Лист отредактировал мастер');
  assert.equal(await guestHero(third, heroName).count(), 0);

  await collaborator.locator('#assigned-hero-description').fill('Лист отредактировал второй игрок');
  await collaborator.locator('#save-assigned-hero').click();
  await collaborator.locator('#assigned-hero-form').waitFor({state:'hidden'});
  await guestHero(collaborator, heroName).click();
  await collaborator.locator('#assigned-hero-share-player').selectOption({label:players[2]});
  await collaborator.locator('#share-assigned-hero').click();
  await guestHero(third, heroName).click();
  assert.equal(await third.locator('#assigned-hero-description').inputValue(), 'Лист отредактировал второй игрок');

  await creator.reload();
  assert.equal(await openPlayerHeroes(creator), players[0]);
  await guestHero(creator, heroName).click();
  assert.equal(await creator.locator('#assigned-hero-description').inputValue(), 'Лист отредактировал второй игрок');
  assert.equal(await masterHero.count(), 1, 'all controllers use the same sheet');
  await masterHero.click();
  assert.equal(await masterDescription.inputValue(), 'Лист отредактировал второй игрок');
  await masterHeroes.getByRole('button', {name:/^(Отмена|Cancel)$/}).click();
  await creator.locator('#player-heroes > summary').click();
  await masterHeroes.locator(':scope > summary').click();
  return players[0];
}

const site = await preview({preview:{host:'127.0.0.1', port:0}});
const origin = `http://127.0.0.1:${site.httpServer.address().port}`;
let browser;
let pages = [];
const errors = [];
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true,
    args:['--allow-loopback-in-peer-connection', '--disable-features=WebRtcHideLocalIpsWithMdns']});
  const loopback = createVttLoopbackFixture();
  const requests = [];
  const newContext = async () => {
    const context = await browser.newContext(contextOptions);
    if (!liveRelays) await loopback.attach(context, {simulateRtc});
    context.on('request', request => requests.push(new URL(request.url())));
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    return context;
  };
  const [masterContext, guestContext, otherContext] = await Promise.all([newContext(), newContext(), newContext()]);
  const [master, guest, other] = await Promise.all([masterContext.newPage(), guestContext.newPage(), otherContext.newPage()]);
  pages = [master, guest, other];
  if (!liveRelays) await other.clock.install();
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0, r:1};
  fixture.map.gmNotesByHexKey['0,1'] = 'Заметка только мастера';
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').setInputFiles({name:'map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await clickVttEntry(master, vttEntry(master));
  await playerLink(master).waitFor();
  const invitation = await playerLink(master).getAttribute('href');
  assert.match(invitation, /\/vtt-play\.html#room=[A-Za-z0-9_-]{22}&host=[a-f0-9]{64}$/);
  for (const player of [guest, other]) await player.goto(invitation);
  await Promise.all([master, guest, other].map(page => waitPosition(page, '0,1')));
  assert.ok(await guest.locator('#map polygon[data-cell]').count() <
    await master.locator('polygon.hex[data-hex-key]:not(.candidate)').count());
  assert.doesNotMatch(await guest.locator('body').textContent(), /Заметка только мастера/);
  const thirdContext = await newContext();
  const third = await thirdContext.newPage();
  pages.push(third);
  const creatorName = await exerciseSharedHero(master, [guest, other, third], invitation);
  await thirdContext.close();
  await clickVttNeighbor(guest, 2);
  await master.getByRole('button', {name:/Подтвердить ход|Confirm move/}).click();
  await Promise.all([master, guest, other].map(page => waitPosition(page, '0,0')));

  await master.reload();
  await clickVttEntry(master, vttEntry(master));
  await waitPosition(master, '0,0');
  assert.equal(await playerLink(master).getAttribute('href'), invitation);
  await guest.reload();
  await waitPosition(guest, '0,0');
  assert.equal(await openPlayerHeroes(guest), creatorName);
  await guestHero(guest, 'Мира').click();
  assert.equal(await guest.locator('#assigned-hero-description').inputValue(), 'Лист отредактировал второй игрок');
  await guest.locator('#player-heroes > summary').click();
  await clickVttNeighbor(guest, 5);
  await master.getByRole('button', {name:/Подтвердить ход|Confirm move/}).click();
  await Promise.all([master, guest, other].map(page => waitPosition(page, '0,1')));

  await master.getByRole('button', {name:/Обновить ссылку|Renew link/}).click();
  await master.waitForFunction(oldLink => Array.from(document.querySelectorAll('a')).some(link =>
    link.href.includes('/vtt-play.html#room=') && link.href !== oldLink), invitation);
  const rotated = await playerLink(master).getAttribute('href');
  const previousGuestDocument = await guest.evaluate(() => performance.timeOrigin);
  await guest.goto(rotated);
  await guest.waitForFunction(previous => performance.timeOrigin !== previous, previousGuestDocument);
  await waitPosition(guest, '0,1');
  assert.equal(await openPlayerHeroes(guest), creatorName);
  await guestHero(guest, 'Мира').click();
  assert.equal(await guest.locator('#assigned-hero-description').inputValue(), 'Лист отредактировал второй игрок');
  await guestProgress(other, 'Доступ по этой ссылке закрыт').waitFor({timeout:15000});
  assert.ok(await other.locator('#movement').isDisabled());

  if (!liveRelays) {
    const fresh = await (await newContext()).newPage();
    pages.push(fresh);
    await fresh.clock.install();
    await Promise.all([
      waitForUnavailableInvite(other, () => other.reload(), loopback),
      waitForUnavailableInvite(fresh, () => fresh.goto(invitation), loopback)
    ]);

    await master.close();
    const waitingGuest = await (await newContext()).newPage();
    pages.push(waitingGuest);
    await waitingGuest.clock.install();
    await waitForUnavailableInvite(waitingGuest, () => waitingGuest.goto(rotated), loopback);
    let guestNavigations = 0;
    waitingGuest.on('framenavigated', frame => {
      if (frame === waitingGuest.mainFrame()) guestNavigations++;
    });
    const returningMaster = await masterContext.newPage();
    pages.push(returningMaster);
    await returningMaster.goto(origin);
    await clickVttEntry(returningMaster, vttEntry(returningMaster));
    await waitPosition(returningMaster, '0,1');
    assert.equal(await playerLink(returningMaster).getAttribute('href'), rotated);
    await waitPosition(waitingGuest, '0,1');
    assert.ok(await waitingGuest.locator('#movement').isEnabled());
    assert.equal(guestNavigations, 0);
  }

  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /^\/(?:open|activate|state)(?:\/|$)/.test(url.pathname)), 'no HTTP room API calls');
  assert.ok(!requests.some(url => url.searchParams.has('room')), 'no guest invitation in a static host query');
  console.log('VTT on the static build: three guests, one shared character sheet, filtered map, moves, restored room, reconnection, invitation rotation; no room API.' +
    (liveRelays ? '' : ' Fresh and reloaded expired links show a failure, and a valid invitation recovers without reload.') +
    (simulateRtc ? ' WebRTC connection simulated.' : ' Native WebRTC connection.'));
} catch (error) {
  const states = await Promise.all(pages.map(page => page.evaluate(() => ({
    position: document.querySelector('[data-vtt-position]')?.textContent ?? document.querySelector('#position')?.value,
    status: document.querySelector('#progress, [role="alert"]')?.textContent,
    heroStatus: document.querySelector('#hero-player-status')?.textContent,
    title: document.title
  })).catch(() => undefined)));
  console.error('VTT browser states:', states, 'page errors:', errors);
  throw error;
} finally {
  await browser?.close();
  await site.close();
}
