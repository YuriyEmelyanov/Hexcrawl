import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {mountUpdatePreview} from './reference-update.mjs';
const port='8244';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
fixture.referenceTables={schema:'hexcrawl-reference-tables',version:1,cards:[],tables:[{
  id:'ext-ford',title:'Встречи у брода',method:'uniform',public:false,rows:[{id:'row',text:'Знакомый дозор'}]
}]};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const result=[];
try{
 for(const [label,width,height] of [['desktop',1363,936],['phone',390,844],['narrow',320,740]]){
  const p=await b.newPage({viewport:{width,height},hasTouch:label!=='desktop'});
  p.setDefaultTimeout(11000);
  await p.route(/mc\.yandex\.ru/,r=>r.abort());
  await p.goto('http://127.0.0.1:'+port+'/?lang=ru');
  await p.locator('.controls--transfer > button:not([disabled])').waitFor();
  await p.locator('input[type=file]').first().setInputFiles({name:'ford.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await p.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await p.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(p);
  await p.locator('[data-vtt-tab="reference"]').click();
  const select=p.locator('[data-vtt-reference-tables]');
  await select.getByRole('option',{name:'Встречи у брода'}).waitFor({state:'attached'});
  const baselineCount=await select.locator('option').count();
  await p.screenshot({path:'/tmp/hx0204/'+label+'-before.jpg',quality:68,animations:'disabled'});
  await p.evaluate(mountUpdatePreview);
  const proto=p.locator('.reference-update-demo');
  await proto.locator('[data-open]').click();
  const comparison=proto.locator('article');
  const box=await comparison.boundingBox();
  assert.ok(box.y>=0&&box.y+box.height<=height);
  assert.ok(await comparison.evaluate(node=>node.scrollWidth===node.clientWidth));
  assert.equal(await proto.locator('[data-apply]').isDisabled(),true);
  assert.equal(await proto.getByText(/Проводники/).count(),1);
  await p.screenshot({path:'/tmp/hx0204/'+label+'-proposal.jpg',quality:71,animations:'disabled'});
  await proto.getByLabel('Моя версия').check();
  await proto.locator('[data-cancel]').click();
  assert.equal(await select.locator('option').count(),baselineCount);
  await proto.locator('[data-open]').click();
  await proto.getByLabel('Моя версия').check();
  await proto.locator('[data-apply]').click();
  assert.match(await proto.getByRole('status').innerText(),/одна таблица/);
  await proto.locator('[data-cancel]').click();
  await proto.locator('[data-open]').click();
  assert.match(await proto.getByRole('status').innerText(),/уже применена/);
  assert.equal(await proto.locator('[data-apply]').isDisabled(),true);
  await proto.locator('[data-cancel]').click();
  await p.locator('[data-vtt-reference-import]').setInputFiles({name:'second-copy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture.referenceTables))});
  await select.locator('option').nth(1).waitFor({state:'attached'});
  assert.equal(await select.locator('option').count(),baselineCount+1);
  result.push({label,viewport:{width,height},panel:box,baselineCount,blockedUntilDecision:true,cancelPreservesLiveTables:true,repeatStateDemonstrated:true,realCopyStillAvailable:true});
  await p.close();
 }
 console.log(JSON.stringify(result));
 await writeFile('/tmp/hx0204/geometry.json',JSON.stringify(result,null,2));
}finally{await b.close();server.kill()}
