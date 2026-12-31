import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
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
  await p.locator('.workspace-panel-grip').press('End')
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  for(const button of await p.locator('.vtt-panel-header button').all()){
   if(!await button.isVisible())continue
   if(!await button.evaluate(el=>{
    const b=el.getBoundingClientRect()
    return [0.1,0.5,0.9].every(y=>el.contains(document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)))
   }))throw Error('Covered button '+await button.getAttribute('aria-label')+' at '+width+' '+JSON.stringify(await button.evaluate(el=>{const b=el.getBoundingClientRect();return {rect:b.toJSON(),hits:[0.1,0.5,0.9].map(y=>{const h=document.elementFromPoint(b.x+b.width/2,b.y+y*b.height);return {tag:h?.tagName,cls:h?.getAttribute('class'),rect:h?.getBoundingClientRect().toJSON()}})}})))
  }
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
 const cycle=p.locator('[data-vtt-village-cycle]');await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 if(await cycle.getAttribute('data-vtt-cycle-due')!=='false')throw Error('Fresh demo must start village cycle on its declared calendar date');
 if((await w.innerText()).includes('База'))throw Error('Unexplained speed in widget')
 for(const [width,height] of [[320,568],[480,320],[568,320],[599,320],[640,320],[780,431],[844,390],[375,667],[390,844],[1363,936]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const widget=p.locator('.jr-crows-widget');const bounds=await widget.boundingBox()
  const date=await p.locator('.vtt-map-widgets .vtt-calendar-widget').first().boundingBox()
  if((width>900?bounds.width<=date.width:Math.abs(bounds.width-date.width)>1)||bounds.height>125||bounds.height<44)throw Error('Party size '+JSON.stringify(bounds))
  if(!await widget.evaluate(n=>n.scrollWidth===n.clientWidth))throw Error('Party overflow '+width+' '+await widget.evaluate(n=>JSON.stringify({scroll:n.scrollWidth,client:n.clientWidth,children:[...n.children].map(c=>({class:c.className,rect:c.getBoundingClientRect().toJSON()}))})))
  if(await widget.locator('[data-lane=party] img').count()!==4||await widget.locator('[data-lane=gear] svg').count()!==3)throw Error('Missing party markers')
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
 await w.click();await D.getByText('Обычно',{exact:false}).first().click();await val('2 гекса/день');await w.click()
 if(await D.locator('[data-members]').count())throw Error('Crows has duplicate membership navigation')
 const lastHero=await D.locator('.jr-group .jr-token').last().locator('button').first().innerText();await leavePartyHero(D,lastHero.trim())
 await val('Верхом');if(await D.getByRole('button',{name:'Отменить',exact:true}).count())throw Error('Redundant membership undo');await joinPartyHero(D,lastHero.trim());await val('Замедлены')
 await btn('Настроить переход');
 await btn('Базовая скорость +');await btn('Применить');await val('Вручную')
 await btn('Настроить переход');await btn('Базовая скорость · сброс');await btn('Применить');await val('Замедлены')
 // Stored legacy mounts are not remotely selectable in the party. Use a typed
 // riding horse managed in the character sheet and assigned in current transport.
 if(await D.locator('.jr-caches').count())throw Error('Stashes leaked into the party');
 await btn('Закрыть');
 // Three old pooled horses remain usable after assigning the first typed mount.
 for(const [hero,name] of [['Ива','Седой новый']]){
  await p.locator('[data-vtt-tab=characters]').click();await p.getByRole('button',{name:hero,exact:true}).click();await p.locator('[data-section=pets]').click();const pet=p.locator('.crow-pet-pane');await pet.getByRole('button',{name:'＋ Питомец'}).click();await pet.getByRole('combobox',{name:'Вид питомца'}).selectOption('riding-horse');await pet.getByRole('textbox',{name:'Имя питомца'}).fill(name);await pet.getByRole('button',{name:'Добавить',exact:true}).click();await pet.locator('[data-crow-pet]').filter({hasText:name}).waitFor();await p.locator('[data-vtt-tab=hexcrawl]').click();await w.click();await D.locator('.jr-member-travel').and(p.getByRole('button',{name:new RegExp('^'+hero+' · ')})).click();await D.locator('[data-vtt-roster]').getByRole('combobox',{name:hero,exact:true}).selectOption({label:'Верхом · '+name});await D.locator('[data-carrier]').filter({has:p.getByText(name,{exact:true})}).locator('.jr-carrier-riders').getByText(hero,{exact:true}).waitFor();if(hero!=='Ива')await btn('Закрыть');
 }await val('5 гексов/день')
 await btn('Закрыть');await p.reload();await val('5 гексов/день')
 await p.locator('[data-vtt-tab=hexcrawl]').click();await p.locator('[data-hexcrawl-local-tab=movement]').click();
 await p.locator('[data-vtt-confirm]').click();await p.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});await val('Пройдено 1')

 await p.reload();await val('Пройдено 1');await val('осталось 4')
 await verifyPartyTabs()
 await p.locator('[data-vtt-tab=hexcrawl]').click();const day=p.locator('[data-crows-day-workspace]');await p.locator('[data-hexcrawl-local-tab=camp]').click();await day.getByRole('button',{name:'Только следующий день без отдыха',exact:true}).click();await day.getByRole('button',{name:'Подтвердить следующий день',exact:true}).click();await val('4 гекса/день')
 console.log('end',await p.locator('.vtt-map-widgets').innerText())
 await p.goto(origin+'?lang=ru&trip=caravan')
 const widget=p.locator('.jr-crows-widget')
 await widget.locator('.jr-role-overflow').filter({hasText:'+8'}).waitFor()
 if((await widget.boundingBox()).height>125)throw Error('Large party overflow')
 await w.click()
 if(await D.locator('.jr-token').count()!==11)throw Error('Party must open directly to all eleven heroes')
 if(await D.locator('[data-members]').count())throw Error('Crows has duplicate membership navigation')
 // The expanded Crows roster now keeps every hero visible in an adaptive grid.
 if(await D.getByRole('searchbox').count())throw Error('Expanded roster must not require a separate filter')
 if(!await D.evaluate(el=>el.scrollWidth<=el.clientWidth+1))throw Error('Eleven-hero roster overflows horizontally')
 const cards=await D.locator('.jr-crows-group:not(.jr-base) .jr-token').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()))
 if(cards.length!==11||cards.some(r=>r.width<72)||new Set(cards.map(r=>Math.round(r.x))).size<6)throw Error('Large roster is not an adaptive grid')
 await activePartyHero(D,'Ива').waitFor({state:'visible'})
 await leavePartyHero(D,'Ива')
 await val('Пешком')
 await joinPartyHero(D,'Ива')
 await val('Замедлены')
 if(await D.locator('.jr-crows-group:not(.jr-base) .jr-token').count()!==11)throw Error('Party roster did not restore all eleven heroes')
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
}catch(e){console.log(e.message.slice(0,600),e.stack.split('\n').at(-1));console.log('WIDGET',await w.innerText().catch(()=>''));console.log('PARTY',await D.innerText().catch(()=>''));process.exitCode=1}
finally{await browser.close();await server.close()}
