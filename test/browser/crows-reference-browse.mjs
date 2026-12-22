import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
import {crowPT3TableIds, crowPT3LookupRows} from '../../scripts/vtt-preview/crow-reference-catalog.mjs';

async function openReference(crows) {
  const context = await browser.newContext({viewport:{width:980,height:850}});
  await loopback.attach(context);
  const page = await context.newPage();
  const map = structuredClone(fixture);
  map.ui.crowsEnabled = crows;
  await page.goto(new URL('?lang=ru',origin).href);
  await page.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await page.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(map))});
  await page.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(page);
  await page.locator('[role=tab][data-vtt-tab=reference]').click();
  return {context,panel:page.locator('#vtt-panel-reference')};
}
try {
  const classic = await openReference(false);
  assert.equal(await classic.panel.locator('option[value^="system:"]').count(),0);
  await classic.context.close();
  const {panel,context} = await openReference(true);
  const picker = panel.locator('[data-vtt-reference-tables]');
  await picker.locator('option[value^="system:"]').first().waitFor({state:'attached'});
  assert.equal(await picker.locator('option[value^="system:"]').count(),5);
  await panel.locator('.vtt-reference-filters summary').click();
  await panel.getByLabel('Игра',{exact:true}).selectOption('crows');
  await panel.getByLabel('Тип',{exact:true}).selectOption('backgrounds');
  assert.equal(await picker.locator('option').count(),1);
  assert.equal(await picker.inputValue(),'system:'+crowPT3TableIds.backgrounds);
  const selected=panel.locator('[data-vtt-reference-table]');
  await selected.getByText('Эти же строки использует генератор героя Crows.').waitFor();
  await selected.getByText(/Системная \/ только чтение/).waitFor();
  assert.equal(await selected.locator('[data-vtt-reference-entry]').count(),36);
  assert.equal(await selected.locator('[data-vtt-reference-roll]').count(),0);
  assert.equal(await selected.getByRole('button',{name:/^(Изменить таблицу|Удалить таблицу|Показать игрокам)$/}).count(),0);
  const row = crowPT3LookupRows(crowPT3TableIds.backgrounds,'ru')[0];
  await selected.locator('[data-vtt-reference-entry]').first().getByRole('button',{name:'Выбрать строку'}).click();
  assert.equal(await selected.locator('output').textContent(),row.text);
  assert.equal(await panel.locator('[data-vtt-reference-result]').count(),0);
  await panel.getByLabel('Тип',{exact:true}).selectOption('specializations');
  assert.equal(await picker.inputValue(),'system:'+crowPT3TableIds.expertises);
  assert.equal(await selected.locator('[data-vtt-reference-entry]').count(),29);
  await panel.getByLabel('Тип',{exact:true}).selectOption('items');
  assert.equal(await picker.inputValue(),'system:'+crowPT3TableIds.starterItems);
  assert.equal(await selected.locator('[data-vtt-reference-entry]').count(),207);
  await selected.getByRole('searchbox',{name:'Поиск вещей'}).fill('Minor Healing Book');
  const healing = selected.locator('[data-vtt-reference-entry]');
  assert.equal(await healing.count(),1);
  await healing.getByRole('button',{name:'Выбрать строку'}).click();
  await selected.getByText('Полное правило',{exact:true}).click();
  await selected.getByText('Книга: Малое исцеление · Inventory Cards · стр. 6').waitFor();
  if(process.env.CROWS_INVENTORY_PDF){
    await selected.locator('[data-crow-rule-source=catalogue-item] input[type=file]').setInputFiles(process.env.CROWS_INVENTORY_PDF);
    await selected.locator('[data-crow-original-text]').getByText(/Minor Healing Book.*Benefaction/).waitFor();
    assert.doesNotMatch(await selected.locator('[data-crow-original-text]').textContent(),/Minor Ward Book|Minor Blessing Book/);
  }
  await panel.getByLabel('Тип',{exact:true}).selectOption('specializations');
  await panel.locator('[data-vtt-reference-new-table]').click();
  const editor=panel.locator('[data-vtt-reference-table-form]');
  await editor.getByLabel('Название',{exact:true}).fill('Проверка кампании');
  await editor.getByLabel('Конец диапазона',{exact:true}).fill('6');
  await editor.getByLabel('Текст',{exact:true}).fill('Запись кампании');
  await editor.getByRole('button',{name:'Сохранить',exact:true}).click();
  await selected.getByRole('heading',{name:'Проверка кампании'}).waitFor();
  assert.match(await picker.inputValue(),/^campaign:/);
  await selected.locator('[data-vtt-reference-roll]').click();
  await panel.locator('[data-vtt-reference-result]').getByText(/Запись кампании/).waitFor();
  await context.close();
  console.log('Classic no system rows, Crows read-only catalogue/filter/manual selection, campaign create/roll passed.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
