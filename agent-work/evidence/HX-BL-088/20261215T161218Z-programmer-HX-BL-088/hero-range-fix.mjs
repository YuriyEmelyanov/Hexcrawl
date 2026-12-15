import assert from 'node:assert/strict';
import {begin} from './hero-fixture.mjs';
import {regionFixture} from '../hx1500-555/test/helpers/region-fixture.mjs';
import {chooseVttStart} from '../hx1500-555/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hx1500-555/test/browser/vtt-movement.mjs';
const args=process.argv.slice(2),before=args.includes('--before'),ru=!args.includes('--en'),lang=ru?'ru':'en';
const t=(ruText,enText)=>ru?ruText:enText;
const dir=new URL('.',import.meta.url).pathname;
const {master:m,nextPage,close}=await begin({width:980,height:850,lang,source:before?'hero-dist':'hero-fix-dist'});
const tab=(page,key)=>page.locator(`[data-vtt-tab="${key}"]`).click();
const button=(page,r,e)=>page.getByRole('button',{name:t(r,e),exact:true});
const shape=m.locator('[data-vtt-party]');
const dayEdit=m.locator('[data-party-manual-range]');
const dialog=m.locator('.jr-dialog');
const apply=()=>button(dialog,'Применить','Apply').click();
const increase=()=>button(dialog,'Гексов на день +','Hexes today +').click();
const shot=name=>m.screenshot({path:dir+'hero-range-'+(before?'before':'after')+'-'+lang+'-'+name+'.jpg'});
try {
  const map=regionFixture();map.ui.crowsEnabled=true;map.ui.selectedHex={q:1,r:0};
  await m.locator('.controls--transfer > button:not([disabled])').waitFor();
  await m.locator('input[type=file]').first().setInputFiles({name:'route-fix.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
  await m.locator('[data-selected-hex="1,0"]').waitFor({state:'attached'});
  await button(m,'Гекскроул','Hexcrawl').click();await chooseVttStart(m);await tab(m,'characters');
  const panel=m.locator('[data-vtt-section=heroes]');
  await button(panel,'Внести с листа','Enter from sheet').click();
  await panel.locator('form input').first().fill('Mira');
  const typed=m.getByRole('button',{name:t('К полю скорости','Go to speed field'),exact:true});
  if(!before){
    await typed.click();const speed=panel.getByLabel(t('Скорость','Speed'),{exact:true});
    assert(await speed.evaluate(e=>document.activeElement===e));assert.equal(await speed.inputValue(),'');
    await panel.getByLabel(t('Деревня','Village'),{exact:true}).fill('Старая записка');
    const village=panel.getByLabel(t('Деревня на карте','Village on the map'));
    await village.selectOption({index:1});
    assert.equal(await panel.getByLabel(t('Запись из листа','Written note'),{exact:true}).inputValue(),'Старая записка');
    await panel.getByLabel(t('Запись из листа','Written note'),{exact:true}).fill('');
    await village.selectOption({index:0});
    assert(await panel.getByLabel(t('Деревня','Village'),{exact:true}).isVisible());
    await village.selectOption({index:1});
    assert(!(await panel.getByLabel(t('Запись из листа','Written note'),{exact:true}).isVisible()));
    await shot('sheet');
  } else await panel.getByText(/^Лист Crows|^Crows sheet/).click();
  await panel.getByLabel(t('Разум','Mind'),{exact:true}).fill('3');
  await panel.getByRole('button',{name:t('Сохранить героя','Save hero'),exact:true}).click();
  await tab(m,'settings');
  const limit=m.getByRole('checkbox',{name:t('Дневной лимит и календарь','Daily limit and calendar'),exact:true});
  if (!(await limit.isChecked())) await limit.click();
  await m.waitForFunction(()=>[...document.querySelectorAll(".journey-settings input[type=checkbox]")].at(-1)?.checked);
  const inv=new URL(await m.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  inv.searchParams.set('lang',lang);
  const guest=await nextPage({width:320,height:680},true);await guest.goto(inv.href);await tab(guest,'hexcrawl');
  await tab(m,'hexcrawl');await clickVttNeighbor(m,0);
  const confirm=m.locator('[data-vtt-confirm]');await dayEdit.waitFor();assert(await confirm.isDisabled());
  await dayEdit.click();await increase();
  for(const [width,height] of [[320,680],[390,844]]){
    await m.setViewportSize({width,height});
    const measure=await dialog.locator('.cr-line > span').evaluate(e=>({label:e.textContent,h:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight),textWidth:e.getBoundingClientRect().width,scroll:e.closest('dialog').scrollWidth,dialog:e.closest('dialog').clientWidth}));
    console.log('draft 1',lang,width,measure);
    if(!before)assert(measure.h<=19&&measure.scroll<=measure.dialog+1,JSON.stringify(measure));
    await shot('320or390-'+width);
  }
  if(!before){
    await increase();
    const two=await dialog.locator('.cr-line > span').evaluate(e=>({label:e.textContent,height:e.getBoundingClientRect().height}));
    assert(two.label.startsWith('10 ')&&two.height<=19,JSON.stringify(two));
    console.log('draft 2',lang,two);
  }
  await button(dialog,'Назад','Back').click();await dialog.waitFor({state:'hidden'});
  assert(await dayEdit.evaluate(e=>document.activeElement===e));assert(await confirm.isDisabled());
  await dayEdit.click();assert.equal((await dialog.locator('.cr-dial b').textContent()).trim(),'—');
  if(!before){
    await increase();await m.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    assert(await dayEdit.evaluate(e=>document.activeElement===e));
    await dayEdit.click();assert.equal((await dialog.locator('.cr-dial b').textContent()).trim(),'—');
  }
  await increase();await button(dialog,'Гексов на день −','Hexes today −').click();await apply();
  await dialog.waitFor({state:'hidden'});assert(await confirm.isDisabled());
  assert.equal(await shape.getAttribute('data-vtt-party'),'1,0');
  if(before){assert.equal(await dayEdit.count(),0);await shot('zero');console.log('Previous build has no direct correction after zero');process.exitCode=0;} else {
  await dayEdit.waitFor();assert.equal((await dayEdit.textContent()).trim(),t('Изменить дневной лимит','Change daily limit'));
  assert(await dayEdit.evaluate(e=>document.activeElement===e));await shot('zero');
  assert.equal(await guest.locator('[data-party-manual-range]').count(),0);
  await dayEdit.click();assert.equal((await dialog.locator('.cr-dial b').textContent()).trim(),'0');
  await increase();await apply();await dialog.waitFor({state:'hidden'});await confirm.waitFor();
  assert(await confirm.isEnabled());assert(await confirm.evaluate(e=>document.activeElement===e));await shot('confirm');
  await confirm.click();await m.waitForFunction(()=>document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')==='2,0');
  await guest.waitForFunction(()=>document.querySelector('#position')?.value==='2,0');
  console.log('PASS unknown open, draft cancellation, zero remains, correction and focus from route, 1 moves both views, village field and speed shortcut');
}} finally {await close()}
