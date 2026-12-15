import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';

const route=await startEditorPreview({playerPort:0});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1320,height:920}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const btn=name=>page.getByRole('button',{name,exact:true});
const hex=k=>page.locator(`polygon.hex[data-hex-key="${k}"]`);
const accepted=()=>page.waitForFunction(()=>!document.querySelector('.controls--transfer > button').disabled);
const put=async save=>{
 await page.locator('input[type=file]').setInputFiles({name:'classic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
 await page.waitForFunction(()=>document.querySelector('input[type=file]').value===''&&!document.querySelector('.controls--transfer > button').disabled);
};
const snap=async()=>{
 const menu=page.locator('details.export-menu');
 if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
 const [download]=await Promise.all([page.waitForEvent('download'),btn('JSON').click()]);
 const {savedAt,...map}=JSON.parse(await readFile(await download.path(),'utf8'));
 if(await menu.getAttribute('open')!==null)await menu.locator('summary').click();
 return map;
};
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
try{
 await page.route(/mc\.yandex/,r=>r.abort());
 await page.goto(route.editorUrl);
 await accepted();
 await put(fixture);
 await page.locator('.gen-coast-field select').selectOption('mainland');
 const first=await snap();assert.equal(first.map.regions.length,6);
 const snapshots=[];
 for(const [key,n,c,last] of [['-1,0',7,46,'48.497,140'],['1,3',8,58,'193.99,140']]){
  await hex(key).click();await accepted();
  const data=await snap();
  assert.equal(data.map.regions.length,n);assert.equal(data.map.candidateHexes.length,c);
  assert.equal(data.map.rivers[0].vertexPath.at(-1).key,last);
  snapshots.push(data);
 }
 await btn(/^(Undo|Отменить)$/).click();assert.deepEqual(await snap(),snapshots[0]);
 await btn(/^(Redo|Повторить)$/).click();assert.deepEqual(await snap(),snapshots[1]);
 await put(snapshots[1]);assert.deepEqual(await snap(),snapshots[1]);
 const tagged=structuredClone(fixture);
 tagged.map.gmNotesByHexKey={...tagged.map.gmNotesByHexKey,'0,1':'Старая заметка остаётся на карте'};
 await put(tagged);await page.locator('.gen-coast-field select').selectOption('mainland');
 await page.locator('.gen-biome-field select').selectOption('hilly_woodland');
 await hex('-1,0').click();await accepted();
 const noted=await snap();assert.equal(noted.map.gmNotesByHexKey['0,1'],'Старая заметка остаётся на карте');
 assert.equal(noted.map.regions.at(-1).biomeId,'hilly_woodland');
 await btn(/^(Undo|Отменить)$/).click();assert.equal((await snap()).map.gmNotesByHexKey['0,1'],'Старая заметка остаётся на карте');
 await btn(/^(Redo|Повторить)$/).click();assert.deepEqual(await snap(),noted);
 await put(snapshots[1]);
 const selected='1,3';
 await hex(selected).click();
 await page.locator(`[data-selected-hex="${selected}"]`).waitFor({state:'attached'});
 const launch=page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
 await launch.click();
 await page.locator(`[data-vtt-party="${selected}"]`).waitFor({state:'attached'});
 const invite=page.getByRole('link',{name:/Ссылка игроков|Player link/});
 await invite.waitFor();
 const guest=await browser.newPage();
 await guest.goto(await invite.getAttribute('href'));
 await guest.waitForFunction(hex=>document.querySelector('#position')?.value===hex,selected);
 assert.equal(await page.locator('polygon.hex.region[data-hex-key="1,3"]').count(),1);
 assert.deepEqual(errors,[]);
 if(process.env.HX071_BROWSER_OUT)await writeFile(process.env.HX071_BROWSER_OUT,JSON.stringify(snapshots));
 console.log(JSON.stringify({regions:[6,7,8],candidates:[42,46,58],undoRedo:true,import:true,authoredNote:true,explicitBiome:"hilly_woodland",vtt:{master:selected,guest:selected,profile:'Classic',localService:true},errors}));
}finally{
 await browser.close();
 await route.close();
}
