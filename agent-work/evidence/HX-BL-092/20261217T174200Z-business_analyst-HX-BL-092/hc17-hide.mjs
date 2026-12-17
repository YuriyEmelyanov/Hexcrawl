import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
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
 const settings=p.locator('#vtt-tab-settings')
 const toggle=p.locator('.journey-settings input').first(),limit=p.locator('.journey-settings input').last()
 await settings.click()
 const original=await limit.isChecked()
 await toggle.click()
 await w.waitFor({state:'hidden'})
 await p.locator('#vtt-tab-hexcrawl').click()
 const confirm=p.locator('[data-vtt-confirm]')
 console.log('before move',await confirm.locator('..').innerText(),original)
 await confirm.click()
 await p.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'})
 await p.reload()
 await settings.click()
 await toggle.waitFor()
 console.log('after reload',await toggle.isChecked(),await limit.isChecked())
 if(await toggle.isChecked()||await limit.isChecked()!==original)throw Error('preferences changed')
 await toggle.click()
 await val('Пройдено 1');await val('осталось 4')
 console.log('restored',await w.innerText())
} finally {await browser.close();await server.close()}
