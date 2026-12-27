import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../app/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../app/test/browser/vtt-start.mjs';
export async function setup(width,height){

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../app/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
const master = await openPage({width:1440,height:950});
master.setDefaultTimeout(8000);
  await master.goto(origin+'?lang=ru');
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
await master.getByRole('tab',{name:'Настройки'}).click();
const url=new URL(await master.getByRole('link',{name:'Ссылка игроков'}).getAttribute('href'));
url.searchParams.set('lang','ru');
const page=await openPage({width,height},width<700);
page.setDefaultTimeout(8000);
await page.goto(url.href);
await page.getByText('Ход не предложен',{exact:true}).waitFor();
await page.waitForTimeout(1500);
await master.getByRole('tab',{name:'Персонажи'}).click();
await master.getByRole('button',{name:'Добавить героя'}).click();
await master.getByRole('textbox',{name:'Имя'}).fill('Лада');
await master.getByText('Сохранить героя',{exact:true}).click();
await master.getByRole("tabpanel").getByRole("button",{name:"Лада",exact:true}).waitFor();await master.waitForTimeout(400);
await master.getByText('Назначения игрокам',{exact:true}).click();
await master.getByRole('combobox',{name:'Игрок'}).selectOption({label:'Игрок 1'});
await master.getByRole('checkbox',{name:'Лада'}).check();
await master.getByRole('tab',{name:'Чат'}).click();
for(const msg of ['У брода видны свежие следы копыт.','Как будем передвигаться дальше? До мельницы можно дойти вдоль реки или срезать через лес.']){
await master.getByRole('textbox',{name:'Сообщение'}).fill(msg);
await master.getByRole('button',{name:'Отправить'}).click();
await master.getByText(msg).first().waitFor();
}
await page.waitForTimeout(1200);
await page.bringToFront();
return {page,close:async()=>{await browser.close();await server.close()}};
}
