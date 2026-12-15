import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true})
const context=await browser.newContext({viewport:{width:1363,height:936}})
await createVttLoopbackFixture().attach(context)
const p=await context.newPage()
const D=p.locator('.jr-dialog'),w=p.locator('[data-party-widget]')
const btn=name=>D.getByRole('button',{name,exact:true}).click()
const fill=(n,v)=>D.locator('[name='+n+']').fill(String(v))
p.setDefaultTimeout(10500)
try{
 await p.goto(origin+'?lang=ru&trip=crossing')
 const val=async txt=>w.filter({hasText:txt}).waitFor()
 await val('Ива');console.log('started',await w.innerText());
 await val('Замедлены');await val('2 гекса/день')
 if((await w.innerText()).includes('База'))throw Error('Unexplained speed in widget')
 for(const [width,height] of [[320,568],[844,390],[375,667],[390,844],[1363,936]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const bounds=await w.boundingBox()
  const date=await p.locator('.vtt-map-widgets .vtt-calendar-widget').first().boundingBox()
  if(bounds.width!==date.width||bounds.height>86||bounds.height<44)throw Error('Party size '+JSON.stringify(bounds))
  if(!await w.evaluate(n=>n.scrollWidth===n.clientWidth))throw Error('Party overflow')
  if(await w.locator('[data-lane=party] svg').count()!==4||await w.locator('[data-lane=gear] svg').count()!==3)throw Error('Missing party markers')
  if(width<=900){
   const marker=await p.locator('[data-vtt-party]').first().boundingBox()
   const tabs=await p.locator('.vtt-panel-header').first().boundingBox()
   if(marker.y+marker.height>tabs.y)throw Error('Marker under panel '+JSON.stringify([width,marker,tabs]))
  }
 }
 await w.click();
 await D.locator('.cr-info summary').click()
 await D.getByText(/Скорость .*Speed.* 3 → −1/).waitFor()
 await D.locator('.cr-info summary').click()
 await D.getByText('Быстро',{exact:false}).first().click();await val('3 гекса/день');await val('Замедлены')
 await D.getByText('Обычно',{exact:false}).first().click();await val('2 гекса/день')
 await D.locator('[data-members]').click()
 await D.locator('.jr-group .jr-token').last().dragTo(D.locator('.jr-base'))
 await val('Верхом');await btn('Отменить');await val('Замедлены');await btn('Назад')
 await btn('Настроить переход');
 await btn('Базовая скорость +');await btn('Применить');await val('Вручную')
 await btn('Настроить переход');await btn('Базовая скорость · сброс');await btn('Применить');await val('Замедлены')
 await D.locator('.jr-row').filter({hasText:'Седой'}).click();
 await D.locator('.jr-destination').filter({hasText:'Ива'}).click();await val('5 гексов/день')
 await btn('Закрыть');await p.reload();await val('5 гексов/день')
 await p.locator('[data-vtt-confirm]').click();await p.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});await val('Пройдено 1')

 await p.reload();await val('Пройдено 1');await val('осталось 4')
 await w.click();await btn('Завершить день');await btn('Да, начать следующий день');await val('4 гекса/день')
 await btn('Закрыть');console.log('end',await p.locator('.vtt-map-widgets').innerText())
 await p.goto(origin+'?lang=ru&trip=caravan')
 const tally=w.locator('[data-tally] > span')
 await tally.first().filter({hasText:'11'}).waitFor()
 if((await w.boundingBox()).height>86)throw Error('Large party overflow')
 await w.click()
 if(await D.locator('.jr-token').count())throw Error('Roster leaked into overview')
 await D.locator('[data-members]').click()
 const filter=D.getByRole('searchbox')
 await filter.fill('ИВ')
 await D.getByLabel('Ива на базу').click()
 await val('Пешком')
 await D.getByLabel('Ива в путь').click()
 await val('Замедлены')
 await btn('Закрыть')
 console.log('bridge OK')

 await p.setViewportSize({width:320,height:640})
 const camp = p.getByRole('dialog',{name:'Отдых',exact:true})
 const date = p.locator('.vtt-map-widgets [data-vtt-calendar]')
 const before = await date.innerText()
 const position = await p.locator('[data-vtt-party]').getAttribute('data-vtt-party')
 await p.locator('.camp-rest-open').press('Enter')
 const confirm = camp.getByRole('button',{name:'Подтвердить отдых',exact:true})
 await confirm.waitFor()
 assert.equal(await confirm.isDisabled(),true)
 assert.equal(await date.innerText(),before)
 await camp.getByLabel('Отключить броски этой стоянки',{exact:true}).check()
 if(process.env.CAMP_EVIDENCE){
  await mkdir(process.env.CAMP_EVIDENCE,{recursive:true})
  await p.screenshot({path:process.env.CAMP_EVIDENCE+'/proposal-320.jpg',quality:80})
 }
 await confirm.press('Enter')
 await camp.getByText('Отдых завершён',{exact:false}).waitFor()
 assert.notEqual(await date.innerText(),before)
 assert.equal(await p.locator('[data-vtt-party]').getAttribute('data-vtt-party'),position)
 await camp.getByRole('button',{name:'К карте',exact:true}).click()
 await p.locator('[role=tab][data-vtt-tab="chat"]').click()
 const rows = p.locator('.vtt-chat > ol > li').filter({hasText:/Отдых (начат|завершён)/})
 await rows.nth(1).waitFor()
 assert.equal(await rows.count(),2)
 assert.match(await rows.nth(0).innerText(),/Отдых начат/)
 assert.match(await rows.nth(1).innerText(),/Отдых завершён/)
 if(process.env.CAMP_EVIDENCE)await p.screenshot({path:process.env.CAMP_EVIDENCE+'/chat-320.jpg',quality:80})
 await p.reload()
 await w.waitFor()
 await p.locator('[role=tab][data-vtt-tab="chat"]').click()
 await rows.nth(1).waitFor()
 assert.equal(await rows.count(),2)
 console.log('Camp on a real map: no clock change before GM confirmation, one 6 h advance and two chat phases survive reload.')
}catch(e){console.log(e.message.slice(0,600),e.stack.split('\n').at(-1));process.exitCode=1}
finally{await browser.close();await server.close()}
