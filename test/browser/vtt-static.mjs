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
const chat = page => page.locator('details.vtt-chat');
const chatRow = (page, text) => chat(page).locator('ol > li').filter({hasText:text});
const firstChatMessage = 'Проверяем путь через соседний гекс';
const missedChatMessage = 'Сообщение во время переподключения';
const playerChatName = 'Следопыт';

async function setChatOpen(page, open) {
  const panel = chat(page);
  await panel.waitFor({state:'attached'});
  if (await panel.evaluate(element => element.open) !== open) await panel.locator(':scope > summary').click();
  if (open) await panel.locator('[data-message] button:enabled').waitFor();
}

async function sendChat(page, text) {
  await chat(page).locator('[data-message] input[name=message]').fill(text);
  await chat(page).locator('[data-message] button').click();
  await chatRow(page, text).waitFor();
}

async function saveChatProfile(page) {
  const form = chat(page).locator('[data-profile]');
  await form.locator('input[name=name]').fill(playerChatName);
  const color = form.locator('select[name=color]');
  await color.selectOption('#d3c0ff');
  await form.locator('button').click();
}

async function assertChatExcludedFromExport(page, section, button) {
  await section.locator(':scope > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const json = JSON.stringify(JSON.parse(await readFile(await download.path(), 'utf8')));
  assert.ok(!json.includes(firstChatMessage), 'the archive does not include chat history');
  assert.ok(!json.includes(playerChatName), 'chat profile data is separate from the archive');
  await section.locator(':scope > summary').click();
}

async function exerciseChat(master, guest, other) {
  const participants = [master, guest, other];
  await Promise.all(participants.map(page => setChatOpen(page, true)));
  assert.equal(await chat(master).getByRole('button', {name:/Очистить|Clear/}).count(), 0);
  await setChatOpen(other, false);
  await sendChat(guest, firstChatMessage);
  await chatRow(master, firstChatMessage).waitFor();
  await setChatOpen(other, true);
  await chatRow(other, firstChatMessage).waitFor();
  const originalAuthor = await chatRow(master, firstChatMessage).locator('strong').textContent();
  assert.match(originalAuthor, /^(Игрок|Player) \d+$/);

  await saveChatProfile(guest);
  await chat(guest).locator('[data-roll] input[name=formula]').fill('4dF+2');
  await chat(guest).locator('[data-roll] button[type=submit], [data-roll] button:not([type])').click();
  const rolls = participants.map(page => chatRow(page, /4dF\+2/));
  await Promise.all(rolls.map(row => row.waitFor()));
  const results = await Promise.all(rolls.map(row => row.textContent()));
  assert.equal(new Set(results).size, 1, 'each participant sees the same Fudge dice and total');
  const roll = results[0].match(/4dF\+2:\s*([−+0](?:,\s*[−+0]){3})\s*=\s*(-?\d+)/u);
  assert.ok(roll, results[0]);
  const faces = roll[1].split(/,\s*/).map(face => ({'−':-1, '0':0, '+':1})[face]);
  assert.equal(Number(roll[2]), faces.reduce((total, face) => total + face, 2));
  for (const row of rolls) {
    assert.equal(await row.locator('strong').textContent(), playerChatName);
    assert.equal(await row.locator('strong').evaluate(author => getComputedStyle(author).color), 'rgb(211, 192, 255)');
  }
  assert.equal(await chatRow(master, firstChatMessage).locator('strong').textContent(), originalAuthor);
  await Promise.all(participants.map(page => setChatOpen(page, false)));

  const files = master.locator('[data-vtt-section=files]');
  await assertChatExcludedFromExport(master, files,
    files.getByRole('button', {name:/^(JSON игры мастера|Master game JSON)$/}));
  const archive = guest.locator('#player-archive-actions');
  await assertChatExcludedFromExport(guest, archive, archive.locator('#export-player-archive'));
}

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

async function exerciseSharedHero(master, [creator, collaborator, third]) {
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
  const [initialMaster, initialGuest, other] = await Promise.all([masterContext.newPage(), guestContext.newPage(), otherContext.newPage()]);
  let master = initialMaster;
  let guest = initialGuest;
  pages = [master, guest, other];
  await other.setViewportSize({width:390, height:844});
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
  await exerciseChat(master, guest, other);

  await guest.close();
  await setChatOpen(master, true);
  await sendChat(master, missedChatMessage);
  guest = await guestContext.newPage();
  pages.push(guest);
  await guest.goto(invitation);
  await waitPosition(guest, '0,1');
  await setChatOpen(guest, true);
  await chatRow(guest, firstChatMessage).waitFor();
  await chatRow(guest, missedChatMessage).waitFor();
  assert.equal(await chat(guest).locator('[data-profile] input[name=name]').inputValue(), playerChatName);

  const thirdContext = await newContext();
  const third = await thirdContext.newPage();
  pages.push(third);
  await third.goto(invitation);
  await waitPosition(third, '0,1');
  await setChatOpen(third, true);
  const liveChatMessage = 'Новый участник тоже слышит';
  await sendChat(master, liveChatMessage);
  await chatRow(third, liveChatMessage).waitFor();
  assert.equal(await chatRow(third, firstChatMessage).count(), 0);
  assert.equal(await chatRow(third, missedChatMessage).count(), 0);
  await Promise.all([master, guest, third].map(page => setChatOpen(page, false)));
  const creatorName = await exerciseSharedHero(master, [guest, other, third]);
  await thirdContext.close();
  const secondMaster = await masterContext.newPage();
  pages.push(secondMaster);
  await secondMaster.goto(origin);
  await clickVttEntry(secondMaster, vttEntry(secondMaster));
  await waitPosition(secondMaster, '0,1');
  assert.equal(await playerLink(secondMaster).getAttribute('href'), invitation);
  await clickVttNeighbor(secondMaster, 2);
  await setChatOpen(master, true);
  await setChatOpen(secondMaster, true);
  const secondTabMessage = 'Сообщение из второй вкладки мастера';
  await sendChat(secondMaster, secondTabMessage);
  await chat(secondMaster).locator('[data-roll] input[name=formula]').fill('2dF-1');
  await chat(secondMaster).locator('[data-roll] button[type=submit], [data-roll] button:not([type])').click();
  const rolls = [];
  for (const page of [master, secondMaster, guest, other]) {
    await setChatOpen(page, true);
    await chatRow(page, secondTabMessage).waitFor();
    assert.equal(await chatRow(page, secondTabMessage).count(), 1);
    const row = chatRow(page, /2dF-1/);
    await row.waitFor();
    assert.equal(await row.count(), 1);
    const result = (await row.textContent()).match(/2dF-1:\s*.+/u);
    assert.ok(result);
    rolls.push(result[0]);
  }
  assert.equal(new Set(rolls).size, 1, 'all tabs see the same roll from the second master tab');
  const proposalAuthor = chat(master).locator('[data-chat-proposal-author]');
  await proposalAuthor.filter({hasText:/Ведущий|GM/}).waitFor();
  await secondMaster.getByRole('button', {name:/Отменить ход|Cancel move/}).click();
  await proposalAuthor.waitFor({state:'hidden'});

  await Promise.all([guest, other].map(page => setChatOpen(page, false)));
  await clickVttNeighbor(guest, 2);
  const firstMove = /\(0, 1\) → \(0, 0\)/;
  await proposalAuthor.filter({hasText:playerChatName}).waitFor();
  await chat(secondMaster).locator('[data-chat-proposal-author]').filter({hasText:playerChatName}).waitFor();
  assert.equal(await chatRow(master, firstMove).count(), 0, 'a movement proposal is not a confirmed move');
  await Promise.all([master, secondMaster].map(page => setChatOpen(page, false)));
  await secondMaster.getByRole('button', {name:/Подтвердить ход|Confirm move/}).click();
  await Promise.all([master, secondMaster, guest, other].map(page => waitPosition(page, '0,0')));
  for (const page of [master, secondMaster, guest, other]) {
    await setChatOpen(page, true);
    await chatRow(page, firstMove).waitFor();
    assert.equal(await chatRow(page, firstMove).count(), 1);
    await setChatOpen(page, false);
  }
  const missedDuringHandover = 'Сообщение до смены вкладки мастера';
  await guest.close();
  await setChatOpen(master, true);
  await sendChat(master, missedDuringHandover);
  await setChatOpen(other, true);
  await chatRow(other, missedDuringHandover).waitFor();
  await master.close();
  master = secondMaster;
  guest = await guestContext.newPage();
  pages.push(guest);
  await guest.goto(invitation);
  await waitPosition(guest, '0,0');
  await setChatOpen(guest, true);
  await chatRow(guest, missedDuringHandover).waitFor();
  assert.equal(await chatRow(guest, missedDuringHandover).count(), 1);
  await setChatOpen(guest, false);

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
  await setChatOpen(guest, true);
  await chatRow(guest, /\(0, 0\) → \(0, 1\)/).waitFor();
  assert.equal(await chatRow(guest, firstMove).count(), 1, 'reconnecting does not repeat a prior confirmed move');
  await setChatOpen(guest, false);

  await master.getByRole('button', {name:/Обновить ссылку|Renew link/}).click();
  await master.waitForFunction(oldLink => Array.from(document.querySelectorAll('a')).some(link =>
    link.href.includes('/vtt-play.html#room=') && link.href !== oldLink), invitation);
  const rotated = await playerLink(master).getAttribute('href');
  const previousGuestDocument = await guest.evaluate(() => performance.timeOrigin);
  await guest.goto(rotated);
  await guest.waitForFunction(previous => performance.timeOrigin !== previous, previousGuestDocument);
  await waitPosition(guest, '0,1');
  await setChatOpen(guest, true);
  await chatRow(guest, firstChatMessage).waitFor();
  assert.equal(await chat(guest).locator('[data-profile] input[name=name]').inputValue(), playerChatName);
  await setChatOpen(guest, false);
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
  console.log('VTT on the static build: three guests, chat and shared dice, movement history, one shared character sheet, filtered map, restored room, reconnection, invitation rotation; no room API.' +
    (liveRelays ? '' : ' Fresh and reloaded expired links show a failure, and a valid invitation recovers without reload.') +
    (simulateRtc ? ' WebRTC connection simulated.' : ' Native WebRTC connection.'));
} catch (error) {
  const states = await Promise.all(pages.map(page => page.evaluate(() => ({
    position: document.querySelector('[data-vtt-position]')?.textContent ?? document.querySelector('#position')?.value,
    status: document.querySelector('#progress, [role="alert"]')?.textContent,
    heroStatus: document.querySelector('#hero-player-status')?.textContent,
    chatStatus: document.querySelector('.vtt-chat > [role="status"]')?.textContent,
    title: document.title
  })).catch(() => undefined)));
  console.error('VTT browser states:', states, 'page errors:', errors);
  throw error;
} finally {
  await browser?.close();
  await site.close();
}
