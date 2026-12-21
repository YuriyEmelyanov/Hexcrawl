import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true})
const context=await browser.newContext({hasTouch:true,viewport:{width:1363,height:936}})
await createVttLoopbackFixture().attach(context)
const p=await context.newPage()
p.on('pageerror',error=>console.error('Party page error:',error.message))
const D=p.locator('.jr-dialog'),w=p.locator('[data-party-widget]')
const btn=name=>D.getByRole('button',{name,exact:true}).click()
const fill=(n,v)=>D.locator('[name='+n+']').fill(String(v))
p.setDefaultTimeout(10500)
async function verifyPartyTabs(){
 // A full party must leave the entire tab row reachable after rotation.
 await p.locator('[data-vtt-tab="chat"]').click()
 for(const [width,height] of [[320,568],[568,320],[320,568]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  for(const button of await p.locator('.vtt-panel-header button').all()){
   if(!await button.isVisible())continue
   if(!await button.evaluate(el=>{
    const b=el.getBoundingClientRect()
    return [0.1,0.5,0.9].every(y=>el.contains(document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)))
   }))throw Error('Covered button '+await button.getAttribute('aria-label')+' at '+width)
  }
  const dice=p.locator('[data-vtt-dice-toggle]')
  await dice.tap()
  if(await dice.getAttribute('aria-expanded')!=='true')throw Error('Dice tap lost at '+width)
  await dice.tap()
  await p.locator('[data-vtt-tab="settings"]').tap()
  await p.locator('[data-vtt-tab="settings"][aria-selected="true"]').waitFor()
  await p.locator('[data-vtt-tab="chat"]').tap()
 }
 await p.setViewportSize({width:1363,height:936})
}
try{
 await p.goto(origin+'?lang=ru&trip=crossing')
 const val=async txt=>w.filter({hasText:txt}).waitFor()
 await val('Ива');console.log('started',await w.innerText());
 await val('Замедлены');await val('2 гекса/день')
 if((await w.innerText()).includes('База'))throw Error('Unexplained speed in widget')
 for(const [width,height] of [[320,568],[480,320],[568,320],[599,320],[640,320],[780,431],[844,390],[375,667],[390,844],[1363,936]]){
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
 await verifyPartyTabs()
 await w.click();
 await D.locator('.cr-info summary').click()
 await D.getByText(/Скорость .*Speed.* 3 → −1/).waitFor()
 await D.locator('.cr-info summary').click()
 await D.getByText('Быстро',{exact:false}).first().click();await val('3 гекса/день');await val('Замедлены')
 await D.getByText('Обычно',{exact:false}).first().click();await val('2 гекса/день')
 if(await D.locator('[data-members]').count())throw Error('Crows has duplicate membership navigation')
 await D.locator('.jr-group .jr-token').last().dragTo(D.locator('.jr-base'))
 await val('Верхом');await btn('Отменить');await val('Замедлены')
 await btn('Настроить переход');
 await btn('Базовая скорость +');await btn('Применить');await val('Вручную')
 await btn('Настроить переход');await btn('Базовая скорость · сброс');await btn('Применить');await val('Замедлены')
 await D.locator('.jr-row').filter({hasText:'Седой'}).click();
 await D.locator('.jr-destination').filter({hasText:'Ива'}).click();await val('5 гексов/день')
 await btn('Закрыть');await p.reload();await val('5 гексов/день')
 await p.locator('[data-vtt-tab=chat][aria-selected=true]').waitFor();
 await p.locator('[data-vtt-tab=hexcrawl]').click();
 await p.locator('[data-vtt-confirm]').click();await p.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});await val('Пройдено 1')

 await p.reload();await val('Пройдено 1');await val('осталось 4')
 await verifyPartyTabs()
 await w.click();await btn('Завершить день');await btn('Да, начать следующий день');await val('4 гекса/день')
 await btn('Закрыть');console.log('end',await p.locator('.vtt-map-widgets').innerText())
 await p.goto(origin+'?lang=ru&trip=caravan')
 const tally=w.locator('[data-tally] > span')
 await tally.first().filter({hasText:'11'}).waitFor()
 if((await w.boundingBox()).height>86)throw Error('Large party overflow')
 await w.click()
 if(await D.locator('.jr-token').count()!==11)throw Error('Party must open directly to all eleven heroes')
 if(await D.locator('[data-members]').count())throw Error('Crows has duplicate membership navigation')
 const filter=D.getByRole('searchbox')
 await filter.fill('ИВ')
 await D.getByLabel('Ива на базу').click()
 await val('Пешком')
 await D.getByLabel('Ива в отряд').click()
 await val('Замедлены')
 await btn('Закрыть')
 await p.setViewportSize({width:320,height:550})
 await p.locator('[data-vtt-tab="characters"]').click()
 const heroes=p.locator('[data-vtt-section="heroes"]')
 await heroes.getByRole('searchbox',{name:'Найти героя'}).fill('ИВ')
 await heroes.getByRole('button',{name:'Ива',exact:true}).click()
 await heroes.locator('.crow-speed-line .crow-game-number').getByText('3',{exact:true}).waitFor()
 await heroes.getByRole('button',{name:/Перейти к ране в слоте/}).waitFor()
 if(await heroes.getByRole('button',{name:'Мира',exact:true}).count())throw Error('Hero search did not filter the caravan')
 console.log('bridge OK')
}catch(e){console.log(e.message.slice(0,600),e.stack.split('\n').at(-1));process.exitCode=1}
finally{await browser.close();await server.close()}
