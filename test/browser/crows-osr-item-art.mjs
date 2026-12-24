import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([1363,390,390].map(width=>browser.newContext({viewport:{width,height:844},hasTouch:width===390})));
await Promise.all(contexts.map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all(contexts.map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(15000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const guestForm=guest.locator('#assigned-hero-form');
const pack=guestForm.locator('.crow-position-pack');
const animals=pack.locator('[data-crow-pet-cargo]');
async function shot(loc,name){
  const dir=process.env.CROWS_OSR_EVIDENCE;if(!dir)return;
  await mkdir(dir,{recursive:true});
  await loc.screenshot({path:join(dir,name)});
}
const hero='Хозяин слона', pet='Большой слон', ration='Грузовой паёк';
try {
  const fixture=regionFixture();fixture.ui.crowsEnabled=true;
  await gm.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await gm.goto(server.resolvedUrls.local[0]);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  invite.searchParams.set('lang','ru');
  await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
  await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
  await other.locator('#player-heroes .crow-create-toggle').waitFor();
  const create=guest.locator('.crow-create-menu');
  await create.locator('.crow-create-toggle').filter({hasText:'Добавить'}).click();
  await create.getByRole('button',{name:'Добавить вручную',exact:true}).click();
  await guest.locator('#assigned-hero-name').fill(hero);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).waitFor();
  await guestForm.locator('[data-section=sheet]').click();

  const card=(place)=>pack.locator('[data-crow-place="'+place+'"]');
  async function glyph(loc,kind,minimum){
    const svg=loc.locator('svg[data-crow-glyph-kind="'+kind+'"]');
    // Query and read the currently mounted node in a single browser execution.
    // Locator.evaluate() can resolve an element handle just before a room
    // projection replaces the inventory DOM. Do not accept a fallback path:
    // the live glyph must still be a raster, with correct style and dimensions.
    const glyphSnapshot=async()=>{
      const deadline=Date.now()+15000;
      do {
        const snapshots=await svg.evaluateAll(nodes=>nodes.filter(node=>node.isConnected).map(node=>{
          const image=node.firstElementChild,bounds=node.getBoundingClientRect();
          const style=getComputedStyle(node);
          return {color:style.color,background:style.backgroundColor,width:bounds.width,height:bounds.height,
            href:image?.getAttribute('href'),tag:image?.tagName.toLowerCase(),parts:node.children.length,
            viewBox:node.getAttribute('viewBox'),ariaHidden:node.getAttribute('aria-hidden')};
        }));
        if(snapshots.length===1&&snapshots[0].width>0&&snapshots[0].height>0){
          const snapshot=snapshots[0];
          assert.equal(snapshot.tag,'image','live artwork must not fall back to a vector');
          assert.ok(snapshot.href,'live raster must reference artwork');
          assert.equal(snapshot.viewBox,'0 0 48 48');
          assert.equal(snapshot.ariaHidden,'true');
          return snapshot;
        }
        await new Promise(resolve=>setTimeout(resolve,30));
      }while(Date.now()<deadline);
      assert.fail('visible connected raster glyph missing: '+kind);
    };
    const before=await glyphSnapshot();
    const decoded=await guest.evaluate(async href=>{
      const image=new Image();image.src=href;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
      return {alpha:ctx.getImageData(0,0,1,1).data[3],naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight};
    },before.href);
    const current=await glyphSnapshot();
    assert.equal(current.href,before.href,'live glyph retains artwork after decoding');
    assert.equal(current.color,before.color,'live glyph retains category color after decoding');
    assert.equal(before.background,'rgba(0, 0, 0, 0)','initial live glyph background is transparent');
    assert.equal(before.parts,1);
    assert.ok(before.width>=minimum&&before.height>=minimum,JSON.stringify(before));
    const ink={...current,...decoded};
    assert.equal(ink.background,'rgba(0, 0, 0, 0)','the glyph carries no opaque rectangle');
    assert.equal(ink.parts,1);
    assert.equal(ink.naturalWidth,256);
    assert.equal(ink.naturalHeight,256);
    assert.equal(ink.alpha,0);
    assert.match(ink.href,/^\/crows\/items\/[a-z0-9-]+\.webp$/);
    assert.ok(ink.width>=minimum&&ink.height>=minimum,JSON.stringify(ink));
    return ink;
  }
  async function addItem(place,query,id,kind){
    await card(place).click();
    const editor=pack.locator('[data-inventory-action=inventory-add]');
    await editor.getByRole('textbox').fill(query);
    const choice=editor.locator('[data-crow-catalogue-choice="'+id+'"]');
    const first=await glyph(choice,kind,28);
    const name=await choice.textContent();
    await choice.click();
    const detail=editor.locator('[data-compendium-item-id="'+id+'"]');
    await detail.getByRole('heading',{name,exact:true}).waitFor();
    await glyph(detail,kind,28);
    await editor.getByRole('button',{name:'Добавить вещь'}).click();
    const placed=await glyph(card(place),kind,42);
    assert.equal(placed.href,first.href,'catalogue and backpack use the same artwork');
    assert.equal(placed.color,first.color);
    return placed;
  }
  const minor=await addItem('pack:1','Minor Healing Book','crow-pt3-item-spellbook-minor-healing','spellbook');
  const group=await addItem('pack:2','Group Healing Book','crow-pt3-item-spellbook-group-healing','spellbook');
  const ropeMark=await addItem('pack:3','Rope','crow-pt3-item-rope','gear');
  assert.equal(minor.color,group.color);
  assert.notEqual(minor.color,ropeMark.color);
  assert.notEqual(minor.href,group.href,'each spell has its own illustration');
  await shot(pack.locator('.crow-position-grid').first(),'mobile-backpack.png');
  const ropeId=await card('pack:3').getAttribute('data-inventory-entry');
  await guestForm.locator('[data-section=pets]').click();
  const pane=guestForm.locator('.crow-pet-pane');
  await pane.getByRole('button',{name:'＋ Питомец'}).click();
  await pane.getByRole('combobox',{name:'Вид питомца'}).selectOption('elephant');
  await pane.getByRole('textbox',{name:'Имя питомца'}).fill(pet);
  await pane.getByRole('button',{name:'Добавить',exact:true}).click();
  await pane.getByText(pet+' · 0/25',{exact:true}).waitFor();
  await guestForm.locator('[data-section=sheet]').click();
  assert.equal(await animals.locator('[data-crow-cargo-pet]').getAttribute('aria-expanded'),'true');
  await animals.getByRole('button',{name:'Загрузить предмет',exact:true}).click();
  const cargoEditor=animals.locator('[data-crow-cargo-load-form]');
  await cargoEditor.getByRole('combobox').selectOption(ropeId);
  await cargoEditor.getByRole('button',{name:'Загрузить',exact:true}).click();
  const cargo=animals.locator('.crow-pet-cargo-load');
  assert.equal((await glyph(cargo.locator('.crow-position-card'),'gear',42)).href,ropeMark.href);
  await shot(cargo,'mobile-pet-cargo.png');
  await cargo.locator('[data-crow-cargo-entry]').click();
  await animals.getByRole('button',{name:/Снять с питомца/}).click();
  const returned=pack.locator('[data-crow-anchor=true][data-inventory-entry="'+ropeId+'"]');
  await glyph(returned,'gear',42);
  await returned.click();
  await pack.getByRole('button',{name:'Переложить вещь',exact:true}).or(pack.getByRole('button',{name:'Переложить',exact:true})).click();
  await pack.getByRole('button',{name:'Дом '+hero,exact:true}).click();
  await guestForm.locator('[data-section=home]').click();
  assert.equal((await glyph(returned,'gear',42)).href,ropeMark.href);
  await shot(returned,'mobile-home.png');
  assert.equal(await other.getByRole('button',{name:hero,exact:true}).count(),0);
  console.log('Crows OSR: transparent ink-print rasters, distinct spells, shared mobile catalogue/backpack/cargo/Home artwork.');
}finally{
  await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
