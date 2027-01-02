import {selectSettingsPage} from './settings-tabs.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {chooseVttStart, clickVttEntry, waitVttResume, vttSelectedTab} from './vtt-start.mjs';

const liveRelays = process.env.VTT_TEST_LIVE_RELAYS === '1';
const simulateRtc = process.env.VTT_TEST_MOCK_RTC === '1';
assert.ok(!liveRelays || !simulateRtc, 'Use real WebRTC when testing the public relays.');
const contextOptions = {viewport:{width:980, height:760}, acceptDownloads:true};
const playerLink = page => page.getByRole('link', {name:/^(Ссылка игроков|Player link)$/});
const vttEntry = page => page.getByRole('button', {name:/^(Гекскроул|Hexcrawl|В игру|Play)$/});
const waitPosition = (page, position) => page.waitForFunction(coordinate =>
  (document.querySelector('[data-vtt-position]')?.textContent ?? document.querySelector('#position')?.value) === coordinate,
position, {timeout:30000});
const guestProgress = (page, text) => page.getByText(text, {exact:true});
const waitingForMaster = 'Ожидание подключения мастера…';
const unavailableInvite = 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.';
const chat = page => page.locator('details.vtt-chat');
const chatRow = (page, text) => chat(page).locator('ol > li').filter({hasText:text});
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`);
const openingChatMessage = 'У брода собралась разведка';
const firstChatMessage = 'Проверяем путь через соседний гекс';
const missedChatMessage = 'Сообщение во время переподключения';
const playerChatName = 'Следопыт';

async function openTab(page, name) {
  const control = tab(page, name);
  if (await control.getAttribute('aria-selected') !== 'true') await control.click();
  assert.equal(await control.getAttribute('aria-selected'), 'true');
  const panel = page.locator(`[id="${await control.getAttribute('aria-controls')}"]`);
  assert.equal(await panel.getAttribute('role'), 'tabpanel');
  await panel.waitFor();
  assert.equal(await page.getByRole('tabpanel').and(page.locator('[aria-labelledby^="vtt-tab-"]')).count(), 1);
  return panel;
}

async function checkTabs(page) {
  const nav = page.getByRole('tablist').filter({has:tab(page,'hexcrawl')});
  await nav.getByRole('tab', {name:/^(Чат|Chat)$/}).waitFor();
  assert.equal(await nav.getByRole('tab').count(), 7);
  assert.equal(await tab(page, 'hexcrawl').getAttribute('aria-selected'), 'true');
  await nav.getByRole('tab', {name:/^(Персонажи|Characters)$/}).waitFor();
  await nav.getByRole('tab', {name:/^(Справочник|Reference library)$/}).waitFor();
  await nav.getByRole('tab', {name:/^(Настройки|Settings)$/}).waitFor();
  const collapse = page.locator('.vtt-panel-header .side-panel-toggle');
  const [tabsBounds, collapseBounds] = await Promise.all([nav.boundingBox(), collapse.boundingBox()]);
  const vertical = await nav.getAttribute('aria-orientation') === 'vertical';
  assert.ok(tabsBounds && collapseBounds && (vertical
    ? Math.abs(tabsBounds.x + tabsBounds.width / 2 - collapseBounds.x - collapseBounds.width / 2) <= 1
    : Math.abs(tabsBounds.y + tabsBounds.height / 2 - collapseBounds.y - collapseBounds.height / 2) <= 1),
  'the VTT tabs align with the panel toggle along their navigation axis');
  await tab(page, 'hexcrawl').press(vertical ? 'ArrowDown' : 'ArrowRight');
  assert.equal(await tab(page, 'battle').getAttribute('aria-selected'), 'true');
  assert.equal(await tab(page, 'hexcrawl').getAttribute('tabindex'), '-1');
  await tab(page, 'battle').press('Home');
  assert.equal(await tab(page, 'world').getAttribute('aria-selected'), 'true', 'Home goes to World at the start of the rail');
  await tab(page, 'world').press('End');
  assert.equal(await tab(page, 'settings').getAttribute('aria-selected'), 'true', 'End goes to the common Settings tab');
  await openTab(page, 'hexcrawl');
  await page.locator('.map-viewport').waitFor();
}

async function openInvite(page) {
  await openTab(page, 'settings');
  await playerLink(page).waitFor();
  const invitation = await playerLink(page).getAttribute('href');
  await openTab(page, 'hexcrawl');
  return invitation;
}

async function setChatOpen(page, open) {
  const panel = await openTab(page, open ? 'chat' : 'hexcrawl');
  if (open) await panel.locator('[data-message] button:enabled').waitFor();
  else await chat(page).waitFor({state:'hidden'});
}

async function submitMessage(page, text) {
  await chat(page).locator('[data-message] input[name=message]').fill(text);
  await chat(page).locator('[data-message] button').click();
}

async function sendChat(page, text) {
  await chat(page).locator('select[name=visibility]').selectOption('public');
  await submitMessage(page, text);
  await chatRow(page, text).waitFor();
}

async function rollDice(page, formula, visibility = 'public') {
  await chat(page).locator('select[name=visibility]').selectOption(visibility);
  await submitMessage(page, formula);
}

async function saveChatProfile(page) {
  await openTab(page,'settings');
  const form = page.locator('#vtt-panel-settings [data-profile]');
  await form.waitFor();
  await form.locator('input[name=name]').fill(playerChatName);
  const color = form.locator('select[name=color]');
  await color.selectOption('#d3c0ff');
  await form.locator('button').click();
  await form.locator('[data-profile-status]').filter({hasText:/Сохранено|Saved/}).waitFor();
  await openTab(page,'chat');
}

async function assertChatExcludedFromExport(page, section, button, extraMessages = []) {
  await openTab(page, 'settings');
  if (await section.evaluate(element => element instanceof HTMLDetailsElement && !element.open)) await section.locator(':scope > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const json = JSON.stringify(JSON.parse(await readFile(await download.path(), 'utf8')));
  assert.ok(!json.includes(firstChatMessage), 'the archive does not include chat history');
  assert.ok(!json.includes(playerChatName), 'chat profile data is separate from the archive');
  for (const message of extraMessages) assert.ok(!json.includes(message), 'the archive does not include offline chat');
  await openTab(page, 'hexcrawl');
}

async function exerciseChat(master, guest, other) {
  const participants = [master, guest, other];
  await Promise.all(participants.map(page => setChatOpen(page, true)));
  assert.equal(await chat(master).getByRole('button', {name:/Очистить|Clear/}).count(), 0);
  assert.equal(await chat(master).locator('input[name=formula]').count(), 0);
  assert.equal(await chat(master).locator('select[name=visibility] option').count(), 2);
  assert.equal(await chat(guest).locator('select[name=visibility] option').count(), 3);
  const backgroundMessage = 'Другие вкладки не прерывают чат';
  await setChatOpen(other, false);
  await sendChat(guest, backgroundMessage);
  await chatRow(master, backgroundMessage).waitFor();
  await setChatOpen(other, true);
  await chatRow(other, backgroundMessage).waitFor();
  const originalAuthor = await chatRow(master, firstChatMessage).locator('strong').textContent();
  assert.match(originalAuthor, /^(Игрок|Player) \d+$/);

  await saveChatProfile(guest);
  await rollDice(guest, '4dF+2');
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

  await submitMessage(guest, '1d6');
  for (const page of participants) {
    const row = chatRow(page, /1d6:/);
    await row.waitFor();
    assert.match(await row.textContent(), /1d6:\s*([1-6])\s*=\s*\1\b/u);
  }
  await submitMessage(guest, 'Вот у вас 1d17 топоров и 2d6+1 монет.');
  const inlineResults = [];
  for (const page of participants) {
    const row = chatRow(page, 'Вот у вас');
    await row.waitFor();
    const results = await row.locator('[data-vtt-inline-roll]').allTextContents();
    assert.equal(results.length, 2);
    assert.match(results[0], /^1d17 = (?:[1-9]|1[0-7])$/);
    assert.match(await row.textContent(), /Вот у вас 1d17 = \d+ топоров и 2d6\+1 = \d+ монет\./);
    inlineResults.push(results);
  }
  assert.deepEqual(inlineResults[0], inlineResults[1]);
  assert.deepEqual(inlineResults[2], inlineResults[1]);
  await rollDice(guest, '2d20kh1+3', 'public');
  await rollDice(guest, '2d20kl1-2', 'public');
  for (const page of participants) {
    for (const [pattern, keep, modifier] of [[/2d20kh1\+3/, Math.max, 3], [/2d20kl1-2/, Math.min, -2]]) {
      const row = chatRow(page, pattern);
      await row.waitFor();
      const result = (await row.textContent()).match(/:\s*\(?(\d+)\)?,\s*\(?(\d+)\)?\s*=\s*(-?\d+)/u);
      assert.ok(result, await row.textContent());
      assert.equal(Number(result[3]), keep(Number(result[1]), Number(result[2])) + modifier);
    }
  }
  await rollDice(guest, '3d4+1', 'self');
  await chatRow(guest, /3d4\+1:.*Только мне/u).waitFor();
  await rollDice(guest, '2d8+1', 'gm');
  const gmRoll = [master, guest].map(page => chatRow(page, /2d8\+1:/u));
  await Promise.all(gmRoll.map(row => row.waitFor()));
  const gmResults = await Promise.all(gmRoll.map(row => row.textContent()));
  assert.equal(gmResults[0].match(/2d8\+1:.*?(?= · )/u)[0], gmResults[1].match(/2d8\+1:.*?(?= · )/u)[0]);
  await submitMessage(guest, 'Для мастера 1d13 монет.');
  await chatRow(master, 'Для мастера').locator('[data-vtt-inline-roll]').waitFor();
  assert.equal(await chatRow(other, 'Для мастера').count(), 0);
  await submitMessage(guest, 'Секретная проверка 100d6');
  await chat(guest).getByText('Проверьте формулу броска', {exact:true}).waitFor();
  await rollDice(master, '1d9', 'gm');
  await chatRow(master, /1d9:/u).waitFor();
  const publicAfterPrivate = 'После скрытых бросков чат обновляется';
  await sendChat(guest, publicAfterPrivate);
  await Promise.all(participants.map(page => chatRow(page, publicAfterPrivate).waitFor()));
  assert.equal(await chatRow(guest, /2d8\+1:/u).count(), 1);
  assert.equal(await chatRow(guest, /1d9:/u).count(), 0);
  assert.equal(await chatRow(master, /3d4\+1:/u).count(), 0);
  assert.equal(await chatRow(other, /3d4\+1:|2d8\+1:/u).count(), 0);
  assert.equal(await chatRow(other, 'Секретная проверка').count(), 0);
  for (const page of [guest, other]) {
    assert.doesNotMatch(await chat(page).locator('p[role=status]').textContent(), /Часть событий пропущена/);
  }
  await Promise.all(participants.map(page => setChatOpen(page, false)));

  await setChatOpen(other,true);
  const tray = other.locator('[data-vtt-dice-host]');
  await tray.waitFor();
  assert.equal(await tab(other, 'chat').getAttribute('aria-selected'), 'true');
  assert.equal(await tray.locator('[data-die]').count(), 7);
  const d20 = tray.locator('[data-die="20"]');
  for (let count = 0; count < 3; count++) await d20.click();
  await tray.getByRole('button', {name:'Убрать d20'}).click();
  await tray.getByRole('button', {name:'Увеличить модификатор'}).click();
  const subtract = tray.getByRole('button', {name:'Уменьшить модификатор'});
  await subtract.click();
  await subtract.click();
  await tray.locator('[data-dice-keep=kh]').click();
  assert.equal(await tray.locator('output[aria-label="Формула броска"]').textContent(), '2d20kh1-1');
  await tray.locator('[data-dice-keep=kl]').click();
  await tray.locator('[data-vtt-dice-submit]').click();
  const trayResult = tray.locator('[data-vtt-dice-result]').filter({hasText:/2d20kl1-1:/u});
  await trayResult.waitFor();
  const result = (await trayResult.textContent()).match(/:\s*\(?(\d+)\)?,\s*\(?(\d+)\)?\s*=\s*(\d+)/u);
  assert.ok(result);
  assert.equal(Number(result[3]), Math.min(Number(result[1]), Number(result[2])) - 1);
  await setChatOpen(other,false);
  await tray.waitFor({state:'hidden'});
  await setChatOpen(master, true);
  await chatRow(master, /2d20kl1-1:/u).waitFor();

  const files = master.locator('[data-vtt-game-files]');
  await assertChatExcludedFromExport(master, files,
    files.getByRole('button', {name:/^(JSON игры мастера|Master game JSON)$/}));
  const archive = guest.locator('#player-archive-actions');
  await assertChatExcludedFromExport(guest, archive, archive.locator('#export-player-archive'));
}

async function importReferenceAsGuestJoins(master) {
  const panel = await openTab(master, 'reference');
  await panel.getByText(/^(Файлы таблиц|Table files)$/).click();
  const title = 'Перенос таблицы при входе игрока';
  const file = {schema:'hexcrawl-reference-tables', version:1, cards:[], tables:[{
    id:crypto.randomUUID(), title, method:'uniform', public:false,
    rows:[{id:crypto.randomUUID(), text:'Путник у переправы'}]
  }]};
  await panel.locator('[data-vtt-reference-import]').setInputFiles({
    name:'hexcrawl-reference-tables.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(file))
  });
  const table = panel.locator('[data-vtt-reference-table]');
  await table.getByRole('heading', {name:title, exact:true}).waitFor();
  await table.getByText('Путник у переправы', {exact:true}).waitFor();
  await table.getByRole('button', {name:/^(Удалить таблицу|Delete table)$/}).click();
  await table.waitFor({state:'hidden'});
  await openTab(master, 'hexcrawl');
}

async function openReferenceCardEdit(panel, title) {
  const cards = panel.getByText(/^(Карточки|Cards)$/);
  if (!await cards.evaluate(element => element.parentElement.open)) await cards.click();
  await panel.locator('[data-card-result]').and(panel.getByRole('button',{name:title,exact:true})).click();
  await panel.locator('[data-vtt-reference-card]').getByRole('button', {
    name:/^(Изменить карточку|Edit card)$/
  }).click();
  return panel.locator('[data-vtt-reference-card-form]');
}

async function saveReferenceCardAsFirstGuestJoins(master, guest, invitation) {
  const panel = await openTab(master, 'reference');
  const cards = panel.getByText(/^(Карточки|Cards)$/);
  const original = 'Путник до входа игрока';
  const edited = 'Путник после входа игрока';
  const editedText = 'Мастер сохранил правку во время входа участника.';
  await cards.click();
  await panel.locator('[data-vtt-reference-new-card]').click();
  const creation = panel.locator('[data-vtt-reference-card-form]');
  await creation.getByLabel(/^(Название|Title)$/).fill(original);
  await creation.getByLabel(/^(Текст|Text)/).fill('Исходное описание путника.');
  await creation.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
  const details = panel.locator('[data-vtt-reference-card]');
  await details.getByRole('heading', {name:original, exact:true}).waitFor();
  await details.getByRole('button', {name:/^(Назад|Back)$/}).click();
  const form = await openReferenceCardEdit(panel, original);
  await form.getByLabel(/^(Название|Title)$/).fill(edited);
  await form.getByLabel(/^(Текст|Text)/).fill(editedText);

  // Hold the master's next room poll until the first guest has registered.
  // The save must work with a stale room revision and an unmodified card.
  if (!liveRelays) await master.clock.pauseAt(new Date(await master.evaluate(() => Date.now() + 1000)));
  try {
    await guest.goto(invitation);
    await waitPosition(guest, '0,1');
    await guest.waitForFunction(() => /^(?:Вы|You): .+/.test(document.querySelector('#hero-player-name')?.textContent ?? ''));
    await form.getByRole('button', {name:/^(Сохранить|Save)$/}).press('Enter');
  } finally {
    if (!liveRelays) await master.clock.resume();
  }
  await details.getByRole('heading', {name:edited, exact:true}).waitFor();
  await details.getByText(editedText, {exact:true}).waitFor();
  assert.equal(await panel.getByRole('alert').count(), 0, 'a guest joining does not reject the pending card edit');
  await details.getByRole('button', {name:/^(Назад|Back)$/}).click();
  await cards.click();
  await openTab(master, 'hexcrawl');
  return edited;
}

async function rejectStaleReferenceCardEdit(master, secondMaster, title) {
  const source = await openTab(master, 'reference');
  const follower = await openTab(secondMaster, 'reference');
  const currentTitle = 'Подтверждённое имя путника';
  const currentText = 'Подтверждённое описание из первой вкладки.';
  const draftTitle = 'Имя из устаревшего черновика';
  const draftText = 'Описание из устаревшего черновика.';
  const firstForm = await openReferenceCardEdit(source, title);
  const secondForm = await openReferenceCardEdit(follower, title);
  await firstForm.getByLabel(/^(Название|Title)$/).fill(currentTitle);
  await firstForm.getByLabel(/^(Текст|Text)/).fill(currentText);
  const draftName = secondForm.getByLabel(/^(Название|Title)$/);
  const draftBody = secondForm.getByLabel(/^(Текст|Text)/);
  await draftName.fill(draftTitle);
  await draftBody.fill(draftText);

  await firstForm.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
  await source.getByRole('heading', {name:currentTitle, exact:true}).waitFor();
  // The follower reads the committed revision while its original form is still open.
  await follower.locator('[data-card-result]').filter({hasText:currentTitle})
    .waitFor({state:'attached'});
  await secondForm.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
  const conflict = follower.getByRole('alert').filter({
    hasText:/^(Карточка изменилась в другой вкладке\. Ваш черновик сохранён в форме\.|The card changed in another tab\. Your draft is still in the form\.)$/
  });
  await conflict.waitFor();
  assert.equal(await draftName.inputValue(), draftTitle);
  assert.equal(await draftBody.inputValue(), draftText);

  const settings = await openTab(master, 'settings');
  const files = settings.locator('[data-vtt-game-files]');

  const [download] = await Promise.all([
    master.waitForEvent('download'), files.getByRole('button', {name:/^(JSON игры мастера|Master game JSON)$/}).click()
  ]);
  const recovered = JSON.parse(await readFile(await download.path(), 'utf8'));
  const saved = recovered.vttMaster.snapshot.recovery.referenceLibrary.cards;
  assert.equal(saved.find(card => card.title === currentTitle)?.text, currentText);
  assert.ok(!saved.some(card => card.title === draftTitle || card.text === draftText),
    'the stale edit must not change the stored card');
  assert.equal(await secondForm.isVisible(), true);
  await secondForm.getByRole('button', {name:/^(Отмена|Cancel)$/}).click();
  await Promise.all([master, secondMaster].map(page => openTab(page, 'hexcrawl')));
}

async function exerciseReferenceLibrary(master, guests) {
  const panel = await openTab(master, 'reference');
  await panel.getByText(/^(Карточки|Cards)$/).click();
  await panel.locator('[data-vtt-reference-new-card]').click();
  const card = panel.locator('[data-vtt-reference-card-form]');
  const privateTitle = 'Тайная болотная жаба';
  const privateText = 'Скрытый сюжет о болоте';
  const publicLabel = 'Болотная жаба у переправы';
  await card.getByLabel(/^(Название|Title)$/).fill(privateTitle);
  await card.getByLabel(/^(Тип|Type)$/).selectOption('creature');
  await card.getByLabel(/^(Текст|Text)$/).fill(privateText);
  await card.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
  const details = panel.locator('[data-vtt-reference-card]');
  await details.getByText(privateTitle, {exact:true}).waitFor();
  await details.getByRole('button', {name:/^(Назад|Back)$/}).click();

  await panel.locator('[data-vtt-reference-new-table]').click();
  const table = panel.locator('[data-vtt-reference-table-form]');
  await table.getByLabel(/^(Название|Title)$/).fill('На переправе');
  await table.getByLabel(/^(Конец диапазона|Range end)$/).fill('6');
  await table.getByLabel(/^(Текст|Text)$/).fill(publicLabel);
  await table.getByLabel(/^(Карточка|Card)$/).selectOption({label:privateTitle});
  await table.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
  await panel.getByRole('heading', {name:'На переправе'}).waitFor();
  await panel.locator('[data-vtt-reference-roll]').click();
  const result = panel.locator('[data-vtt-reference-result]');
  await result.getByText(/^(Только мастер|GM only)$/).waitFor();
  const rollId = await result.getAttribute('data-result-id');
  assert.match(await result.textContent(), /[1-6] · Болотная жаба у переправы/u);
  for (const guest of guests) {
    await setChatOpen(guest, true);
    assert.equal(await chatRow(guest, publicLabel).count(), 0);
    const reading = await openTab(guest, 'reference');
    await reading.getByText('Перемещение отряда',{exact:true}).waitFor();
    assert.equal(await reading.getByText(privateTitle,{exact:true}).count(),0);
    assert.equal(await reading.getByText(privateText,{exact:true}).count(),0);
    await openTab(guest, 'chat');
  }

  const open = result.locator('[data-vtt-reference-open-card]');
  await open.press('Enter');
  await details.getByText(privateText, {exact:true}).waitFor();
  await details.getByRole('button', {name:/^(Назад|Back)$/}).press('Enter');
  await master.waitForFunction(() => document.activeElement?.hasAttribute('data-vtt-reference-open-card'));
  assert.equal(await result.getAttribute('data-result-id'), rollId);
  for (const guest of guests) assert.equal(await chatRow(guest, publicLabel).count(), 0);

  const viewport = master.viewportSize();
  await master.setViewportSize({width:390, height:844});
  const reference = panel.locator('.vtt-reference-library');
  assert.equal(await reference.evaluate(element => element.scrollWidth <= element.clientWidth + 1), true,
    'reference tab fits the 390 px panel');
  const publish = result.locator('[data-vtt-reference-publish]');
  const [openBox, publishBox] = await Promise.all([open.boundingBox(), publish.boundingBox()]);
  assert.ok(openBox && publishBox && (openBox.x + openBox.width <= publishBox.x || openBox.y + openBox.height <= publishBox.y),
    'card and publication have different hit areas');
  if (process.env.VTT_REFERENCE_EVIDENCE_DIR) {
    await panel.screenshot({path:process.env.VTT_REFERENCE_EVIDENCE_DIR + '/reference-narrow.png'});
  }
  await publish.click();
  await result.getByText(/^(Видят игроки|Visible to players)$/).waitFor();
  for (const guest of guests) {
    await chatRow(guest, publicLabel).waitFor();
    assert.equal(await chatRow(guest, publicLabel).count(), 1);
    assert.ok(!(await chat(guest).textContent()).includes(privateTitle));
    assert.ok(!(await chat(guest).textContent()).includes(privateText));
  }
  assert.equal(await result.getAttribute('data-result-id'), rollId);
  if (viewport) await master.setViewportSize(viewport);

  const summary = panel.getByText(/^(Файлы таблиц|Table files)$/);
  if (!await summary.evaluate(element => element.parentElement.open)) await summary.click();
  await panel.getByRole('checkbox', {name:privateTitle, exact:true}).check();
  const [download] = await Promise.all([
    master.waitForEvent('download'), panel.getByRole('button', {name:/^(Скачать JSON|Download JSON)$/}).click()
  ]);
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(exported.tables[0].rows[0].text, publicLabel);
  assert.deepEqual(exported.cards.map(item => item.title), [privateTitle]);
  const settings = await openTab(master, 'settings');
  const files = settings.locator('[data-vtt-section=files]');
  await selectSettingsPage(master,'files');
  const [mapDownload] = await Promise.all([
    master.waitForEvent('download'), files.getByRole('button', {name:/^(JSON карты с таблицами|Map JSON with tables)$/}).click()
  ]);
  const exportedMap = JSON.parse(await readFile(await mapDownload.path(), 'utf8'));
  assert.equal(exportedMap.referenceTables.tables[0].rows[0].text, publicLabel);
  assert.deepEqual(exportedMap.referenceTables.cards, []);
  assert.ok(!JSON.stringify(exportedMap).includes(privateText));
  await openTab(master, 'hexcrawl');
}

async function waitForUnavailableInvite(page, navigate, loopback) {
  // Signaling starts once the WebRTC connection timeout has been scheduled.
  await Promise.all([loopback.waitForRelay(page.context()), navigate()]);
  await guestProgress(page, waitingForMaster).waitFor();
  await page.clock.fastForward(25000);
  await guestProgress(page, unavailableInvite).waitFor({timeout:5000});
  assert.ok(await page.locator('#movement').isDisabled());
}

// Temporary CI diagnostics for the cross-room chat failure. Only installed
// on the new room's GM and guest, never in the application or old-room flow.
// All captured messages/identities belong to this synthetic fixture.
function installRoomSwitchChatTrace() {
  const rows = [], panels = new WeakMap();
  let ordinal = 0, lastPanel;
  const panelId = panel => {
    if (!panel) return null;
    if (!panels.has(panel)) panels.set(panel, ++ordinal);
    return panels.get(panel);
  };
  const snapshot = () => {
    const panel = document.querySelector('details.vtt-chat');
    const button = panel?.querySelector('[data-message] button');
    return {panel:panelId(panel), visible:!!panel?.getClientRects().length,
      selectedTab:document.querySelector('[role=tab][aria-selected=true]')?.getAttribute('data-vtt-tab'),
      heroReady:!!document.querySelector('#hero-player-name')?.textContent?.match(/^(Вы|You):/),
      profileReady:!!document.querySelector('[data-profile]:not([hidden])'),
      disabled:button?.disabled, input:panel?.querySelector('[name=message]')?.value,
      status:panel?.querySelector('p[role=status]')?.textContent,
      liveRows:[...panel?.querySelectorAll('ol > li')??[]].map(row=>row.textContent)};
  };
  const record = (kind, fields={}) => {
    rows.push({kind, clock:Date.now(), performance:performance.now(), ...fields});
    if (rows.length > 180) rows.shift();
  };
  window.vttRoomSwitchChatTrace = {rows, snapshot, mark:label=>record('readiness',{label,...snapshot()})};
  const observePanel = () => {
    const panel = document.querySelector('details.vtt-chat');
    if (panel === lastPanel) return;
    const previous = panelId(lastPanel);
    lastPanel = panel;
    record('mount',{previous,...snapshot()});
  };
  new MutationObserver(observePanel).observe(document,{subtree:true,childList:true});
  observePanel();
  document.addEventListener('submit', event => {
    if (event.target?.matches?.('[data-message]')) record('submit',snapshot());
  },true);
  const NativeRequest = window.Request;
  window.Request = new Proxy(NativeRequest,{construct(target,args,newTarget) {
    const request = Reflect.construct(target,args,newTarget);
    if (new URL(request.url).searchParams.get('view') !== 'chat') return request;
    let action;
    try { if (typeof args[1]?.body === 'string') action=JSON.parse(args[1].body); } catch { /* diagnostic only */ }
    const details = {method:request.method, client:request.headers.get('x-vtt-chat-client'),
      action:action?.kind, requestId:action?.requestId, text:action?.text??action?.action?.text,
      panel:panelId(document.querySelector('details.vtt-chat'))};
    record('request',details);
    if (request.method==='POST') request.signal.addEventListener('abort',()=>record('request-abort',details),{once:true});
    return request;
  }});
  const responseDetails = data => data?.profile&&Array.isArray(data.events)
    ? {cursor:data.cursor, serverClock:data.guestChatClock, events:data.events.map(({kind,text,eventId,at,sequence})=>({kind,text,eventId,at,sequence}))}
    : data?.eventId || data?.error ? {eventId:data.eventId, ok:data.ok, error:data.error, code:data.code} : null;
  const makeJson = Response.json;
  Response.json = function(data, init) {
    const details=responseDetails(data);
    if (details) record('authority-response',{status:init?.status??200,...details});
    return makeJson.call(this,data,init);
  };
  const readJson = Response.prototype.json;
  Response.prototype.json = async function(...args) {
    const data=await readJson.apply(this,args);
    const details=responseDetails(data);
    if(details) record('received-response',{status:this.status,...details});
    return data;
  };
}

async function changeGuestRoom(guest, invitation) {
  const previousDocument = await guest.evaluate(() => {
    const marker = crypto.randomUUID();
    document.documentElement.dataset.vttTestDocument = marker;
    return marker;
  });
  await guest.goto(invitation);
  await guest.waitForFunction(marker => document.documentElement.dataset.vttTestDocument !== marker, previousDocument);
}

async function closeLastMaster(master, guest) {
  await master.close();
  // WebRTC can report the closed channel before the guest starts signaling again.
  await guest.clock.fastForward(25000);
  await guestProgress(guest, 'Связь с комнатой потеряна').waitFor();
}

async function queueWhileMasterIsAway(guest) {
  const expired = 'Сообщение, для которого истечёт окно догрузки';
  const replayed = 'Сообщение после закрытия вкладки мастера';
  assert.ok(await chat(guest).locator('[data-message] button').isEnabled(),
    'a connected guest can still submit messages after the last master tab closes');
  const beforeExpired = await guest.evaluate(() => Date.now());
  await sendChat(guest, expired);
  await guest.clock.fastForward(61000);
  const beforeReplayed = await guest.evaluate(() => Date.now());
  await sendChat(guest, replayed);
  await guest.clock.fastForward(60000);
  assert.equal(await chatRow(guest, expired).count(), 1);
  assert.equal(await chatRow(guest, replayed).count(), 1);
  return {expired, replayed, beforeExpired, beforeReplayed};
}

async function verifyChatAfterMasterReturns(master, guest, other, pending) {
  const {expired, replayed, beforeExpired, beforeReplayed} = pending;
  const participants = [master, guest, other];
  await Promise.all(participants.map(page => setChatOpen(page, true)));
  await Promise.all(participants.map(page => chatRow(page, replayed).waitFor()));
  const now = await guest.evaluate(() => Date.now());
  assert.ok(now - beforeExpired >= 120000, 'the expired message is outside the replay window');
  assert.ok(now - beforeReplayed >= 60000 && now - beforeReplayed < 120000,
    'the eligible message arrived after at least 60 seconds and before 120 seconds');
  const confirmed = 'Подтверждена связь с вновь открытой комнатой';
  await sendChat(guest, confirmed);
  await Promise.all(participants.map(page => chatRow(page, confirmed).waitFor()));
  for (const page of participants) assert.equal(await chatRow(page, replayed).count(), 1);
  assert.equal(await chatRow(guest, expired).count(), 1, 'the author keeps the expired row locally');
  for (const page of [master, other]) assert.equal(await chatRow(page, expired).count(), 0);
  const files = master.locator('[data-vtt-game-files]');
  await assertChatExcludedFromExport(master, files, files.getByRole('button', {name:/^(JSON игры мастера|Master game JSON)$/}), [expired, replayed]);
  await assertChatExcludedFromExport(guest, guest.locator('#player-archive-actions'), guest.locator('#export-player-archive'), [expired, replayed]);
  return {expiredAgeMs:now-beforeExpired, replayedAgeMs:now-beforeReplayed};
}

async function openPlayerHeroes(page) {
  const panel = await openTab(page, 'characters');
  // The Classic folio hides the redundant player banner. The registration
  // result still carries the actual identity used by the sharing picker.
  const identity = panel.locator('#hero-player-name').filter({hasText:/^(?:Вы|You): .+/});
  await identity.waitFor({state:'attached'});
  const name = (await identity.textContent()).replace(/^(?:Вы|You): /, '');
  assert.ok(name);
  return name;
}

async function shareHeroWith(page, playerName) {
  const settings = await openTab(page, 'settings');
  const sharing = settings.locator('details').filter({has:page.locator('#assigned-hero-share-player')});
  if (!await sharing.evaluate(node => node.open)) await sharing.locator(':scope > summary').click();
  await sharing.locator('#assigned-hero-share-player').selectOption({label:playerName});
  await sharing.locator('#share-assigned-hero').click();
}

const aboutHero = page => page.getByRole('button',{name:/^(О персонаже|About)$/}).click();
const guestHero = (page, name) => page.locator('#assigned-heroes').getByRole('button', {name, exact:true});

async function exerciseSharedHero(master, [creator, collaborator, third]) {
  const players = await Promise.all([creator, collaborator, third].map(openPlayerHeroes));
  assert.equal(new Set(players).size, players.length, 'each browser has a distinct player identity');
  const heroName = 'Мира';
  const masterHeroes = (await openTab(master, 'characters')).locator('[data-vtt-section="heroes"]');
  const masterHero = masterHeroes.getByRole('button', {name:heroName, exact:true});

  await creator.locator('.crow-create-toggle').click();
  await creator.locator('#create-assigned-hero').click();
  await creator.locator('#assigned-hero-name').fill(heroName);
  await creator.locator('#assigned-hero-description').fill('Лист создал игрок');
  await creator.locator('#save-assigned-hero').click();
  await Promise.all([guestHero(creator, heroName).waitFor(), masterHero.waitFor()]);
  assert.equal(await guestHero(collaborator, heroName).count(), 0);
  assert.equal(await guestHero(third, heroName).count(), 0);

  await masterHero.click();
  await aboutHero(masterHeroes);
  const descriptionButton = page=>page.getByRole('button',{name:/^(Изменить описание|Edit description)$/});
  const descriptionEditor = page=>page.getByRole('textbox',{name:/^(Изменить описание|Edit description)$/});
  await descriptionButton(masterHeroes).getByText('Лист создал игрок',{exact:true}).waitFor();
  await descriptionButton(masterHeroes).click();
  await descriptionEditor(masterHeroes).fill('Лист отредактировал мастер');
  await descriptionEditor(masterHeroes).press('Control+Enter');
  await descriptionButton(masterHeroes).getByText('Лист отредактировал мастер',{exact:true}).waitFor();

  await guestHero(creator, heroName).click();
  await shareHeroWith(creator, players[1]);
  await openTab(collaborator, 'characters');
  await guestHero(collaborator, heroName).click();
  await aboutHero(collaborator);
  await descriptionButton(collaborator).getByText('Лист отредактировал мастер',{exact:true}).waitFor();
  assert.equal(await guestHero(third, heroName).count(), 0);

  await descriptionButton(collaborator).click();
  await descriptionEditor(collaborator).fill('Лист отредактировал второй игрок');
  await descriptionEditor(collaborator).press('Tab');
  await descriptionButton(collaborator).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();
  await guestHero(collaborator, heroName).click();
  await shareHeroWith(collaborator, players[2]);
  await openTab(third, 'characters');
  await guestHero(third, heroName).click();
  await aboutHero(third);
  await descriptionButton(third).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();

  await creator.reload();
  assert.equal(await openPlayerHeroes(creator), players[0]);
  await guestHero(creator, heroName).click();
  await aboutHero(creator);
  await descriptionButton(creator).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();
  assert.equal(await masterHero.count(), 1, 'all controllers use the same sheet');
  await masterHero.click();
  await descriptionButton(masterHeroes).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();
  await Promise.all([master, creator, collaborator, third].map(page => openTab(page, 'hexcrawl')));
  return players[0];
}

const site = await preview({...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1', port:0}});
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
    await context.addInitScript(() => {
      const readJson = Response.prototype.json;
      const trace = [];
      window.vttProposalTrace = trace;
      Response.prototype.json = async function (...args) {
        const data = await readJson.apply(this, args);
        const state = data?.view ?? data;
        if (Number.isSafeInteger(state?.revision) && Object.hasOwn(state, 'proposal')) {
          trace.push({revision:state.revision, proposal:state.proposal, route:state.proposedRoute, status:this.status});
        } else if (data?.profile && Array.isArray(data.events)) {
          const author = data.proposalAuthor;
          trace.push({author:author && {role:author.role, number:author.number, name:author.name}});
        } else if (data?.error === 'Action not applied') {
          trace.push({status:this.status, rejected:true});
        }
        if (trace.length > 36) trace.shift();
        return data;
      };
    });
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
  if (!liveRelays) await Promise.all([master, other].map(page => page.clock.install()));
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0, r:1};
  fixture.map.gmNotesByHexKey['0,1'] = 'Заметка только мастера';
  await master.goto(origin);
  await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(master, {name:'map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await vttEntry(master).click();
  const starting = master.locator('[data-vtt-start]');
  await starting.getByRole('status').filter({hasText:/Стартовый гекс: 0,1|Starting hex: 0,1/}).waitFor({state:"attached"});
  assert.equal(await starting.locator('[data-vtt-start-pick]').isVisible(), false);
  assert.ok(await starting.locator('[data-vtt-start-confirm]').isEnabled(), 'editor selection is eligible for explicit confirmation');
  assert.equal(await master.locator('[data-vtt-party]').count(),0,'selection alone never places the party');
  await chooseVttStart(master);
  await checkTabs(master);
  const invitation = await openInvite(master);
  assert.match(invitation, /\/vtt-play\.html#room=[A-Za-z0-9_-]{22}&host=[a-f0-9]{64}$/);

  await setChatOpen(master, true);
  await sendChat(master, openingChatMessage);
  const joinedCard = await saveReferenceCardAsFirstGuestJoins(master, guest, invitation);
  await importReferenceAsGuestJoins(master);
  await checkTabs(guest);
  await setChatOpen(guest, true);
  await chatRow(guest, openingChatMessage).waitFor();
  await sendChat(guest, firstChatMessage);
  await other.goto(invitation);
  await checkTabs(other);
  await setChatOpen(other, true);
  await chatRow(other, openingChatMessage).waitFor();
  await chatRow(other, firstChatMessage).waitFor();
  await Promise.all([master, guest, other].map(page => waitPosition(page, '0,1')));
  assert.ok(await guest.locator('#map polygon[data-cell]').count() <
    await master.locator('polygon.hex[data-hex-key]:not(.candidate)').count());
  assert.doesNotMatch(await guest.locator('body').textContent(), /Заметка только мастера/);
  await exerciseReferenceLibrary(master, [guest, other]);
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
  assert.equal(await chatRow(guest, /2d8\+1:/u).count(), 1);
  await openTab(guest,'settings');
  await guest.locator('#vtt-panel-settings [data-profile]').waitFor();
  assert.equal(await guest.locator('#vtt-panel-settings [data-profile] input[name=name]').inputValue(), playerChatName);
  await openTab(guest,'chat');

  const thirdContext = await newContext();
  const third = await thirdContext.newPage();
  pages.push(third);
  await third.goto(invitation);
  await waitPosition(third, '0,1');
  await setChatOpen(third, true);
  const liveChatMessage = 'Новый участник тоже слышит';
  await sendChat(master, liveChatMessage);
  await chatRow(third, liveChatMessage).waitFor();
  for (const text of [openingChatMessage, firstChatMessage, missedChatMessage]) {
    await chatRow(third, text).waitFor();
    assert.equal(await chatRow(third, text).count(), 1);
  }
  assert.equal(await chatRow(third, /3d4\+1:|2d8\+1:|1d9:|Для мастера/u).count(), 0, 'history respects roll visibility');
  await Promise.all([master, guest, third].map(page => setChatOpen(page, false)));
  const creatorName = await exerciseSharedHero(master, [guest, other, third]);
  await thirdContext.close();
  const secondMaster = await masterContext.newPage();
  pages.push(secondMaster);
  await secondMaster.goto(origin);
  await clickVttEntry(secondMaster, vttEntry(secondMaster));
  await waitPosition(secondMaster, '0,1');
  assert.equal(await openInvite(secondMaster), invitation);
  await rejectStaleReferenceCardEdit(master, secondMaster, joinedCard);
  await clickVttNeighbor(secondMaster, 2);
  await setChatOpen(master, true);
  await setChatOpen(secondMaster, true);
  const secondTabMessage = 'Сообщение из второй вкладки мастера';
  await sendChat(secondMaster, secondTabMessage);
  await rollDice(secondMaster, '2dF-1');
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
  const guestProposalStatus = guest.locator('#progress');
  assert.equal(await guestProposalStatus.isVisible(),false,'movement status stays off the Chat panel');
  await setChatOpen(guest, false);
  await guestProposalStatus.filter({hasText:/^Ход предложен$/}).waitFor();
  await setChatOpen(secondMaster, false);
  await secondMaster.getByRole('button', {name:/Отменить ход|Cancel move/}).click();
  await proposalAuthor.waitFor({state:'hidden'});

  await Promise.all([guest, other].map(page => setChatOpen(page, false)));
  // The guest builds the next path and its optimistic revision from the
  // locally rendered proposal, which may lag behind the master's view.
  await guestProposalStatus.waitFor({state:'hidden'});
  await clickVttNeighbor(guest, 2);
  const firstMove = /\(0, 1\) → \(0, 0\)/;
  await setChatOpen(secondMaster, true);
  await proposalAuthor.filter({hasText:playerChatName}).waitFor();
  await chat(secondMaster).locator('[data-chat-proposal-author]').filter({hasText:playerChatName}).waitFor();
  console.log('Proposal handover:', await Promise.all([master, secondMaster, guest].map(page =>
    page.evaluate(() => window.vttProposalTrace.slice(-12)))));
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
  const journal = secondMaster.locator('[data-vtt-route-journal]');
  await journal.getByText(/^(Последний ход|Last move)/).click();
  await journal.getByText('0, 1 → 0, 0', {exact:false}).waitFor();
  assert.equal(await guest.locator('[data-vtt-route-journal]').count(), 0);
  assert.equal(await journal.locator('[data-vtt-end-expedition]').count(),1);
  await journal.locator('[data-vtt-route-archive]').click();
  const expedition = journal.getByRole('button', {name:/^(Текущий маршрут|Current route)/});
  await expedition.click();
  await journal.getByText(/^(Ход|Move) 1/).click();
  await journal.getByText('0, 1 → 0, 0', {exact:false}).waitFor();
  if (process.env.VTT_ROUTE_SCREENSHOT_PATH) {
    await journal.screenshot({path:process.env.VTT_ROUTE_SCREENSHOT_PATH});
  }
  await journal.locator('[data-vtt-route-last]').click();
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
  if (!liveRelays) await guest.clock.install();
  await guest.goto(invitation);
  await waitPosition(guest, '0,0');
  await setChatOpen(guest, true);
  await chatRow(guest, missedDuringHandover).waitFor();
  assert.equal(await chatRow(guest, missedDuringHandover).count(), 1);
  await setChatOpen(guest, false);

  const beforeMasterReload = await vttSelectedTab(master);
  await master.reload();
  await waitVttResume(master, beforeMasterReload);
  await waitPosition(master, '0,0');
  assert.equal(await openInvite(master), invitation);
  await guest.reload();
  await waitPosition(guest, '0,0');
  assert.equal(await openPlayerHeroes(guest), creatorName);
  await guestHero(guest, 'Мира').click();
  await aboutHero(guest);
  await guest.getByRole('button',{name:/^(Изменить описание|Edit description)$/}).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();
  await openTab(guest, 'hexcrawl');
  await clickVttNeighbor(guest, 5);
  await master.getByRole('button', {name:/Подтвердить ход|Confirm move/}).click();
  await Promise.all([master, guest, other].map(page => waitPosition(page, '0,1')));
  await setChatOpen(guest, true);
  await chatRow(guest, /\(0, 0\) → \(0, 1\)/).waitFor();
  assert.equal(await chatRow(guest, firstMove).count(), 1, 'reconnecting does not repeat a prior confirmed move');
  await setChatOpen(guest, false);

  await openTab(master, 'settings');
  master.once('dialog',d=>d.accept());await master.locator('[data-vtt-game-files] [data-saved-game-renew]').click();
  await master.waitForFunction(oldLink => Array.from(document.querySelectorAll('a')).some(link =>
    link.href.includes('/vtt-play.html#room=') && link.href !== oldLink), invitation);
  const rotated = await playerLink(master).getAttribute('href');
  await changeGuestRoom(guest, rotated);
  await waitPosition(guest, '0,1');
  await setChatOpen(guest, true);
  await chatRow(guest, firstChatMessage).waitFor();
  await openTab(guest,'settings');
  await guest.locator('#vtt-panel-settings [data-profile]').waitFor();
  assert.equal(await guest.locator('#vtt-panel-settings [data-profile] input[name=name]').inputValue(), playerChatName);
  await openTab(guest,'chat');
  await setChatOpen(guest, false);
  assert.equal(await openPlayerHeroes(guest), creatorName);
  await guestHero(guest, 'Мира').click();
  await aboutHero(guest);
  await guest.getByRole('button',{name:/^(Изменить описание|Edit description)$/}).getByText('Лист отредактировал второй игрок',{exact:true}).waitFor();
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

    await setChatOpen(guest, true);
    await closeLastMaster(master, guest);
    const pending = await queueWhileMasterIsAway(guest);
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
    // Signed WebRTC signaling rejects clocks that differ by more than 90 seconds.
    const guestTime = new Date(await guest.evaluate(() => Date.now()));
    await waitingGuest.clock.setSystemTime(guestTime);
    await returningMaster.clock.install({time:guestTime});
    await returningMaster.goto(origin);
    await clickVttEntry(returningMaster, vttEntry(returningMaster));
    await waitPosition(returningMaster, '0,1');
    assert.equal(await openInvite(returningMaster), rotated);
    await waitPosition(waitingGuest, '0,1');
    assert.ok(await waitingGuest.locator('#movement').isEnabled());
    assert.equal(guestNavigations, 0);
    const measured = await verifyChatAfterMasterReturns(returningMaster, guest, waitingGuest, pending);
    const anotherMaster = await masterContext.newPage();
    pages.push(anotherMaster);
    await anotherMaster.goto(origin);
    await clickVttEntry(anotherMaster, vttEntry(anotherMaster));
    await setChatOpen(anotherMaster, true);
    await chatRow(anotherMaster, pending.replayed).waitFor();
    assert.equal(await chatRow(anotherMaster, pending.replayed).count(), 1);
    assert.equal(await chatRow(anotherMaster, pending.expired).count(), 0);
    console.log('AC05 offline chat replay:', measured, 'author=1 master=1 other=1 expiredRemote=0');

    const differentMaster = await (await newContext()).newPage();
    pages.push(differentMaster);
    await differentMaster.clock.install({time: new Date(await guest.evaluate(() => Date.now()))});
    await differentMaster.goto(origin);
    await differentMaster.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(differentMaster, {name:'different-map.json', mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(fixture))});
    await differentMaster.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await clickVttEntry(differentMaster, vttEntry(differentMaster));
    const differentInvite = await openInvite(differentMaster);
    assert.notEqual(differentInvite, rotated);

    await anotherMaster.close();
    await waitingGuest.close();
    await setChatOpen(guest, true);
    await closeLastMaster(returningMaster, guest);
    const abandoned = 'Сообщение из закрытой комнаты';
    await sendChat(guest, abandoned);
    const closedAt = Date.now();
    await differentMaster.evaluate(installRoomSwitchChatTrace);
    await guest.context().addInitScript(installRoomSwitchChatTrace);
    await changeGuestRoom(guest, differentInvite);
    await waitPosition(guest, '0,1');
    await Promise.all([guest, differentMaster].map(page => setChatOpen(page, true)));
    const inDifferentRoom = 'Контрольное сообщение в другой комнате';
    for (const page of [guest,differentMaster]) await page.evaluate(()=>window.vttRoomSwitchChatTrace.mark('before-control-send'));
    try {
      await sendChat(guest, inDifferentRoom);
      await chatRow(differentMaster, inDifferentRoom).waitFor();
    } finally {
      for (const [role,page] of [['guest',guest],['master',differentMaster]]) {
        console.log('Room-switch chat diagnostic',role,JSON.stringify(await page.evaluate(()=>({
          state:window.vttRoomSwitchChatTrace?.snapshot(), trace:window.vttRoomSwitchChatTrace?.rows
        })).catch(error=>({diagnosticError:String(error)}))));
      }
    }
    assert.equal(await chatRow(differentMaster, abandoned).count(), 0);
    assert.equal(await chatRow(guest, abandoned).count(), 0);

    const reopenedMaster = await masterContext.newPage();
    pages.push(reopenedMaster);
    await reopenedMaster.goto(origin);
    await clickVttEntry(reopenedMaster, vttEntry(reopenedMaster));
    await changeGuestRoom(guest, rotated);
    await waitPosition(guest, '0,1');
    await Promise.all([guest, reopenedMaster].map(page => setChatOpen(page, true)));
    const reopenedGuest = 'Контрольное сообщение после закрытия всех вкладок';
    await sendChat(guest, reopenedGuest);
    await chatRow(reopenedMaster, reopenedGuest).waitFor();
    const reopenAgeMs = Date.now() - closedAt;
    assert.ok(reopenAgeMs < 120000, 'the pending queue vanished before TTL because its document closed');
    assert.equal(await chatRow(reopenedMaster, abandoned).count(), 0);
    assert.equal(await chatRow(guest, abandoned).count(), 1, 'a room-scoped local history row survives reopening');
    console.log('AC05 restored-room isolation:', {reopenAgeMs, reopenedMasterRows:0, localAuthorRows:1});
  }

  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /^\/(?:open|activate|state)(?:\/|$)/.test(url.pathname)), 'no HTTP room API calls');
  assert.ok(!requests.some(url => url.searchParams.has('room')), 'no guest invitation in a static host query');
  console.log('VTT on the static build: tabs, automatic starting hex selection, three guests, pre-join chat history, dice formulas and privacy, movement history, one shared character sheet, filtered map, restored room, reconnection, invitation rotation; no room API.' +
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
  const traces = await Promise.all(pages.map(page => page.isClosed() ? undefined :
    page.evaluate(() => window.vttProposalTrace?.slice(-12)).catch(() => undefined)));
  console.error('VTT browser states:', states, 'proposal traces:', traces, 'page errors:', errors);
  throw error;
} finally {
  await browser?.close();
  await site.close();
}
