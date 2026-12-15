import {chromium} from '/tmp/hx1059-camp/node_modules/playwright/index.mjs';
import {preview} from '/tmp/hx1059-camp/node_modules/vite/dist/node/index.js';
import {createVttLoopbackFixture} from '/tmp/hx1059-camp/test/browser/vtt-loopback-fixture.mjs';

const output='/tmp/hx1059-camp-concept';
const server=await preview({build:{outDir:'/tmp/hx1059-camp-dist2'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true});
const fixture=createVttLoopbackFixture();
const modes=[{width:1363,height:936,trip:'crossing'},{width:320,height:640,trip:'caravan'}];
try {
 for (const {width,height,trip} of modes) {
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<500});
  await fixture.attach(context);
  const page=await context.newPage();
  await page.goto(server.resolvedUrls.local[0]+'?lang=ru&trip='+trip);
  const panel=page.locator('.camp-rest-dialog');
  await page.locator('.camp-rest-open').click();
  await panel.getByRole('button',{name:'Подтвердить отдых'}).waitFor();
  const before=await panel.boundingBox();
  await panel.evaluate(dialog=>{
    const body=dialog.querySelector('.jr-body').cloneNode(false);
    const header=dialog.querySelector('header').cloneNode(true);
    header.querySelector('h3').textContent='Встреча во время отдыха';
    document.querySelector('.camp-rest-open').textContent='Отдых · пауза';
    const time=document.querySelector('.vtt-calendar-hour');
    if(time)time.textContent='11 pm';
    const event=document.createElement('p');
    event.textContent='23:00 · прошло 2 из 6 ч. Отряд услышал шаги на мосту.';
    const footer=dialog.querySelector('footer').cloneNode(false);
    for (const [label,style] of [['Продолжить отдых',''],['Прервать отдых','secondary']]) {
      const button=document.createElement('button');
      button.type='button';button.className=style;button.textContent=label;
      footer.append(button);
    }
    body.append(header,event,footer);
    dialog.replaceChildren(body);
  });
  const after=await panel.boundingBox();
  const fits=await panel.evaluate(el=>el.scrollWidth===el.clientWidth);
  console.log(JSON.stringify({width,height,trip,before,after,hasNoHorizontalOverflow:fits}));
  if(!fits)throw Error('Horizontal overflow');
  await page.screenshot({path:output+'/pause-'+width+'.jpg',quality:80});
  await context.close();
 }
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
