import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {regionFixture} from './test/helpers/region-fixture.mjs';
import {createGenerationState} from './src/worldRandom.ts';

const base = 'http://127.0.0.1:46983';
const browser = await chromium.launch({headless:true,executablePath:'/tmp/hx524-08-chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const siteNames = {ruins:'Crescent Cliff', temple:'Пирамида', castle:'Крепость'};
const scenario = {
  first:'1,0', second:'2,0', hills:'0,0', peaks:'3,0', empty:'3,1',
  portal:'Ключ A-1 · портал',
  stone:'Ключ B-5g · целых зелёных камней: 1',
  revised:'Ключ B-5g · целых зелёных камней: 2 (тестовая правка мастера)',
};
const fig = regionFixture();
fig.version=10;
fig.generation=createGenerationState(42);
fig.map.seas=[];
fig.map.nextSeaId=1;
for (const reg of fig.map.regions) {
  reg.biomeLandType='wild';
  reg.pointsOfInterest=[];
  reg.pointOfInterestKinds={};
}
fig.map.gmNotesByHexKey={};
fig.map.editorNames={};
fig.map.biomeOverrideByHexKey = {'1,0':'semi_desert','2,0':'semi_desert','3,0':'mountains'};
const tag = value => 'Категория DCC: '+value;

async function check(run) {
  const ctx = await browser.newContext({viewport:{width:1500,height:1000},acceptDownloads:true});
  try {
    await ctx.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
    const p=await ctx.newPage();
    const errors=[], dialogs=[];
    p.setDefaultTimeout(11000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',d=>{dialogs.push(d.message());return d.dismiss()});
    const button=name=>p.getByRole('button',{name,exact:true});
    const panel=p.locator('.info-block--hex');
    const select=async key=>{
      await p.locator('polygon.hex[data-hex-key="'+key+'"]').click({force:true});
      const shown=(await panel.innerText()).split('\n').find(line=>/Координаты гекса:|Hex coordinates:/i.test(line));
      assert.equal(shown?.trim().split(/\s+/).at(-1),key.replace(',','/'),await panel.innerText());
    };
    const edit=async()=>{if(await button('Редактировать').count())await button('Редактировать').click();};
    const load=async value=>{
      await p.locator('input[type=file]').setInputFiles({name:'dcc-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
      await p.locator('polygon.hex[data-hex-key="3,1"]').waitFor();
      await p.waitForFunction(()=>document.querySelector('.controls--transfer > button')&&!document.querySelector('.controls--transfer > button').disabled);
    };
    const snapshot=async()=>{
      const menu=p.locator('details.export-menu');
      if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
      const [d]=await Promise.all([p.waitForEvent('download'),button('JSON').click()]);
      const value=JSON.parse(await fs.readFile(await d.path(),'utf8'));
      if(await menu.getAttribute('open')!==null)await menu.locator('summary').click();
      return value;
    };
    const addPlace=async(key,kind,name)=>{
      await select(key);
      await edit();
      await button('Редактировать точку интереса').click();
      const choice=panel.getByRole('combobox',{name:'Выберите точку интереса'});
      const options=await choice.locator('option').evaluateAll(els=>els.map(o=>o.value));
      assert.ok(options.includes(kind),JSON.stringify(options));
      await choice.selectOption(kind);
      const region = key.startsWith('3,') ? 2 : 1;
      const selector='[data-name-key="poi:'+region+':'+key+'"]';
      await panel.locator(selector).click();
      const field=panel.getByRole('textbox',{name:'Название',exact:true});
      await field.fill(name);
      await panel.getByRole('textbox',{name:'Название (English)',exact:true}).fill(name);
      await field.press('Enter');
      await field.waitFor({state:'hidden'});
      return options;
    };
    const writeNote=async(key,value)=>{
      await select(key);
      await edit();
      const fields=panel.getByRole('textbox',{name:'Заметки мастера'});
      if (!await fields.count()) {
        const entry=panel.locator('.gm-notes button');
        if (!await entry.count()) throw Error('Unable to open note at '+key+': '+await panel.innerText());
        await entry.click();
      }
      await fields.fill(value);
      await fields.press('Escape');
    };
    const reopen=async()=>{
      const before=await snapshot();
      await p.reload();
      if(await button('Переключить на русский').count())await button('Переключить на русский').click();
      await load(before);
      return snapshot();
    };
    await p.goto(base);
    if(await button('Переключить на русский').count())await button('Переключить на русский').click();
    await load(fig);
    const initial=await snapshot();
    const value=await run({select,panel,edit,addPlace,writeNote,reopen,initial});
    assert.deepEqual(errors,[]);
    assert.deepEqual(dialogs,[]);
    return {...value,errors,dialogs};
  } finally { await ctx.close(); }
}
const results=[];
try {
  for(const key of [scenario.first,scenario.second]){
    results.push(await check(async({initial,addPlace,reopen,select,panel})=>{
      await addPlace(key,'ruins',siteNames.ruins);
      const now=await reopen();
      assert.equal(now.map.regions[0].pointOfInterestKinds[key],'ruins');
      assert.equal(now.map.editorNames['poi:1:'+key].ru,siteNames.ruins);
      assert.equal(now.map.regions.flatMap(r=>r.pointsOfInterest).length,1);
      assert.deepEqual(now.map.regions.map(r=>[r.id,r.hexes,r.biomeId]),initial.map.regions.map(r=>[r.id,r.hexes,r.biomeId]));
      assert.deepEqual(now.map.biomeOverrideByHexKey,initial.map.biomeOverrideByHexKey);
      await select(key);
      assert.equal(await panel.getByText(siteNames.ruins,{exact:true}).count(),1);
      return {case:'DCC-obs-01',chosenHex:key,poi:'ruins',name:siteNames.ruins,geometryAndMountainUnchanged:true};
    }));
  }
  results.push(await check(async({addPlace,writeNote,reopen,select,panel})=>{
    const options=await addPlace(scenario.first,'ruins',siteNames.temple);
    await addPlace(scenario.second,'castle',siteNames.castle);
    await writeNote(scenario.first,scenario.portal);
    await writeNote(scenario.second,scenario.stone);
    const saved=await reopen();
    assert.deepEqual(saved.map.regions[0].pointOfInterestKinds,{'1,0':'ruins','2,0':'castle'});
    assert.equal(saved.map.editorNames['poi:1:'+scenario.first].ru,siteNames.temple);
    assert.equal(saved.map.editorNames['poi:1:'+scenario.second].ru,siteNames.castle);
    assert.deepEqual(saved.map.gmNotesByHexKey,{'1,0':scenario.portal,'2,0':scenario.stone});
    await select(scenario.first);
    assert.equal(await panel.locator('.gm-notes').filter({hasText:scenario.portal}).count(),1);
    await writeNote(scenario.second,scenario.revised);
    const edited=await reopen();
    assert.deepEqual(edited.map.gmNotesByHexKey,{'1,0':scenario.portal,'2,0':scenario.revised});
    assert.deepEqual(edited.map.editorNames,saved.map.editorNames);
    assert.deepEqual(edited.map.regions[0].pointsOfInterest,saved.map.regions[0].pointsOfInterest);
    assert.ok(!options.includes('pyramid'));
    return {case:'DCC84-FIXED-HEX-KEY-L1',shellTypes:saved.map.regions[0].pointOfInterestKinds,notesAfterEdit:edited.map.gmNotesByHexKey,availablePoiKinds:options,structuredKeyIndexVerified:false};
  }));
  results.push(await check(async({select,panel,edit,writeNote,reopen})=>{
    const cells={[scenario.first]:'wastes',[scenario.hills]:'broken_hills',[scenario.second]:'mushroom_jungle',[scenario.peaks]:'ancestor_peaks'};
    await select(scenario.second);
    await edit();
    await panel.getByRole('button',{name:'Изменить биом гекса',exact:true}).click();
    const list=await panel.getByRole('combobox',{name:'Изменить биом гекса',exact:true}).locator('option').evaluateAll(els=>els.map(o=>o.value));
    assert.equal(Object.values(cells).some(x=>list.includes(x)),false);
    await select(scenario.first);
    for(const [key,value] of Object.entries(cells))await writeNote(key,tag(value));
    const expected=Object.fromEntries(Object.entries(cells).map(([key,value])=>[key,tag(value)]));
    const saved=await reopen();
    assert.deepEqual(saved.map.gmNotesByHexKey,expected);
    assert.equal(saved.map.regions.flatMap(r=>r.pointsOfInterest).length,0);
    await select(scenario.empty);
    assert.equal(await panel.locator('.gm-notes').count(),0);
    for(const [key,value] of Object.entries(expected)){
      await select(key);
      assert.equal(await panel.locator('.gm-notes').filter({hasText:value}).count(),1);
    }
    await writeNote(scenario.second,tag('wastes'));
    const edited=await reopen();
    assert.deepEqual(edited.map.gmNotesByHexKey,{...expected,[scenario.second]:tag('wastes')});
    assert.deepEqual(edited.map.biomeOverrideByHexKey,saved.map.biomeOverrideByHexKey);
    assert.equal(edited.map.regions.flatMap(r=>r.pointsOfInterest).length,0);
    return {case:'DCC84-TERRAIN-TAGS-L1',nativeCategoryMatches:0,availableNativeBiomes:list,unlabelled:scenario.empty,notesAfterEdit:edited.map.gmNotesByHexKey,generatedEncounters:0};
  }));
  await fs.writeFile('dcc-key-evidence.json',JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results));
} finally { await browser.close(); }
