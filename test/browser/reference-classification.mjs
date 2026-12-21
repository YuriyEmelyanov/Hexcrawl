import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(15000);
  await master.goto(new URL('?lang=ru',origin).href);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await guest.goto(invite);
  await tab(master,'reference');
  const panel=master.locator('#vtt-panel-reference');
  const editor=panel.locator('[data-vtt-reference-table-form]');
  const forms=()=>panel.locator('[data-vtt-reference-new-table]').click();
  async function add(name,game,purpose) {
    await forms();
    await editor.getByLabel(/^(?:Название|Title)$/,{exact:true}).fill(name);
    if(game) await editor.getByLabel(/^(?:Игра|Game)$/,{exact:true}).selectOption(game);
    if(purpose) await editor.getByLabel(/^(?:Тип|Type)$/,{exact:true}).selectOption(purpose);
    await editor.getByLabel(/^(?:Конец диапазона|Range end)$/,{exact:true}).fill('6');
    await editor.getByLabel(/^(?:Текст|Text)$/,{exact:true}).fill(name+' result');
    await editor.getByRole('button',{name:/^(?:Сохранить|Save)$/,exact:true}).click();
    await editor.waitFor({state:'hidden'});
  }
  await add('Пещера Крауз','crows','encounters');
  await add('Пещера Общая','common','treasure');
  await add('Лес Классика','classic','encounters');
  await add('Неизвестный ветер',null,null);
  const game=panel.getByLabel(/^(?:Игра|Game)$/,{exact:true});
  const type=panel.getByLabel(/^(?:Тип|Type)$/,{exact:true});
  await master.setViewportSize({width:320,height:760});
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  const picker=panel.locator('[data-vtt-reference-tables]');
  const filters=panel.locator('.vtt-reference-filters');
  assert.equal(await filters.evaluate(el=>el.open),false);
  await picker.evaluate(el=>{ for(let node=el.parentElement;node;node=node.parentElement) node.scrollTop=0; window.scrollTo(0,0); });
  console.log('320x760 ordinary dock picker bounds',await picker.boundingBox());
  for (const control of [picker, filters.locator('summary')]) {
    const rect=await control.boundingBox();
    assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 760, 'picker and filters accessible in first dock viewport');
  }
  await filters.locator('summary').click();
  const query=panel.getByLabel(/^(?:Поиск таблиц|Search tables)$/,{exact:true});
  const options=panel.locator('[data-vtt-reference-tables] option');
  await query.fill('пещера');
  await game.selectOption('current');
  assert.deepEqual(await options.allTextContents(),['Пещера Общая']);
  await game.selectOption('');
  assert.equal(await options.count(),2);
  await game.selectOption('common');
  assert.deepEqual(await options.allTextContents(),['Пещера Общая']);
  await type.selectOption('encounters');
  await panel.getByText(/^(?:Нет подходящих таблиц.|No matching tables.)$/,{exact:true}).waitFor();
  await game.selectOption('crows');
  assert.deepEqual(await options.allTextContents(),['Пещера Крауз']);
  await panel.getByRole('button',{name:/^(?:Изменить таблицу|Edit table)$/,exact:true}).click();
  assert.equal(await editor.getByLabel(/^(?:Тип|Type)$/,{exact:true}).inputValue(),'encounters');
  await editor.getByLabel(/^(?:Тип|Type)$/,{exact:true}).selectOption('rumors');
  await editor.getByLabel(/^(?:Название|Title)$/).fill('Пещера Крауз (черновик)');
  assert.ok(await picker.isDisabled());
  assert.equal(await filters.isVisible(),false);
  assert.ok(await panel.locator('[data-vtt-reference-new-table]').isDisabled());
  assert.equal(await editor.getByLabel(/^(?:Название|Title)$/).inputValue(),'Пещера Крауз (черновик)');
  await editor.getByLabel(/^(?:Название|Title)$/).fill('Пещера Крауз');
  await editor.getByRole('button',{name:/^(?:Сохранить|Save)$/,exact:true}).press('Enter');
  await editor.waitFor({state:'hidden'});
  await master.waitForFunction(()=>document.activeElement?.hasAttribute('data-vtt-reference-tables'));
  await panel.getByRole('heading',{name:'Пещера Крауз',exact:true}).waitFor();
  assert.equal(await game.inputValue(),'crows');
  assert.equal(await query.inputValue(),'пещера');
  assert.equal(await type.inputValue(),'');
  await query.fill('');
  await game.selectOption('unspecified');
  await type.selectOption('unspecified');
  assert.deepEqual(await options.allTextContents(),['Неизвестный ветер']);
  await game.selectOption('crows');
  await type.selectOption('rumors');
  await panel.locator('[data-vtt-reference-roll]').click();
  await panel.locator('[data-vtt-reference-result]').getByText('Пещера Крауз result',{exact:false}).first().waitFor();
  assert.equal(await guest.locator('[data-vtt-reference-new-table]').count(),0);
  await forms();
  await editor.getByLabel(/^(?:Название|Title)$/).fill('Ручной список');
  await editor.getByLabel(/^(?:Режим выбора|Selection method)$/).selectOption('lookup');
  assert.equal(await editor.getByLabel(/^(?:Граней кубика|Die sides)$/).count(),0);
  const rowAccess=editor.getByLabel(/^(?:Разрешить текст в выборках для игроков|Allow row text in player lookups)$/);
  assert.equal(await rowAccess.isChecked(),false);
  assert.equal(await editor.getByLabel(/^(?:По умолчанию видят игроки|Players see rolls by default)$/).count(),0);
  await rowAccess.check();
  await editor.getByLabel(/^(?:Текст|Text)$/).fill('Образец каталога');
  await editor.getByRole('button',{name:/^(?:Сохранить|Save)$/}).click();
  await editor.waitFor({state:'hidden'});
  await panel.getByRole('heading',{name:'Ручной список',exact:true}).waitFor();
  assert.equal(await panel.locator('[data-vtt-reference-roll]').count(),0);
  assert.equal(await panel.locator('[data-vtt-reference-result]').count(),0);
  const choice=panel.getByRole('button',{name:/^(?:Выбрать строку|Choose row)$/});
  await choice.click();
  assert.equal(await choice.getAttribute('aria-pressed'),'true');
  await panel.locator('output').getByText('Образец каталога',{exact:true}).waitFor();
  assert.equal(await panel.locator('[data-vtt-reference-result]').count(),0);
  await master.setViewportSize({width:980,height:850});
  await add('Переправа','crows','encounters');
  await add('Переправа','classic','encounters');
  await add('Переправа','common','encounters');
  const duplicateOptions=options.filter({hasText:'Переправа'});
  assert.equal(await duplicateOptions.count(),3);
  assert.equal(new Set(await duplicateOptions.allTextContents()).size,3);
  assert.match(await panel.locator('[data-vtt-reference-table] .vtt-reference-status').innerText(),/Общие для игр|Shared across games/);
  await panel.getByRole('button',{name:/^(?:Изменить таблицу|Edit table)$/,exact:true}).click();
  await editor.getByRole('button',{name:/^(?:Отмена|Cancel)$/,exact:true}).press('Enter');
  await master.waitForFunction(()=>document.activeElement?.hasAttribute('data-vtt-reference-tables'));
  console.log('GM table classification, independent filters/search, clean selection, private editing, roll passed.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
