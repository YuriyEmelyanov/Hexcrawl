import {chromium} from 'playwright';
import {preview} from 'vite';
import {cpus} from 'node:os';
const server=await preview({preview:{host:'127.0.0.1',port:4199,strictPort:true}});
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const log=data=>console.log(JSON.stringify(data));
 log({chrome:browser.version(),cpu:cpus()[0]?.model,os:process.platform,node:process.version});
 for(let seed=1;seed<=Number(process.argv[2]||30);seed++)for(const [mbps,latency] of [[50,40],[10,150]]){
 const p=await browser.newPage({viewport:{width:1363,height:936}});
 const result={seed,mbps,latency};
 try{
 p.setDefaultTimeout(45000);
 const c=await p.context().newCDPSession(p);
 await c.send('Network.enable');
 await c.send('Network.setCacheDisabled',{cacheDisabled:true});
 await c.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:mbps*125000,uploadThroughput:mbps*125000});
 await c.send('Network.setBlockedURLs',{urls:['*yandex*','*google*']});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const paint=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(performance.now())))));
 await p.goto('http://127.0.0.1:4199/',{waitUntil:'domcontentloaded'});
 await p.locator('polygon.hex.candidate').first().waitFor({state:'visible'});
 await p.getByRole('button',{name:'Переключить на русский',exact:true}).waitFor();
 result.open=Math.round(await paint());result.bytes=await p.evaluate(()=>performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0));
 await p.getByRole('button',{name:'Переключить на русский',exact:true}).click();
 const f=p.getByRole('textbox',{name:'Seed мира',exact:true});await f.fill(String(seed));await f.press('Tab');
 await p.locator('.gen-params select').nth(0).selectOption('locality');
 await p.locator('.gen-params select').nth(3).selectOption('mainland');
 const start=await p.locator('polygon.hex.candidate').first().evaluate(e=>{const t=performance.now();e.dispatchEvent(new MouseEvent('click',{bubbles:true}));return t});
 await p.waitForFunction(()=>document.querySelectorAll('polygon.hex.candidate').length>1&&!document.querySelector('.controls--transfer > button')?.disabled);
 result.region=Math.round(await paint()-start);
 if(errors.length||await p.getByRole('alert').count())result.error=errors.join()||'alert';
 }catch(e){result.error=e.message.slice(0,160)}
 finally{log(result);await p.context().close()}
 }
}finally{await browser?.close();server.httpServer.close()}
