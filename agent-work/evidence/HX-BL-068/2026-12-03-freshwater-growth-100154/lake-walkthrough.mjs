import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const port=process.env.HX_LAKE_PORT??'4217';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort']);
await new Promise((resolve,reject)=>{
 server.stdout.on('data', data=>{if(data.toString().includes('Local:'))resolve();});
 server.on('error',reject);server.on('exit',code=>reject(Error('Vite exit '+code)));
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const base='http://127.0.0.1:'+port;
const fixture=async name=>JSON.parse(await readFile('test/fixtures/'+name,'utf8'));
const stable=m=>{const {savedAt,...data}=m;return data;};
const actualCells=m=>new Set([...Object.keys(m.terrainByHexKey),...m.regions.flatMap(r=>r.hexes.map(h=>h.q+','+h.r))]);
const outcomes=[];
try {
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:width===390?845:1030}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{errors.push(d.message());await d.accept();});
  await page.route(/mc\.yandex/,r=>r.abort());
  await page.goto(base);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const hex=key=>page.locator(`polygon.hex[data-hex-key="${key}"]`);
  const profile=page.locator('.gen-coast-field select'), size=page.locator('.gen-params select').first();
  const enter=async save=>{
   await page.locator('input[type=file]').setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
   await page.waitForFunction(()=>document.querySelector('input[type=file]').value===''&&!document.querySelector('.controls--transfer > button').disabled);
  };
  const menu=page.locator('details.export-menu');
  const get=async name=>{
   if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
   const [download]=await Promise.all([page.waitForEvent('download'),btn(name).click()]);
   const bytes=await readFile(await download.path());
   await menu.locator('summary').click();
   return bytes;
  };
  const snap=async()=>stable(JSON.parse(await get('JSON')));
  const pick=async()=>{await profile.selectOption('great_lake');await size.selectOption('locality');};
  const capture=async(name,key)=>{
   if(key)await hex(key).scrollIntoViewIfNeeded();
   await page.screenshot({path:width+'-'+name+'.jpg',type:'jpeg',quality:63});
  };
  const first=await snap();
  for(const [seed,landCount] of [[8,0],[7,1]]){
   await enter(first);
   const field=page.getByRole('textbox',{name:/seed/i});await field.fill(String(seed));await field.press('Tab');
   await pick();
   assert.equal(await page.locator('.gen-params label').first().evaluate(el=>el.firstChild.textContent.trim()),'Lake size');
   await hex('0,0').click();
   const after=await snap();
   assert.equal(after.map.terrainByHexKey['0,0'].terrainOverride,'lake');
   assert.equal(Object.values(after.map.terrainByHexKey).filter(a=>a.lakeId===1).length,6);
   const land=[...actualCells(after.map)].filter(k=>!after.map.terrainByHexKey[k]);
   assert.equal(land.length,landCount);
   if(land.length){
    const [q,r]=land[0].split(',').map(Number);
    for(const [dq,dr] of [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]])assert.equal(after.map.terrainByHexKey[(q+dq)+','+(r+dr)].lakeId,1);
   }
   await capture(land.length?'island':'water','0,0');
   await btn('Undo').click();
   assert.equal((await snap()).map.regions.length,0);
   await btn('Redo').click();assert.deepEqual(await snap(),after);
   await enter(after);assert.deepEqual(await snap(),after);
   const png=await get('PNG');assert.equal(png.subarray(1,4).toString(),'PNG');
   outcomes.push({width,seed,water:6,land,undoRedo:true,import:true,pngBytes:png.length});
  }
  const mainland=await fixture('classic-six-regions-seed42.json');
  mainland.map.gmNotesByHexKey={...mainland.map.gmNotesByHexKey,'3,-7':'Сохранённая заметка'};
  mainland.map.waterPoiByHexKey={...mainland.map.waterPoiByHexKey,'3,-7':'underwater_ruins'};
  await enter(mainland);await pick();const before=await snap();
  await capture('existing-before','3,-6');
  await hex('3,-6').click();const after=await snap();
  assert.equal(after.map.terrainByHexKey['3,-6'].lakeId,2);
  assert.equal(after.map.terrainByHexKey['3,-7'].lakeId,2);
  assert.equal(after.map.gmNotesByHexKey['3,-7'],'Сохранённая заметка');
  assert.equal(after.map.waterPoiByHexKey['3,-7'],'underwater_ruins');
  assert.deepEqual(after.map.rivers,before.map.rivers);
  assert.deepEqual(after.map.toponyms.names['lake:2'],before.map.toponyms.names['lake:2']);
  assert.equal(actualCells(after.map).size-actualCells(before.map).size,7);
  await capture('existing-after','3,-6');
  await btn('Undo').click();assert.deepEqual(await snap(),before);
  await btn('Redo').click();assert.deepEqual(await snap(),after);
  await enter(after);assert.deepEqual(await snap(),after);
  outcomes.push({width,mergedLake:2,newWater:7,oldNameNotePoiRivers:true,undoRedo:true,import:true});
  await enter(await fixture('classic-coastal-seed42.json'));await pick();const coast=await snap();
  const history=async()=>[await btn('Undo').isEnabled(),await btn('Redo').isEnabled()];
  const old=await history();
  await hex('2,3').click();
  assert.match(await page.getByRole('alert').innerText(),/cannot join the sea/);
  assert.deepEqual(await snap(),coast);assert.deepEqual(await history(),old);
  await capture('sea-refusal','2,3');
  outcomes.push({width,seaRefusal:true,unchanged:true});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 await writeFile('lake-walkthrough.json',JSON.stringify(outcomes,null,2));
 console.log(JSON.stringify(outcomes));
}finally{await browser.close();server.kill();}
