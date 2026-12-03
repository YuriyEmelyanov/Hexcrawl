import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';

const out=fileURLToPath(new URL('./',import.meta.url)), root=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.html':'text/html','.js':'application/javascript','.svg':'image/svg+xml','.css':'text/css','.png':'image/png'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const file=join(root,url.pathname==='/'?'index.html':decodeURIComponent(url.pathname));
  try {
    const body=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(body);
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const dismissals=[],exceptions=[],clicks=[];
try {
  const context=await browser.newContext({viewport:{width:1360,height:1050}, acceptDownloads:true});
  function observe(page) {
    page.on('dialog',d=>{dismissals.push({type:d.type(),message:d.message()});return d.dismiss();});
    page.on('pageerror',e=>exceptions.push(e.message));
    return page;
  }
  await context.route(/mc\.yandex/,route=>route.abort());
  const page=observe(await context.newPage());
  const open=async p=>{
    await p.goto(origin,{waitUntil:'domcontentloaded'});
    const russ=btn(p,'Переключить на русский');
    if(await russ.count()) await russ.click();
  };
  const btn=(p,name)=>p.getByRole('button',{name,exact:true});
  const ready=p=>p.waitForFunction(()=>!document.querySelector('.controls--transfer > button').disabled);
  const menu=p=>p.locator('details.export-menu');
  const imp=async(p,path)=>{
    const chooser=p.waitForEvent('filechooser');
    await btn(p,'Загрузить JSON').click();
    await (await chooser).setFiles(path);
    await ready(p);
  };
  const save=async(p,name)=>{
    if(await menu(p).getAttribute('open')===null) await menu(p).locator('summary').click();
    const downloaded=p.waitForEvent('download');
    await btn(p,'JSON').click();
    const path=join(out,'independent-'+name+'.json');
    await (await downloaded).saveAs(path);
    const {savedAt,...doc}=JSON.parse(await readFile(path,'utf8'));
    assert.ok(savedAt);
    if(await menu(p).getAttribute('open')!==null) await menu(p).locator('summary').click();
    return doc;
  };
  async function clickHex(p,key,preference) {
    const node=p.locator('polygon.hex[data-hex-key="'+key+'"]');
    const points=await node.evaluate((n,preference)=>{
      const box=n.getBoundingClientRect();
      const raw=[
        [0.5,0.5],[0.38,0.28],[0.62,0.28],[0.5,0.76],[0.7,0.63],[0.28,0.63],
      ];
      if(preference==='above') raw.unshift([0.5,0.28]);
      return raw.map(([a,b])=>({x:box.x+box.width*a,y:box.y+box.height*b})).filter(({x,y})=>document.elementFromPoint(x,y)===n);
    },preference);
    assert.ok(points.length,'visible click target for hex '+key);
    const {x,y}=points[0];
    await p.mouse.click(x,y);
    clicks.push({key,x,y});
  }
  const city=d=>d.map.physicalGrid.poiFootprints.filter(p=>p.poiId==='detail-poi:1');
  const roads=d=>d.map.roads.filter(p=>p.id===1);
  const cityName=d=>d.map.toponyms.names['settlement:1:2,0'];
  const note=d=>d.map.gmNotesByHexKey['2,0'];
  const port=d=>city(d)[0].attachments.filter(a=>a.routeId==='road:1');
  function preserve(before,after) {
    assert.notDeepEqual(after.map.regions[1],before.map.regions[1],JSON.stringify(dismissals));
    assert.equal(city(after).length,1);
    assert.equal(port(after).length,1);
    assert.deepEqual(port(after),port(before));
    assert.deepEqual(roads(after),roads(before));
    assert.deepEqual(after.map.editorNames['road:1'],before.map.editorNames['road:1']);
    assert.deepEqual(cityName(after),cityName(before));
    assert.equal(note(after),note(before));
    assert.deepEqual(city(after)[0].extent,city(before)[0].extent);
    assert.deepEqual(city(after)[0].cells,city(before)[0].cells);
    assert.deepEqual(after.map.regions[0],before.map.regions[0]);
    assert.equal(after.map.biomeOverrideByHexKey['2,0'],before.map.biomeOverrideByHexKey['2,0']);
  }
  await open(page);
  await imp(page,join(out,'browser-start.json'));
  assert.equal((await save(page,'imported')).map.regions.length,1);
  await page.locator('.gen-params select').nth(0).selectOption('locality');
  await page.locator('.gen-coast-field select').selectOption('mainland');
  await clickHex(page,'3,0');
  await ready(page);
  await clickHex(page,'2,0','above');
  assert.match(await page.locator('.info-block--hex').textContent(),/Эйкбю/);
  const before=await save(page,'before');
  assert.equal(before.map.regions.length,2,JSON.stringify(dismissals));
  assert.equal(city(before)[0].attachments.some(a=>a.routeId==='road:3'),true);
  await page.screenshot({path:join(out,'independent-before.png')});
  await btn(page,'Перегенерировать регион').click();
  await ready(page);
  const after=await save(page,'after');
  preserve(before,after);
  assert.equal(city(after)[0].attachments.some(a=>a.routeId==='road:3'),false);
  await clickHex(page,'2,0','above');
  assert.match(await page.locator('.info-block--hex').textContent(),/Эйкбю/);
  await page.screenshot({path:join(out,'independent-after.png')});
  await btn(page,'Отменить').click();
  assert.deepEqual(await save(page,'undo'),before);
  await btn(page,'Повторить').click();
  assert.deepEqual(await save(page,'redo'),after);
  await btn(page,'Перегенерировать регион').click();
  await ready(page);
  const second=await save(page,'second');
  preserve(after,second);
  await btn(page,'Отменить').click();
  assert.deepEqual(await save(page,'second-undo'),after);
  await btn(page,'Повторить').click();
  assert.deepEqual(await save(page,'second-redo'),second);
  await context.close();
  const coldContext=await browser.newContext({viewport:{width:1360,height:1050},acceptDownloads:true});
  await coldContext.route(/mc\.yandex/,route=>route.abort());
  const cold=observe(await coldContext.newPage());
  await open(cold);
  await imp(cold,join(out,'independent-after.json'));
  assert.deepEqual(await save(cold,'reopened'),after);
  assert.equal(await btn(cold,'Перегенерировать регион').isDisabled(),true);
  const result={
    afterSecondHexCount:second.map.regions[1].hexes.length, afterSecondCenter:second.map.regions[1].centerHex,
    secondPorts:city(second)[0].attachments,
    beforeHexCount:before.map.regions[1].hexes.length,afterHexCount:after.map.regions[1].hexes.length,
    beforePorts:city(before)[0].attachments,afterPorts:city(after)[0].attachments,
    cityId:city(after)[0].poiId,cityName:cityName(after),roadName:after.map.editorNames['road:1'],
    note:note(after),undo:true,redo:true,coldImport:true,clicks,dismissals,exceptions,
  };
  console.log(JSON.stringify(result,null,2));
  await writeFile(join(out,'independent-observations.json'),JSON.stringify(result,null,2));
  assert.deepEqual(dismissals,[]);
  assert.deepEqual(exceptions,[]);
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
