import {chromium} from 'playwright'
import {preview} from 'vite'
import fs from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
for(const file of ['small.json']){
const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true})
const p=await b.newPage({viewport:{width:1363,height:936}})
const cdp=await b.newBrowserCDPSession()
const input=JSON.parse(fs.readFileSync(file))
let start=Date.now(),peak={},last=0,ended=false,interval
const note=(...a)=>console.log(file,Date.now()-start,...a)
p.on('crash',()=>note('crash'))
p.on('console',m=>{if(m.text().startsWith('HX:'))note(m.text())})
p.on('dialog',async d=>{note('dialog',d.message());await d.dismiss()})
try{
 await p.route('**/assets/editor-*.js',async r=>{
  const response=await r.fetch()
  let s=await response.text()
  for(const [a,d] of [['let v="read";try{const N=await i4(u);','let v="read";console.log("HX:read",performance.now());try{const N=await i4(u);console.log("HX:json",performance.now());'],['v="validation",vN(z)','v="validation",console.log("HX:validate",performance.now()),vN(z)'],['ao(z),v="preparation"','ao(z),console.log("HX:prepare",performance.now()),v="preparation"'],['ka(_a(Z),!0),await vb()','ka((X=>{console.log("HX:apply",performance.now());return X})(_a(Z)),!0),console.log("HX:queued",performance.now()),requestAnimationFrame(()=>requestAnimationFrame(()=>console.log("HX:frame",performance.now()))),await vb()']]){
    if(!s.includes(a))throw Error('wrong build '+a)
    s=s.replace(a,d)
  }
  await r.fulfill({response,body:s})
 })
 await p.goto(server.resolvedUrls.local[0]+'?lang=ru')
 await p.locator('.controls--transfer > button:enabled').waitFor()
 const {processInfo}=await cdp.send('SystemInfo.getProcessInfo')
 const procs=processInfo.filter(x=>['browser','GPU','renderer'].includes(x.type))
 start=Date.now()
 interval=setInterval(()=>{
  const values={}
  for(const {id,type} of procs)try{
   const kb=Number(fs.readFileSync('/proc/'+id+'/status','utf8').match(/VmRSS:\s+(\d+)/)?.[1])||0
   values[type]=(values[type]||0)+kb
  }catch{}
  for(const k in values)peak[k]=Math.max(peak[k]||0,values[k])
  if(Date.now()-last>1500){note('KiB',JSON.stringify(values));last=Date.now()}
 },150)
 await p.locator('input[type=file]').first().setInputFiles(file,{timeout:85000})
 await p.waitForFunction(()=>document.querySelectorAll('polygon.hex:not(.candidate)').length>=2400&&!document.querySelector('.controls--transfer > button').disabled,null,{timeout:85000})
 note('ready')
 const moved=await p.evaluate(async()=>{let m=document.querySelector('.map-viewport'),x=m.scrollLeft;m.scrollLeft+=x>50?-50:50;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return m.scrollLeft-x})
 note('camera',moved)
 await p.locator('.export-menu summary').click()
 const download=p.waitForEvent('download',{timeout:30000})
 await p.locator('.export-menu button').filter({hasText:'JSON'}).first().click()
 const out=JSON.parse(fs.readFileSync(await (await download).path()))
 note('names',JSON.stringify({input:Object.keys(input.map.toponyms.names).length,output:Object.keys(out.map.toponyms.names).length,seed:input.map.toponyms.seed===out.map.toponyms.seed,model:input.map.toponyms.model===out.map.toponyms.model}));
 note('export',JSON.stringify(Object.fromEntries(['regions','roads','rivers','crossings','terrainByHexKey','toponyms'].map(k=>[k,same(input.map[k],out.map[k])]))))
}catch(e){note('error',e.message.slice(0,230))}finally{clearInterval(interval);note('peakKiB',JSON.stringify(peak));await b.close().catch(()=>{})}
}
await server.close()
