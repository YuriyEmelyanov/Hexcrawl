import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {toPixel} from '../../src/rendering/baseHexArtwork.ts';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const editor = page => page.locator('.vtt-crow-sheet');
// The shared tile styling also applies to the Classic inventory host, even
// while it is hidden. Scope interactions and readbacks to the native Crows form.
const crowsPackSelector = 'form.vtt-hero-card .crow-position-pack';
const sheet = page => page.locator(crowsPackSelector);
const panel = page => page.locator('[data-vtt-section=heroes]');
const roster = page => page.getByRole('dialog',{name:/^(Отряд|Party)$/});
const openEditor = async page => {
  await page.locator('[data-section=about]').click();
};
async function capture(page,name) {
  const dir=process.env.CROWS_HERO_EVIDENCE;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,name)});
}
async function run(english) {
  const tr=(ru,en)=>english?en:ru;
  const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
  const playerContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const otherContext=await browser.newContext({viewport:{width:390,height:844}});
  await Promise.all([gmContext,playerContext,otherContext].map(context=>loopback.attach(context)));
  const [gm,guest,other]=await Promise.all([gmContext,playerContext,otherContext].map(context=>context.newPage()));
  for (const page of [gm,guest,other]) page.setDefaultTimeout(18000);
  const fixture=regionFixture();
  fixture.ui.crowsEnabled=true;
  await gm.goto(origin);
  await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  invite.searchParams.set('lang',tr('ru','en'));
  await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
  await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
  await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await other.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  await guest.getByRole('button',{name:tr('Сгенерировать','Generate'),exact:true}).click();
  await guest.locator('[data-section=sheet]').click();
  await sheet(guest).waitFor();
  const chain=guest.locator('[data-crow-vital-chain]:visible');
  await chain.waitFor();
  assert.deepEqual(await chain.locator('[data-crow-vital-icon]').evaluateAll(nodes=>nodes.map(node=>node.dataset.crowVitalIcon)),['armor','stamina','wounds']);
  assert.equal(await chain.locator('.crow-vital-arrow').count(),2);
  assert.match(await chain.locator('[data-crow-wounds]').innerText(),/0\s*\/\s*10/);
  assert.equal(await chain.locator('[data-crow-vital-icon=wounds]').getAttribute('title'),tr('Раны','Wounds'));
  await capture(guest,tr('vitals-play-ru.png','vitals-play-en.png'));
  await guest.locator('[data-section=about]').click();
  assert.ok(await guest.locator('[data-crow-about-group=base] [data-crow-vital-icon=stamina]').isVisible());
  assert.ok(await guest.locator('.crow-about-vital [data-crow-vital-icon=armor]').isVisible());
  assert.ok(await guest.locator('.crow-about-vital [data-crow-vital-icon=wounds]').isVisible());
  await capture(guest,tr('vitals-about-ru.png','vitals-about-en.png'));
  await guest.locator('[data-section=sheet]').click();

  const hero=await guest.locator('#assigned-heroes [aria-pressed=true]').textContent();
  assert.ok(hero);
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).count(),0);
  await tab(gm,'characters');
  await panel(gm).getByRole('button',{name:hero,exact:true}).click();
  // The maximum is editable under Characteristics; the Inventory maximum is a read-only value.
  const boxOf=(page,key)=>page.locator('[data-crow-field="crow.'+key+'"]');
  const editValue=(page,key)=>page.locator('[data-crow-edit-field="'+key+'"]');
  const original=Object.fromEntries(await Promise.all(['stamina','maxStamina'].map(async key=>[key,await boxOf(gm,key).inputValue()])));
  const setAmount=async (page,key,value)=>{
    const button=editValue(page,key), input=boxOf(page,key);
    await button.click();
    await input.fill(value);
    assert.ok(await input.evaluate(node=>{
      const style=getComputedStyle(node),ctx=document.createElement('canvas').getContext('2d');
      ctx.font=style.font;
      const rect=node.getBoundingClientRect();
      const bounds=node.closest('.crow-compact-field').getBoundingClientRect();
      return rect.width>0&&rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&rect.right<=innerWidth+1&&
        node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)>=ctx.measureText(node.value).width;
    }),key+' editor has room for the whole amount without leaving its field');
    await input.press('Enter');
    await button.getByText(value,{exact:true}).waitFor();
  };
  async function checkAboutGroups(page){
    const groups=page.locator('[data-crow-about-group]');
    assert.deepEqual(await groups.evaluateAll(nodes=>nodes.map(node=>node.dataset.crowAboutGroup)),['identity','base','training','village']);
    const geometry=await groups.evaluateAll(nodes=>nodes.map(node=>({
      headings:node.querySelectorAll(':scope > h4').length, rect:node.getBoundingClientRect().toJSON(),
      width:innerWidth
    })));
    assert.ok(geometry.every(({headings,rect,width},i)=>headings===1&&rect.width>0&&rect.left>=0&&rect.right<=width+1&&
      (i===0||rect.top-geometry[i-1].rect.bottom<=12)),JSON.stringify(geometry));
  }
  await gm.locator('[data-section=about]').click();
  await checkAboutGroups(gm);
  await setAmount(gm,'maxStamina','1000');
  await gm.locator('[data-section=sheet]').click();
  await setAmount(gm,'stamina','1000');
  assert.equal(await gm.getByText('✎',{exact:true}).count(),0);
  assert.equal(await guest.getByText('✎',{exact:true}).count(),0);
  await guest.setViewportSize({width:320,height:640});
  await guest.locator('[data-section=about]').click();
  await checkAboutGroups(guest);
  await guest.locator('[data-section=sheet]').click();
  await editValue(guest,'stamina').getByText('1000',{exact:true}).waitFor();
  const maxValue=guest.locator('.crow-resource-values .crow-play-maximum').filter({hasText:'1000'});
  await maxValue.waitFor();
  const pair=await editValue(guest,'stamina').evaluate(node=>{
    const row=node.closest('.crow-resource-values');
    const a=node.getBoundingClientRect(), b=row.querySelector('.crow-play-maximum').getBoundingClientRect();
    return {readOnly:row.querySelector('.crow-play-maximum').tagName!=='BUTTON',visible:a.right<=innerWidth+1&&b.right<=innerWidth+1,
      overlap:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top};
  });
  assert.deepEqual(pair,{readOnly:true,visible:true,overlap:false});
  await capture(guest,tr('stamina-1000-320-ru.png','stamina-1000-320-en.png'));
  await setAmount(guest,'stamina','1000');
  await setAmount(guest,'stamina','999');
  await setAmount(guest,'stamina',original.stamina);
  await guest.setViewportSize({width:390,height:844});
  await gm.locator('[data-section=about]').click();
  await setAmount(gm,'maxStamina',original.maxStamina);
  await gm.locator('[data-section=sheet]').click();
  const guestSave = guest.locator('#save-assigned-hero');
  const gmActions = panel(gm).locator('form.vtt-hero-card > div.controls');
  await gmActions.waitFor({state:'attached'});
  await capture(guest,tr('idle-guest-ru.png','idle-guest-en.png'));
  await capture(gm,tr('idle-gm-ru.png','idle-gm-en.png'));
  assert.deepEqual([await guestSave.isVisible(),await gmActions.isVisible()],[false,false],
    'guest and GM clean play sheets show no full-form save actions');
  assert.equal(await panel(gm).locator('.crow-identity-edit').count(),0);
  // The actual Generate action must already show all gear and one empty home.
  const guestPack=sheet(guest), stock=sheet(gm);
  await gm.locator('[data-section=sheet]').click();
  await guest.locator('[data-section=home]').click();
  const initialHome=guestPack.locator('[data-crow-home]');
  await initialHome.waitFor();
  assert.match(await initialHome.textContent(),/ · 0$/,'new Home starts empty');
  await guest.locator('[data-section=sheet]').click();
  assert.equal(await guest.locator('[data-inventory-holder]').count(),0);
  assert.ok(await guestPack.locator('[data-crow-slot][data-inventory-entry]').count()>0);
  await guest.waitForFunction(()=> {
    const hand=document.querySelector('[data-crow-place="hand:1"]');
    return hand?.isConnected && getComputedStyle(hand).cursor === 'pointer';
  });
  const purse=guestPack.locator('[data-crow-place][data-inventory-entry][data-crow-anchor=true][data-crow-item-kind=money]');
  const iconShare=async(page,card,label)=>{
    await card.locator('.crow-item-icon').waitFor();
    // Resizing can briefly detach the selected hero folio; measure the
    // actual rendered icon only once the same locator is painted again.
    let geometry;const until=Date.now()+5000;
    do {
      await card.locator('.crow-item-icon').waitFor();
      geometry=await card.evaluate(node=>{
        const style=getComputedStyle(node),card=node.getBoundingClientRect();
        const svg=node.querySelector('.crow-item-icon').getBoundingClientRect();
        const n=k=>parseFloat(style[k]);
        return [svg.height,card.height-n('paddingTop')-n('paddingBottom')-n('borderTopWidth')-n('borderBottomWidth')];
      });
      if(geometry[0]>0&&geometry[1]>0)break;
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
    }while(Date.now()<until);
    assert.ok(geometry[0]/geometry[1]>=.75,label+' icon occupies at least 75% of the inner cell: '+geometry);
    console.log('Icon',label,await page.evaluate(()=>innerWidth),...geometry);
  };
  const purseIn=page=>sheet(page).locator('[data-crow-item-kind=money][data-crow-anchor=true]').first();
  const sharedGuides=async page=>{
    const rects=await sheet(page).locator('[data-crow-place]').evaluateAll(nodes=>nodes.map(node=>{
      const r=node.getBoundingClientRect(), n=node.querySelector('.crow-position-number').getBoundingClientRect();
      return [node.dataset.crowPlace,r.x,r.width,n.x-r.x,node.dataset.crowEmpty];
    }));
    const packs=rects.filter(([key])=>key.startsWith('pack:'));
    const others=rects.filter(([key])=>key.startsWith('belt:'));
    const hands=rects.filter(([key])=>key.startsWith('hand:'));
    const handRows=await sheet(page).locator('.crow-action-slot').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON()));
    assert.equal(hands.length,2);
    assert.equal(handRows.length,2);
    assert.ok(handRows[0].bottom<=handRows[1].top&&Math.abs(handRows[0].width-handRows[1].width)<=1,'each hand gets its own full row');
    assert.ok(packs.some(row=>row[4]==='false')&&others.some(row=>row[4]==='true'));
    assert.ok(others.every(([,x,width,number])=>packs.some(([,px,pw,pn])=>
      Math.abs(x-px)<=1&&Math.abs(width-pw)<=1&&Math.abs(number-pn)<=1)),JSON.stringify(rects));
    console.log('Slot guides',await page.evaluate(()=>innerWidth),JSON.stringify([...new Set(rects.map(([,x,w])=>x+':'+w))]));
  };
  await sharedGuides(gm);
  await sharedGuides(guest);
  await iconShare(gm,purseIn(gm),'pack GM');
  await iconShare(guest,purse,'pack player');
  await guest.setViewportSize({width:320,height:760});
  await sharedGuides(guest);
  await iconShare(guest,purse,'pack player');
  await guest.setViewportSize({width:390,height:844});
  // Read the current balance from the visible purse detail, not the item name.
  const purseId=await purse.getAttribute('data-inventory-entry');
  assert.ok(purseId);
  const purseLabel=page=>sheet(page).locator('[data-inventory-entry="'+purseId+'"][data-crow-anchor=true] .crow-item-meaning');
  const balance=await purseLabel(guest).textContent();
  const amount=balance.match(/^(\d+) \/ 500 (?:gc|зм)(?: · |$)/);
  assert.ok(amount, 'generated purse shows its exact balance: '+balance);
  const coins=Number(amount[1]);
  assert.ok(coins>=2);
  await purse.click();
  await guestPack.getByRole('button',{name:tr('Потратить монеты','Spend coins'),exact:true}).click();
  const spendInput=guestPack.getByRole('spinbutton',{name:tr('Количество монет','Coin amount'),exact:true});
  await spendInput.fill('2');
  assert.equal(await spendInput.inputValue(),'2');
  // A concurrent GM edit refreshes the guest sheet before the spend is confirmed.
  const intermediate=String(Number(original.stamina)>0?Number(original.stamina)-1:1);
  await setAmount(gm,'stamina',intermediate);
  await editValue(guest,'stamina').getByText(intermediate,{exact:true}).waitFor();
  assert.equal(await spendInput.inputValue(),'2','remote sheet refresh retains the unsent spend amount');
  assert.equal(await purseLabel(guest).textContent(),balance,'typing and a remote refresh do not spend coins');
  await guestPack.getByRole('button',{name:/^(Подтвердить расход|Confirm spend)$/}).click();
  const expectedBalance=coins-2;
  await Promise.all([guest,gm].map(async (page)=>{
    const label=purseLabel(page);
    // Each viewer may have a different locale for the same purse.
    await page.waitForFunction(({id,balance,packSelector})=>[...document.querySelectorAll(packSelector+' [data-inventory-entry][data-crow-anchor=true]')].some(card=>{
      if(card.dataset.inventoryEntry!==id)return false;
      const title=card.querySelector('.crow-item-meaning')?.textContent;
      return Boolean(title)&&Number(title.match(/^(\d+) \/ 500 (?:gc|зм)(?: · |$)/)?.[1]??NaN)===balance;
    }),{id:purseId,balance:expectedBalance,packSelector:crowsPackSelector}).catch(async error=>{
      console.error('Crows money readback',expectedBalance,await label.allTextContents(),await page.locator('.crow-move-status').allTextContents());
      throw error;
    });
  }));
  await setAmount(gm,'stamina',original.stamina);
  // Move starter items by the UI before arranging the separate wounded-pack fixture.
  const carried=stock.locator('[data-crow-place][data-inventory-entry][data-crow-anchor=true]');
  while(await carried.count()){
    const n=await carried.count();
    await carried.first().click({position:{x:12,y:12}});
    await stock.getByRole('button',{name:/^(Переложить|Move item)$/}).click();
    await stock.locator('button.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().click();
    await gm.waitForFunction(({count,packSelector})=>document.querySelectorAll(packSelector+' [data-crow-place][data-inventory-entry][data-crow-anchor=true]').length<count,{count:n,packSelector:crowsPackSelector});
  }
  await gm.locator('[data-section=home]').click();
  await iconShare(gm,purseIn(gm),'stash GM');
  await gm.locator('[data-section=sheet]').click();
  await guest.locator('[data-section=home]').click();
  await iconShare(guest,purseIn(guest),'stash player');
  await guest.setViewportSize({width:320,height:760});
  await iconShare(guest,purseIn(guest),'stash player');
  await guest.setViewportSize({width:390,height:844});
  await guest.locator('[data-section=sheet]').click();
  const add=async (name,slot)=>{
    await (slot?stock.locator('[data-crow-slot="'+slot+'"][data-crow-empty=true]'):stock.locator('[data-crow-slot][data-crow-empty=true]').first()).click();
    const entry=stock.locator('[data-inventory-action=inventory-add]');
    await entry.getByRole('textbox').fill(name);
    await entry.getByRole('spinbutton').fill('1');
    await entry.getByRole('button',{name:/^(Добавить вещь|Add item)$/}).click();
    await stock.locator('[data-inventory-entry]').filter({hasText:name}).waitFor().catch(async error=>{console.log('Pack after issuing',name,await stock.innerText());throw error;});
  };
  const slot = n=>stock.locator('[data-crow-slot="'+n+'"]');
  await slot(2).click();
  const catalogForm=stock.locator('[data-inventory-action=inventory-add]');
  await catalogForm.getByRole('textbox').fill('Tent');
  await catalogForm.locator('[data-crow-catalogue-choice="crow-pt3-item-tent"]').click();
  await catalogForm.getByRole('button',{name:/^(Добавить вещь|Add item)$/}).click();
  await stock.locator('[data-crow-slot="3"][data-crow-continuation]').waitFor();
  assert.equal(await slot(3).locator('svg').count(),0,'continuation does not repeat the item icon');
  assert.equal(await slot(3).evaluate(node=>node.tagName),'DIV','continuation is not an edit/add button');
  await add('Фишка',5);
  await slot(5).dragTo(slot(3)); // both cells of the tent are valid drop targets
  await slot(2).getByText('Фишка',{exact:true}).waitFor();
  await stock.locator('[data-crow-slot="6"][data-crow-continuation]').waitFor();
  for(const n of [2,5]){
    if(await slot(n).getAttribute('aria-pressed')!=='true')await slot(n).click();
    await stock.getByRole('button',{name:/^(Списать|Spend)$/}).click();
    await stock.getByRole('button',{name:/^(Подтвердить расход|Confirm spend)$/}).click();
    await stock.locator('[data-crow-slot="'+n+'"][data-crow-empty=true]').waitFor();
  }
  await add('Фляга',10);
  const added=stock.locator('[data-crow-slot="10"]');
  const drop=stock.locator('[data-crow-slot="1"]');
  await added.getByText('Фляга',{exact:true}).waitFor();
  await added.dragTo(drop);
  await drop.getByText('Фляга',{exact:true}).waitFor();
  assert.equal(await added.getAttribute('data-crow-empty'),'true');
  await add('Ложка',10);
  await added.dragTo(drop);
  await drop.getByText('Ложка',{exact:true}).waitFor();
  await added.getByText('Фляга',{exact:true}).waitFor();
  await added.dragTo(drop);
  await drop.getByText('Фляга',{exact:true}).waitFor();
  if(await added.getAttribute('aria-pressed')!=='true')await added.click();
  await stock.getByRole('button',{name:/^(Списать|Spend)$/}).click();
  await stock.getByRole('button',{name:/^(Подтвердить расход|Confirm spend)$/}).click();
  await stock.locator('[data-crow-slot="10"][data-crow-empty=true]').waitFor();
  for(const name of ['Верёвка запасная','Масло','Мел','Тент','Ключ','Крюк','Верёвка походная','Записная книжка'])await add(name);
  const guestField = field=>guest.getByLabel(field,{exact:true});
  const gmField = (r,e)=>panel(gm).getByLabel(new RegExp('^('+r+'|'+e+')$'));
  await gmField('Рана, слот 08','Wound, slot 08').selectOption({value:'1'});
  await guestField(tr('Рана, слот 08','Wound, slot 08')).filter({visible:true}).waitFor();
  await guest.waitForFunction(()=>document.querySelector('[data-crow-field="crow.wound8"]')?.value==='1');
  await guest.waitForFunction(()=>/1\s*\/\s*10/.test(document.querySelector('[data-crow-wounds]')?.textContent??''));
  await sheet(guest).locator('[data-crow-slot="8"]').getByText('Верёвка походная',{exact:true}).waitFor().catch(async error=>{
    console.log('GM backpack',await stock.locator('[data-crow-slot]').allTextContents());
    console.log('Guest backpack',await sheet(guest).locator('[data-crow-slot]').allTextContents());
    throw error;
  });
  await guest.locator('[data-crow-field="crow.wound8"]').waitFor();
  await guest.getByRole('button',{name:tr('Перейти к ране в слоте 08','Go to wound in slot 08'),exact:true}).waitFor();
  assert.match(await guest.locator('.crow-slot-wound').first().textContent(),/🩹/u);
  await capture(guest,'loaded-390.png');
  assert.equal(await sheet(guest).locator('[data-crow-slot]').count(),10);
  assert.equal(await guest.locator('[data-crow-field="crow.wound8"]').inputValue(),'1');
  const positions=sheet(guest).locator('[data-crow-slot]');
  assert.ok(await positions.evaluateAll(nodes=>nodes.every(node=>{
    const rect=node.getBoundingClientRect();
    return rect.left>=0 && rect.right<=innerWidth;
  })),'390 px has ten reachable slots with no horizontal clip');
  const meanings=sheet(guest).locator('.crow-item-meaning');
  assert.ok(await meanings.evaluateAll(nodes=>nodes.every(node=>node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1)),
    'the complete item effect remains readable in its cell');
  await positions.last().scrollIntoViewIfNeeded();
  await positions.first().scrollIntoViewIfNeeded();
  await tab(guest,'hexcrawl');
  const map = guest.locator('#map');
  await map.press('ArrowRight');
  const originalView = await map.getAttribute('viewBox');
  await tab(guest,'characters');
  await sheet(guest).locator('[data-crow-slot="8"]').tap();
  await sheet(guest).getByRole('button',{name:tr('Переложить','Move item'),exact:true}).tap();
  const destination=sheet(guest).getByRole('button',{name:tr('10 · скорость 4 → 5','10 · speed 4 → 5'),exact:true});
  await destination.waitFor();
  await capture(guest,'forecast-390.png');
  await destination.tap();
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.equal(await guest.locator('[data-crow-field="crow.wound8"]').inputValue(),'1');
  assert.equal(await guestSave.isVisible(),false,'a positional move is saved directly without showing the form submit');
  await tab(guest,'hexcrawl');
  await guest.locator('[data-vtt-tab=hexcrawl][aria-selected=true]').waitFor();
  assert.equal(await map.getAttribute('viewBox'),originalView,'returning to the map preserves its camera at the same viewport');
  await guest.locator('[data-party-widget]').click();
  await roster(guest).getByRole('button',{name:tr('Добавить героя','Add hero'),exact:true}).click();
  await roster(guest).getByRole('button',{name:hero,exact:true}).click();
  await roster(guest).getByRole('button',{name:hero+(english?' take':' в отряд'),exact:true}).waitFor(); // inspect a base hero without joining the expedition
  await roster(guest).getByText(/(?:Пеший ход|Walking) · 5/).waitFor();
  await roster(guest).getByRole('button',{name:tr('Открыть лист героя','Open hero sheet'),exact:true}).click();
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.equal(await guestSave.isVisible(),false,'opening a clean sheet from the roster does not show Save');
  await openEditor(guest);
  const note=guestField(tr('Описание','Description'));
  await guest.setViewportSize({width:320,height:760});
  await guest.locator('[data-crow-edit-field=notes]').tap();
  await note.pressSequentially('Draft survived the viewport change');
  async function checkHitTarget(label) {
    await guest.waitForFunction(()=>{
      const field=document.querySelector('[data-crow-field="crow.notes"]');
      const vv=window.visualViewport;
      if(!field||document.activeElement!==field)return false;
      const r=field.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return x>=vv.offsetLeft&&x<vv.offsetLeft+vv.width&&y>=vv.offsetTop&&y<vv.offsetTop+vv.height
        &&field.contains(document.elementFromPoint(x,y));
    },null,{timeout:3500}).catch(error=>{throw new Error(label,{cause:error});});
    assert.equal(await note.inputValue(),'Draft survived the viewport change',label);
  }
  await guest.setViewportSize({width:320,height:486});
  await checkHitTarget('320x486 field in view');
  await guest.setViewportSize({width:320,height:760});
  await guest.evaluate(()=>{
    Object.defineProperties(visualViewport,{height:{configurable:true,value:486},offsetTop:{configurable:true,value:54}});
    visualViewport.dispatchEvent(new Event('resize')); visualViewport.dispatchEvent(new Event('scroll'));
  });
  await checkHitTarget('visual viewport resize and offset');
  await capture(guest,tr('save-offset-ru.png','save-offset-en.png'));
  await guest.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;});
  await guest.setViewportSize({width:700,height:350});
  await checkHitTarget('landscape retained focused input');
  await gm.locator('[data-section=about]').click();
  await gm.locator('[data-crow-edit-field=mind]').click();
  await gmField('Разум','Mind').fill('4');await gmField('Разум','Mind').press('Enter');
  await checkHitTarget('GM changed Mind while player was typing Notes');
  await capture(guest,tr('save-landscape-ru.png','save-landscape-en.png'));
  await note.press('Tab');
  await gm.locator('[data-section=about]').click();
  await gm.waitForFunction(()=>document.querySelector('[data-crow-field="crow.notes"]')?.value==='Draft survived the viewport change');
  await gm.locator('[data-section=sheet]').click();
  await guest.setViewportSize({width:390,height:844});
  await tab(guest,'hexcrawl');
  await guest.locator('[data-vtt-tab=hexcrawl][aria-selected=true]').waitFor();
  const view=await map.getAttribute('viewBox');
  const camera = value => {
    const [x,y,w,h]=value.split(' ').map(Number);
    return [x+w/2,y+h/2,w];
  };
  assert.deepEqual(camera(view),camera(originalView),'portrait/landscape editing preserves map center and horizontal scale');
  await guest.reload();
  await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).click();
  assert.equal(await guestSave.isVisible(),false,'reconnected existing hero opens into clean play');
  await guest.locator('[data-section=sheet]').click();
  assert.equal(await guestField(tr('Разум','Mind')).inputValue(),'4');
  await openEditor(guest);
  assert.equal(await note.inputValue(),'Draft survived the viewport change');
  await guest.locator('[data-section=sheet]').click();
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).count(),0);
  await add('Spare cord');
  await sheet(guest).locator('[data-crow-slot="8"]').getByText('Spare cord',{exact:true}).waitFor();
  await sheet(guest).locator('[data-crow-slot="8"]').tap();
  await sheet(guest).getByRole('button',{name:tr('Переложить','Move item'),exact:true}).tap();
  assert.equal(await sheet(guest).locator('button.crow-position-destination').filter({hasText:/^\d{2}(?: ·|$)/}).count(),0);
  await sheet(guest).locator('button.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().tap();
  await sheet(guest).locator('[data-crow-slot="8"][data-crow-empty=true]').waitFor();
  await guest.locator('[data-section=home]').tap();
  await sheet(guest).locator('[data-inventory-entry]').filter({hasText:'Spare cord'}).waitFor();
  assert.equal(await other.getByRole('button',{name:/^(Дом |Home )/}).count(),0);

  const homeTab=sheet(guest).locator('[data-crow-home]');
  const homeId=await homeTab.getAttribute('data-crow-home');
  const homeName=tr('Дом ','Home ')+hero;
  const before=Number((await homeTab.innerText()).split(' · ').at(-1));
  assert.ok(homeId&&before>0);
  const animal='Bailey’s crow';
  const guestParty=roster(guest);
  const openParty=async()=>{
    await guest.locator('[data-vtt-tab="hexcrawl"]').click();
    await guest.locator('[data-party-widget]').click();
  };
  await openParty();
  await guestParty.getByRole('button',{name:tr('Добавить героя','Add hero'),exact:true}).click();
  await guestParty.getByRole('button',{name:hero,exact:true}).click();
  await guestParty.getByRole('button',{name:tr('＋ Добавить','＋ Add'),exact:true}).click();
  await guestParty.getByRole('button',{name:tr('Питомец','Pet'),exact:true}).click();
  await guestParty.getByRole('textbox',{name:tr('Имя','Name'),exact:true}).fill(animal);
  await guestParty.locator('.jr-submit').click();
  await guestParty.getByRole('button',{name:new RegExp('^'+animal)}).waitFor();
  assert.equal(await guestParty.locator('.jr-caches').count(),0,'party no longer lists stashes');
  await guestParty.getByRole('button',{name:tr('Закрыть','Close'),exact:true}).click();
  await tab(guest,'characters');await guest.locator('[data-section=home]').click();
  const homeCard=sheet(guest).locator('[data-crow-stash-card="'+homeId+'"]');
  await homeCard.getByRole('button',{name:tr('Управлять питомцами и транспортом','Manage pets and transport'),exact:true}).click();
  await guestParty.getByText(tr('Оставить транспорт и питомцев здесь','Leave pets and transport here'),{exact:true}).click();
  await guestParty.getByRole('button',{name:animal+' · '+hero,exact:true}).click();
  const countedHome=homeName+' · '+(before+1);
  await guestParty.getByRole('heading',{name:countedHome,exact:true}).waitFor();
  await guestParty.locator('[data-crow-home-summary]').getByText('Spare cord',{exact:true}).waitFor();
  const id=await guestParty.locator('[data-crow-stored-asset]').filter({hasText:animal}).getAttribute('data-crow-stored-asset');
  assert.ok(id);
  await capture(guest,tr('one-home-party-ru.png','one-home-party-en.png'));
  await guestParty.getByRole('button',{name:tr('Открыть дом в листе героя','Open home on hero sheet'),exact:true}).click();
  await homeTab.filter({hasText:countedHome}).waitFor();
  assert.equal(await homeTab.textContent(),countedHome,'Party and expanded Home list agree on the name and stock count');
  assert.equal(await sheet(guest).getAttribute('data-crow-store'),homeId);
  await sheet(guest).locator('[data-inventory-entry]').getByText('Spare cord',{exact:true}).waitFor();
  await sheet(guest).locator('[data-crow-stored-asset="'+id+'"]').getByText(animal,{exact:true}).waitFor();
  await capture(guest,tr('one-home-folio-ru.png','one-home-folio-en.png'));

  // Membership stays owned by Party even if a transport panel is available.
  await openParty();
  await joinPartyHero(guestParty,hero,!english);
  await guestParty.locator('.jr-group:not(.jr-base) .jr-token').filter({hasText:hero}).waitFor();
  await guestParty.getByRole('button',{name:tr('Закрыть','Close'),exact:true}).click();
  await tab(gm,'hexcrawl');
  await gm.locator('[data-party-widget]').click();
  const gmCargo=gm.locator('[data-vtt-roster]');
  await gm.locator('.jr-group:not(.jr-base) .jr-token').filter({hasText:hero}).waitFor();
  await gm.getByRole('dialog',{name:/^(Отряд|Party)$/}).getByRole('button',{name:/^(Закрыть|Close)$/}).click();
  await tab(gm,'characters');await gm.getByRole('button',{name:hero,exact:true}).click();await gm.locator('[data-section=pets]').click();
  const gmPets=gm.locator('.crow-pet-pane');
  await gmPets.getByRole('button',{name:/^(＋ Транспорт|＋ Vehicle)$/}).click();
  await gmPets.getByRole('combobox',{name:/^(Тип транспорта|Vehicle type)$/}).selectOption('vehicle:canoe');
  await gmPets.getByRole('button',{name:/^(Добавить|Add)$/}).click();await gmPets.locator('[data-crow-vehicle]').waitFor();
  await tab(gm,'hexcrawl');await gm.locator('[data-party-widget]').click();
  await gmCargo.locator('[data-carrier]').filter({hasText:/Каноэ|Canoe/}).waitFor().catch(async error=>{
    console.error('GM transport after creation',await gmCargo.innerText(),await gm.locator('html').getAttribute('lang'));throw error;
  });
  await gm.getByRole('dialog',{name:/^(Отряд|Party)$/}).getByRole('button',{name:/^(Закрыть|Close)$/}).click();
  const destinationHex='1,0';
  // This fixture starts at the village in the initial fragment. Its off-road
  // move west is unanchored, so the new guest fragment starts at local 0,0.
  // Check both the actual departure and the exact projected arrival, before
  // and after reload; an unchanged marker or a missing movement must fail.
  const guestPartyAt=(q,r)=>guest.waitForFunction(({x,y})=>[...document.querySelectorAll('#map [data-party]')].some(marker=>
    Number(marker.getAttribute('cx'))===x&&Number(marker.getAttribute('cy'))===y),toPixel(q,r));
  await guestPartyAt(2,0);
  await gm.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
  await gm.locator('[data-vtt-movement]').click();
  await gm.locator('[data-vtt-next-hex="'+destinationHex+'"]').waitFor({state:'attached'});
  const hex=gm.locator('polygon.hex[data-hex-key="'+destinationHex+'"]');
  const bounds=await hex.boundingBox();
  assert.ok(bounds,'travel target is present on the real map');
  await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await gm.locator('[data-vtt-confirm]:enabled').click();
  await gm.locator('[data-vtt-party="'+destinationHex+'"]').waitFor({state:'attached'});
  await guestPartyAt(0,0);
  await guest.reload();
  await tab(guest,'hexcrawl');
  await guestPartyAt(0,0);
  await guest.locator('[data-party-widget]').click();
  await guestParty.locator('.jr-group:not(.jr-base) .jr-token').filter({hasText:hero}).locator('.jr-member-travel').click();
  const travel=guest.locator('[data-vtt-roster] .vtt-roster-member').filter({hasText:hero});
  const vehicle=travel.locator('[data-roster-hero]');
  assert.equal(await guestParty.locator('.jr-group:not(.jr-base) .jr-token').filter({hasText:hero}).count(),1);
  assert.equal(await vehicle.inputValue(),'foot');
  assert.equal(await vehicle.locator('option:checked').innerText(),tr('Пешком','On foot'));
  assert.equal(await vehicle.locator('option[value=""]').count(),0);
  await capture(guest,tr('active-transport-ru.png','active-transport-en.png'));
  await guestParty.getByRole('button',{name:tr('Закрыть','Close'),exact:true}).click();
  await tab(guest,'characters');await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).click();await guest.locator('[data-section=home]').click();
  await homeTab.waitFor({state:'detached'});
  assert.notEqual(await sheet(guest).getAttribute('data-crow-store'),homeId);
  assert.equal(await sheet(guest).locator('[data-crow-stored-asset="'+id+'"]').count(),0);
  assert.equal(await sheet(guest).locator('[data-inventory-entry]').filter({hasText:'Spare cord'}).count(),0,'remote home contents remain unavailable after F5');
  // Single canonical picker: click the existing value, choose from the 36
  // entries, and verify the same character's unrelated stats survive reload.
  await tab(guest,'characters');
  const sameHero=guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true});
  await sameHero.click();
  await guest.locator('[data-section=about]').click();
  const backgrounds=guest.locator('[data-crow-rule-picker=background]');
  const traits=guest.locator('[data-crow-rule-picker=trait]');
  const benefits=guest.locator('[data-crow-rule-picker=benefit]');
  for(const [key,picker,count] of [['background',backgrounds,37],['trait',traits,37],['benefit',benefits,11]]){
    assert.equal(await picker.count(),1);
    assert.equal(await picker.locator('option').count(),count);
    assert.equal(await guest.locator('[data-crow-field="crow.'+key+'"]').isVisible(),false);
  }
  // Generated/selected rules, scalar values and expertise have one affordance.
  const expertise=guest.locator('.crow-expertise-reference').first();
  if(!await expertise.count())await guest.locator('[data-crow-rule-picker=skills]').selectOption({index:1});
  await expertise.waitFor();
  const styleOf=locator=>locator.evaluate(element=>{
    const css=getComputedStyle(element);
    return [css.fontFamily,css.fontSize,css.fontWeight,css.color,css.backgroundColor,css.textDecorationStyle];
  });
  const appearance=await styleOf(editValue(guest,'feature'));
  assert.deepEqual(await styleOf(backgrounds),appearance,'background chooser looks like the editable feature');
  assert.deepEqual(await styleOf(traits),appearance,'trait chooser looks like the same value control');
  assert.deepEqual(await styleOf(expertise),appearance,'specialization button uses the same value control');
  const health=await boxOf(guest,'maxStamina').inputValue(), previous=await backgrounds.inputValue();
  const next=previous==='crow-pt3-background-11'?'crow-pt3-background-12':'crow-pt3-background-11';
  const nextTrait=(await traits.inputValue())==='crow-pt3-starter-trait-11'?'crow-pt3-starter-trait-12':'crow-pt3-starter-trait-11';
  const nextBenefit=(await benefits.inputValue())==='caretaker'?'crafty':'caretaker';
  await tab(gm,'characters');
  await panel(gm).getByRole('button',{name:hero,exact:true}).click();
  await gm.locator('[data-section=about]').click();
  for(const [key,picker,choice] of [['background',backgrounds,next],['trait',traits,nextTrait],['benefit',benefits,nextBenefit]]){
    await picker.click();
    await picker.selectOption(choice);
    await gm.locator('[data-crow-rule-picker="'+key+'"] option:checked[value="'+choice+'"]').waitFor({state:'attached'});
  }
  await guest.reload();
  await tab(guest,'characters');
  await sameHero.click();
  await guest.locator('[data-section=about]').click();
  assert.equal(await backgrounds.inputValue(),next);
  assert.equal(await traits.inputValue(),nextTrait);
  assert.equal(await benefits.inputValue(),nextBenefit);
  assert.equal(await boxOf(guest,'maxStamina').inputValue(),health);
  console.log(`Crows ${tr('RU','EN')} 390/320: loaded inventory, forecast, map center, layout/visual viewport and rotation, one coordinate save and reconnect; one item/pet Home; confirmed route still On foot after reload`);
  await Promise.all([gmContext,playerContext,otherContext].map(context=>context.close()));
}
try {
  await run(false);
  await run(true);
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
