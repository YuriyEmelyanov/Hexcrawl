import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1', port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const supplies = page => page.locator('[data-inventory-holder="shared"]');
const personal = page => page.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
const item = (holder, name) => holder.locator('[data-inventory-entry]').filter({hasText:name});
const amount = (holder, name, value) => item(holder, name).locator('.vtt-inventory__quantity')
  .getByText(String(value), {exact:true}).waitFor();
const send = form => form.getByRole('button', {name:/^(Сохранить|Save)$/}).click();

async function openPage(viewport) {
  const context = await browser.newContext({viewport, acceptDownloads:true});
  await loopback.attach(context);
  return context.newPage();
}

async function createHero(guest, name) {
  await tab(guest, 'characters');
  await guest.locator('#hero-player-name').waitFor();
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill(name);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button', {name, exact:true}).waitFor();
  await personal(guest).getByText(name, {exact:false}).first().waitFor();
}

async function addItem(holder, name, quantity) {
  await holder.getByRole('button', {name:/^(Добавить|Add)$/}).click();
  const form = holder.locator('[data-inventory-action="inventory-add"]');
  await form.getByRole('textbox').fill(name);
  await form.getByRole('spinbutton').fill(String(quantity));
  await send(form);
}

async function transfer(holder, name, target) {
  await item(holder, name).getByRole('button', {name:/^(Передать|Transfer)$/}).click();
  const form = holder.locator('[data-inventory-action="inventory-transfer"]');
  await form.getByRole('combobox').locator(`option[value="${target}"]`).waitFor({state:'attached'});
  await form.getByRole('combobox').selectOption(target);
  await send(form);
}

async function readGameFile(master) {
  await tab(master, 'settings');
  const files = master.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const [download] = await Promise.all([master.waitForEvent('download'),
    files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  return readFile(await download.path());
}

try {
  const desktop = {width:980,height:800}, mobile = {width:390,height:844};
  const [master, first, second] = await Promise.all([openPage(desktop),openPage(desktop),openPage(mobile)]);
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'inventory-map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master, 'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([first.goto(invite),second.goto(invite)]);
  await createHero(first,'Мира');
  const ration = 'Походный рацион';
  await tab(master,'characters');
  await master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();
  await addItem(personal(master), ration, 2);
  await amount(personal(first), ration, 2);
  const context=master.context()
  const observer=await context.newPage()
  await observer.goto(origin+'favicon.ico')
  const snapshot=()=>observer.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('hexcrawl-vtt-rooms')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const t=db.transaction(['roomHeaders','roomSnapshots'],'readonly')
      const h=t.objectStore('roomHeaders').getAll(),s=t.objectStore('roomSnapshots').getAll()
      t.oncomplete=()=>{db.close();resolve([h.result,s.result])}
      t.onabort=()=>reject(t.error)
    }
  }))
  const initial=await snapshot()
  const inventory=state=>state[1][0].inventory??state[1][0].recovery?.inventory
  console.log('snapshot fields',Object.keys(initial[1][0]),'inventory',inventory(initial)?.entries.length)
  const spend=async page=>{
    await item(personal(page),ration).getByRole('button',{name:/^(Списать|Spend)$/}).click()
    await send(personal(page).locator('[data-inventory-action="inventory-spend"]'))
  }
  await master.evaluate(()=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){
      const r=put.apply(this,args)
      if(this.name==='roomSnapshots')r.addEventListener('success',()=>{
        const hold=()=>this.get('keepalive').onsuccess=hold
        hold()
        window.pendingWrite=true
      })
      return r
    }
  })
  await spend(master)
  await master.waitForFunction(()=>window.pendingWrite===true)
  await master.close()
  assert.deepEqual(await snapshot(),initial)
  console.log('ABORT full headers and snapshots identical')
  const restore=async n=>{
    const p=await context.newPage()
    p.setDefaultTimeout(10000)
    await p.goto(origin)
    await p.locator('.controls--transfer > button:not([disabled])').waitFor()
    await p.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click()
    await tab(p,'characters')
    await p.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click()
    await amount(personal(p),ration,n)
    console.log('reopened',n)
    return p
  }
  const recovered=await restore(2)
  const before=await snapshot()
  await recovered.evaluate(()=>{
    window.timing=[]
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){
      const r=put.apply(this,args)
      if(this.name==='roomSnapshots')this.transaction.addEventListener('complete',()=>window.timing.push(['complete',performance.now()]))
      return r
    }
    const observer=new MutationObserver(()=>{
      if([...document.querySelectorAll('.vtt-inventory__quantity')].some(e=>e.innerText.trim()==='1')){
        window.timing.push(['visible',performance.now()])
        observer.disconnect()
      }
    })
    observer.observe(document.body,{subtree:true,childList:true,characterData:true})
  })
  const start=Date.now()
  await spend(recovered)
  await amount(personal(recovered),ration,1)
  console.log('visible',Date.now()-start)
  const timing=await recovered.evaluate(()=>window.timing)
  console.log('events',JSON.stringify(timing))
  const fresh=await snapshot()
  console.log('readback',Date.now()-start)
  await recovered.close()
  assert.deepEqual(await snapshot(),fresh)
  const prev=inventory(before).receipts,next=inventory(fresh).receipts
  assert.deepEqual(next.slice(0,-1),prev)
  assert.equal(next.length,prev.length+1)
  assert.equal(JSON.parse(next.at(-1).change)[0],'inventory-spend')
  console.log('COMMIT full headers and snapshots identical after close, receipts',prev.length,next.length)
  await restore(1)
  assert.deepEqual(timing.map(x=>x[0]),['complete','visible'])
  assert.deepEqual(inventory(await snapshot()),inventory(fresh))
} catch(e){console.error(e.message.slice(0,140),e.stack.split('\n').at(-1));process.exitCode=1}
finally{await browser.close();await server.close()}
