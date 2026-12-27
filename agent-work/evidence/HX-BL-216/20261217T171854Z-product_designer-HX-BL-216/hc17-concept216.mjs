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
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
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
  await master.goto(origin+'?lang=ru');
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'chat');
  const box=master.locator('.vtt-chat'),draft=box.locator('[name=message]'),query=box.getByRole('searchbox')
  await box.locator('[data-message] button:enabled').waitFor();
  await draft.fill('Сверимся с картой и')
  for(const [width,height] of [[1363,936],[320,568]]){
   await master.setViewportSize({width,height})
   await master.waitForTimeout(300)
   const capture=async s=>master.screenshot({path:'../hc17-216-'+width+'-'+s+'.jpg',quality:74})
   await capture('idle')
   await box.evaluate(el=>{
    const v=document.createElement('section')
    v.id='recap'
    v.style='position:absolute;inset:0;z-index:5;overflow:auto;background:var(--ink-surface);padding:10px;font-size:14px;line-height:1.35'
    const host=el.closest('.side-panel'); const rect=host.getBoundingClientRect();v.style.position='fixed'; v.style.inset='auto';Object.assign(v.style,{left:rect.left+'px',top:rect.top+8+'px',width:rect.width+'px',height:(rect.height-8)+'px',boxSizing:'border-box',zIndex:'30'})
    document.body.append(v)
   })
   const view=master.locator('#recap')
   const render=async (title,html,action)=>view.evaluate((v,[title,html,action])=>{
     v.innerHTML='<header style="display:flex;align-items:center;justify-content:space-between"><strong style="font-size:16px">'+title+'</strong><button aria-label="Закрыть" style="min-width:36px">×</button></header><div style="padding:8px 0">'+html+'</div>'+(action?'<button style="width:100%;min-height:40px">'+action+'</button>':'')
   },[title,html,action])
   await render('От выбранного перехода','<label style="display:flex;align-items:center;gap:6px;min-height:40px"><input style="width:20px;height:20px" type="checkbox" checked> (0, 1) → (0, 0) · Старая мельница</label><br><button style="margin-top:5px">На карте</button><div style="margin-top:6px">Закрытый бросок · только мастеру</div>','Что увидит группа')
   await capture('select')
   await render('Для всей группы','<button style="margin-bottom:6px">К выбору</button><br><strong>Отряд перешёл из (0, 1) в (0, 0).</strong><p>Название скрыто. Его видят не все.</p>','Отправить в чат')
   await capture('preview')
   await render('Ничего не отправлено','Доступ к маршруту изменился. Проверьте, какие события всё ещё видны группе.','Вернуться к выбору')
   await capture('blocked')
   await render('Сводка','Нет доступных событий за этот период. Источники дел и решений фракций не подключены.','Выбрать другое начало')
   await capture('empty')
   console.log(width,await view.boundingBox(),await view.evaluate(v=>[v.scrollWidth,v.clientWidth,v.scrollHeight,v.clientHeight]))
   await view.evaluate(v=>v.remove())
   assert.equal(await draft.inputValue(),'Сверимся с картой и')
   await capture('returned')
  }
}finally{await browser.close();await server.close()}
