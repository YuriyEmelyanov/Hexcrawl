import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createServer} from 'node:https';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const expect=process.env.EXPECT_PACKAGED==='1';
const dir=await mkdtemp(join(tmpdir(),'raw-crows-review-'));
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-sha256','-nodes','-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem'),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
const preview=await startEditorPreview({editorPort:expect?48155:48156});
const ssl=createServer({key:await readFile(join(dir,'key.pem')),cert:await readFile(join(dir,'cert.pem'))},(req,res)=>{
 const target=new URL(req.url,preview.roomUrl);
 const forward=request(target,{method:req.method,headers:req.headers},p=>{res.writeHead(p.statusCode,p.headers);p.pipe(res);});
 forward.on('error',()=>{res.writeHead(502);res.end();});req.pipe(forward);
});
await new Promise(r=>ssl.listen(0,'127.0.0.1',r));const sslOrigin='https://127.0.0.1:'+ssl.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
try{
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:980,height:850}});
 const editor=await ctx.newPage();editor.setDefaultTimeout(18000);
 await editor.goto(preview.editorUrl);
 await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
 const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
 fixture.ui.selectedHex={q:0,r:1};fixture.ui.crowsEnabled=true;
 await editor.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await editor.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 const state=editor.waitForResponse(r=>r.url()===preview.roomUrl+'/state'&&r.request().method()==='GET'&&r.ok());
 await editor.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(editor);
 const auth=(await (await state).request().allHeaders()).authorization;
 assert.match(auth,/^Bearer [A-Za-z0-9_-]+$/);
 const guestLink=new URL(await editor.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 const outcomes=[];
 for(const role of ['guest','legacy-master']){
   const p=await ctx.newPage();const moduleStatuses=[];const failures=[];const states=[];
   p.on('response',r=>{const u=new URL(r.url());if(u.pathname==='/crow-mobile-edit.mjs')moduleStatuses.push(r.status());if(u.pathname==='/state')states.push(r.status());});
   p.on('pageerror',e=>failures.push(e.message));
   const target=role==='guest'?new URL(guestLink.pathname+guestLink.search+guestLink.hash,sslOrigin):new URL('/master#'+auth.slice(7),sslOrigin);
   await p.goto(target.href);
   const started=await (role==='guest'?p.waitForFunction(()=>document.querySelector('#position')?.value==='0,1',null,{timeout:5500}):p.locator('#join').waitFor({state:'visible',timeout:5500})).then(()=>true,()=>false);
   const body=await p.locator('body').innerText();const moduleStatus=moduleStatuses.at(-1)??null;
   const healthy=started&&states.some(s=>s===200)&&moduleStatus===200;
   outcomes.push({role,https:p.url().startsWith('https:'),moduleStatus,states,started,healthy,failures,bodyExcerpt:body.slice(0,120)});
   await p.close();
 }
 for(const item of outcomes){console.log(JSON.stringify(item));if(expect){assert.equal(item.healthy,true,item.role);}else{assert.equal(item.moduleStatus,404,item.role);assert.equal(item.healthy,false,item.role);}}
}finally{await browser.close();await new Promise(r=>ssl.close(r));await preview.close();await rm(dir,{recursive:true,force:true});}
