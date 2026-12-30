import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openEditorDetail,openEditorTab,uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const before=process.env.TAB_PARITY_BEFORE;
const evidence=process.env.TAB_PARITY_EVIDENCE;
const server=await preview({...(before&&{build:{outDir:before}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const origin=server.resolvedUrls.local[0];
const mapTabs=page=>page.locator('.editor-detail-tabs');
const characterTabs=page=>page.locator('[data-folio-section] .crow-local-tabs:visible').first();
const tab=(page,key)=>page.locator(`[data-editor-detail="${key}"]`);
const properties=['color','backgroundColor','borderBottomColor','borderBottomWidth','borderRadius','fontFamily','fontSize','fontWeight','lineHeight','textDecorationLine'];
const style=(el,props)=>Object.fromEntries(props.map(prop=>[prop,getComputedStyle(el)[prop]]));
async function styles(bar){
 const state=name=>bar.locator(`button:is([aria-selected=${name}],[aria-pressed=${name}]):not([disabled])`).first();
 return Promise.all([state('true').evaluate(style,properties),state('false').evaluate(style,properties)]);
}
async function fit(bar){
 const sizes=await bar.evaluate(el=>{
  const bounds=el.getBoundingClientRect();
  const buttons=[...el.querySelectorAll('button')].map(button=>{
   const range=document.createRange();range.selectNodeContents(button);
   const rect=button.getBoundingClientRect(),text=range.getBoundingClientRect();
   const center=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
   return {label:button.innerText,left:rect.left,right:rect.right,textLeft:text.left,textRight:text.right,width:rect.width,
    height:rect.height,lines:range.getClientRects().length,hit:button.contains(center)};
  });
  return {left:bounds.left,right:bounds.right,width:el.clientWidth,scrollWidth:el.scrollWidth,buttons};
 });
 if(!before){
  assert.ok(sizes.scrollWidth<=sizes.width+1,JSON.stringify(sizes));
  for(const b of sizes.buttons){
   assert.ok(b.left>=sizes.left-1&&b.right<=sizes.right+1&&b.textLeft>=b.left-1&&b.textRight<=b.right+1&&b.lines===1,JSON.stringify({sizes,b}));
   assert.ok(b.hit,JSON.stringify({sizes,b}));
  }
 }
 return sizes;
}
async function dragRight(page){
 const rail=await page.locator('.side-panel-toggle').boundingBox();
 const x=rail.x+rail.width/2,y=rail.y+rail.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(page.viewportSize().width*.65,y,{steps:10});await page.mouse.up();
 assert.equal(await page.locator('[data-author-workspace]').getAttribute('data-panel-side'),'right');
}
async function load(page,data){
 await uploadEditorMap(page,{name:'tab-parity.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 const {q,r}=data.ui.selectedHex;
 await page.locator(`[data-selected-hex="${q},${r}"]`).waitFor({state:'attached'});
 await openEditorDetail(page,'hex');
}
async function capture(page,name){if(evidence)await page.screenshot({path:join(evidence,name+'.png')});}
try{
 if(evidence)await mkdir(evidence,{recursive:true});
 for(const [width,height] of [[320,844],[390,844],[844,390],[1363,936]].filter(([w])=>!process.env.TAB_PARITY_WIDTH||Number(process.env.TAB_PARITY_WIDTH)===w)){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900});
  await createVttLoopbackFixture().attach(context);
  const page=await context.newPage();page.setDefaultTimeout(22000);
  try{
   await page.goto(origin);
   const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
   fixture.ui.selectedHex={q:0,r:1};
   await setWorkspaceLanguage(page,'en');
   await load(page,fixture);
   assert.equal(await tab(page,'realm').isDisabled(),true);
   assert.ok(await tab(page,'realm').evaluate(el=>Number(getComputedStyle(el).opacity)<1));
   await tab(page,'world').press('ArrowRight');
   assert.equal(await tab(page,'region').getAttribute('aria-selected'),'true','keyboard skips disabled Lands');
   assert.equal(await tab(page,'region').evaluate(el=>document.activeElement===el&&getComputedStyle(el).outlineStyle==='solid'),true);
   await tab(page,'region').press('End');
   assert.equal(await tab(page,before?'poi':'battles').getAttribute('aria-selected'),'true');
   await mapTabs(page).scrollIntoViewIfNeeded();
   const mapStyle=await styles(mapTabs(page));
   await fit(mapTabs(page));
   await capture(page,`${width}-map-en`);
   await page.locator('[data-vtt-enter-game]').click();
   await chooseVttStart(page);
   await openEditorTab(page,'characters');
   await page.locator('.crow-create-toggle:visible').click();
   await page.getByRole('button',{name:'New character',exact:true}).click();
   const form=page.locator('[data-vtt-section=heroes] form.vtt-hero-card');
   await form.getByRole('textbox',{name:'Name',exact:true}).fill('Mara the Scout');
   await form.getByRole('button',{name:'Save hero',exact:true}).click();
   const bar=characterTabs(page);
   await bar.waitFor();
   await bar.getByRole('button',{name:'About',exact:true}).click();
   assert.equal(await bar.getByRole('button',{name:'About',exact:true}).getAttribute('aria-pressed'),'true');
   await bar.scrollIntoViewIfNeeded();
   const charStyle=await styles(bar);
   await fit(bar);
   await capture(page,`${width}-character-en`);
   if(!before)assert.deepEqual(mapStyle,charStyle,'read/active/idle visual tokens match the real character tabs');
   else console.log('baseline differing properties',width,mapStyle,charStyle);
   await setWorkspaceLanguage(page,'ru');
   const localized=characterTabs(page);
   assert.deepEqual(await localized.locator('button').allTextContents(),['Игра','О персонаже','Схроны','Питомцы и транспорт']);
   await fit(localized);await capture(page,`${width}-character-ru`);
   const mapContext=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900});
   try{
    const preview=await mapContext.newPage();preview.setDefaultTimeout(16000);
    await preview.goto(origin);
    const mythic=regionFixture('mythic');
    mythic.map.regions[0].pointOfInterestKinds['2,0']='monument';
    await load(preview,mythic);
    for(const docking of width>900?['left','right']:['mobile']){
     if(docking==='right')await dragRight(preview);
     for(const lang of ['ru','en']){
      await setWorkspaceLanguage(preview,lang);
      await openEditorDetail(preview,'realm');
      assert.equal(await tab(preview,'realm').innerText(),lang==='ru'?'Королевство':'Kingdom');
      assert.equal(await tab(preview,'realm').getAttribute('aria-selected'),'true');
      await mapTabs(preview).scrollIntoViewIfNeeded();
      await fit(mapTabs(preview));
      if(!before)assert.deepEqual(await styles(mapTabs(preview)),charStyle,'long Kingdom text stays in the same visual system');
      await capture(preview,`${width}-mythic-${docking}-${lang}`);
     }
    }
   } finally {await mapContext.close();}
   console.log(width,'real Map and Character tabs, focus and full labels in both languages');
  } finally {await context.close();}
 }
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
