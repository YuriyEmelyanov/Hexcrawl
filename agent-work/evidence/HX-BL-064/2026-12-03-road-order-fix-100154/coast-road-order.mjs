import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const port='4225';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort']);
await new Promise((resolve,reject)=>{
 server.stdout.on('data',data=>{if(data.toString().includes('Local:')) resolve();});
 server.on('error',reject);server.on('exit',code=>reject(Error('Vite exit '+code)));
});
const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=2']});
const fixture=JSON.parse(await readFile('test/fixtures/classic-coastal-seed42.json','utf8'));
const open=m=>new Set([...Object.keys(m.terrainByHexKey),...m.regions.flatMap(r=>r.hexes.map(h=>h.q+','+h.r))]);
const adj=key=>{
 const [q,r]=key.split(',').map(Number);
 return [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].map(([i,j])=>`${q+i},${r+j}`);
};
const report=[];
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{errors.push(d.message());await d.accept();});
  await page.route(/mc\.yandex/,r=>r.abort());
  await page.goto('http://127.0.0.1:'+port);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const hex=key=>page.locator(`polygon.hex[data-hex-key="${key}"]`);
  const enter=async saved=>{
   await page.locator('input[type=file]').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
   await page.waitForFunction(()=>document.querySelector('input[type=file]').value===''&&!document.querySelector('.controls--transfer > button').disabled);
  };
  const menu=page.locator('details.export-menu');
  const download=async format=>{
   if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
   const [d]=await Promise.all([page.waitForEvent('download'),btn(format).click()]);
   const bytes=await readFile(await d.path());
   await menu.locator('summary').click();
   return bytes;
  };
  const snap=async()=>{const {savedAt,...doc}=JSON.parse(await download('JSON'));return doc;};
  const counts=(a,b)=>{
   const occupied=open(a),all=open(b),next=[...all].filter(k=>!occupied.has(k)),keys=new Set(next);
   const visible=new Set(),queue=['-26,-26'];
   for(let i=0;i<queue.length;i++)for(const h of adj(queue[i])){
    const [q,r]=h.split(',').map(Number);
    if(q< -26||q>26||r< -26||r>26||all.has(h)||visible.has(h))continue;
    visible.add(h);queue.push(h);
   }
   return {size:next.length,edges:next.reduce((n,k)=>n+adj(k).filter(h=>!keys.has(h)).length,0),
    holes:[...new Set(next.flatMap(adj).filter(k=>!all.has(k)&&!visible.has(k)))]};
  };
  const data=structuredClone(fixture);
  data.generation.streams.geography=1;
  data.map.editorNames['sea:12']={ru:'Залив проверки',en:'Review bay'};
  data.map.waterPoiByHexKey['3,2']='whirlpool';
  data.map.gmNotesByHexKey['-1,3']='Заметка у старой дороги';
  const road=data.map.roads[0];
  for(const seg of road.segments)seg.kind='road';
  if(width===1440)road.segments.reverse();
  else {const end=road.segments.at(-1);[end.from,end.to]=[end.to,end.from];}
  const reg=data.map.regions.find(r=>r.id===2);
  reg.pointsOfInterest=reg.pointsOfInterest.filter(h=>h.q!==-1||h.r!==3);delete reg.pointOfInterestKinds['-1,3'];
  await enter(data);
  await page.locator('.gen-params select').first().selectOption('auto');
  const before=await snap();
  const oldDepth=await hex('3,3').getAttribute('data-sea-depth');
  assert.equal(oldDepth,'deep');
  assert.equal(await hex('3,2').getAttribute('data-sea-depth'),'coastal');
  for(const k of ['2,4','3,4','4,3'])assert.equal(await hex(k).count(),0);
  assert.equal(await hex('2,3').getAttribute('data-growth-kind'),'marine');
  assert.equal(await hex('4,1').getAttribute('data-growth-kind'),'land');
  await hex('2,3').click();const after=await snap(),shape=counts(before.map,after.map);
  assert.deepEqual(shape,{size:57,edges:76,holes:[]});
  assert.equal(after.map.terrainByHexKey['0,3'],undefined);
  const dest=after.map.regions.find(r=>r.id===2);
  assert.ok(dest.pointsOfInterest.some(h=>h.q===0&&h.r===3));
  const retained = after.map.roads[0];
  const newEdges = retained.segments.filter(seg=>[seg.from,seg.to].some(h=>h.q===0&&h.r===3));
  assert.equal(retained.id,road.id);
  assert.deepEqual(retained.segments.filter(seg=>!newEdges.includes(seg)),road.segments);
  assert.equal(newEdges.length,1);
  assert.deepEqual([newEdges[0].from,newEdges[0].to].map(h=>h.q+','+h.r).sort(),['-1,3','0,3']);
  assert.deepEqual(after.map.rivers.slice(0,before.map.rivers.length),before.map.rivers);
  assert.deepEqual(after.map.editorNames['sea:12'],before.map.editorNames['sea:12']);
  assert.equal(after.map.waterPoiByHexKey['3,2'],'whirlpool');
  assert.equal(after.map.gmNotesByHexKey['-1,3'],'Заметка у старой дороги');
  assert.ok(after.map.seas.find(s=>s.id===12).hexKeys.includes('2,3'));
  assert.equal(after.map.terrainByHexKey['-3,2'].lakeId,1);
  const exported=await download('PNG');assert.equal(exported.subarray(1,4).toString(),'PNG');
  await btn('Undo').click();assert.deepEqual(await snap(),before);
  await btn('Redo').click();assert.deepEqual(await snap(),after);
  await enter(after);assert.deepEqual(await snap(),after);
  await hex('0,3').click();
  await hex('0,3').scrollIntoViewIfNeeded();
  await page.screenshot({path:width+'-fixed-road.jpg',type:'jpeg',quality:63});
  report.push({width,representation:width===1440?'permuted':'edge-reversed',...shape,roadIdentity:road.id,destination:'0,3',savedSeaId:12,oldPoiNameAndNote:true,undoRedo:true,import:true,pngBytes:exported.length});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 await writeFile('road-order-check.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await browser.close();server.kill();}
