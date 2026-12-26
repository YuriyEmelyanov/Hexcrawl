import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {chooseVttStart,openVttNewGameControl,clickVttNewGame} from './vtt-start.mjs';

for(const {lang,viewport} of [{lang:'ru',viewport:{width:1363,height:936}},{lang:'en',viewport:{width:390,height:844}}]){
  const {gm,guests:[guest],errors,close}=await freshR4({lang,gmViewport:viewport,guestCount:1});
  const section=gm.locator('[data-vtt-section=game-management]');
  const newGame=gm.locator('[data-vtt-new-game]');
  const invite=gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
  const party=gm.locator('[data-vtt-party]');
  try{
    const pos=await party.getAttribute('data-vtt-party');
    assert.ok(pos);
    assert.equal(await newGame.count(),0,'no map shortcut');
    await tab(gm,'settings');
    const oldInvite=await invite.getAttribute('href');assert.ok(oldInvite);
    await section.waitFor();
    assert.equal(await section.getAttribute('open'),null,'game management is collapsed by default');
    assert.equal(await newGame.isVisible(),false);
    await tab(guest,'settings');
    assert.equal(await guest.locator('[data-vtt-new-game],[data-vtt-section=game-management]').count(),0,'guests have no game management');
    await clickVttNewGame(gm,{accept:false});
    assert.equal(await invite.getAttribute('href'),oldInvite,'cancel preserves invitation');
    assert.equal(await party.getAttribute('data-vtt-party'),pos,'cancel preserves party position');
    await tab(gm,'hexcrawl');assert.equal(await newGame.count(),0);
    await tab(gm,'settings');await section.waitFor();assert.equal(await section.getAttribute('open'),null,'leaving Settings resets disclosure');
    // Test editor path too on mobile, while desktop starts from an active game.
    if(lang==='en'){
      await gm.locator('[data-vtt-map-edit]').click();await gm.locator('[data-vtt-map-edit]').waitFor({state:'detached'});
      await tab(gm,'hexcrawl');assert.equal(await newGame.count(),0);
      await openVttNewGameControl(gm);
    }
    await clickVttNewGame(gm);
    await gm.locator('[data-vtt-start]').waitFor();
    await tab(gm,'settings');await gm.locator('[data-vtt-tab=settings][aria-selected=true]').waitFor();await invite.waitFor();await gm.waitForFunction(old=>[...document.querySelectorAll('a.vtt-game-controls__invite')].some(a=>a.getAttribute('href')!==old),oldInvite);
    assert.notEqual(await invite.getAttribute('href'),oldInvite,'confirm creates separate independent room');
    assert.equal(await party.count(),0,'new game has no placed party');
    await guest.waitForFunction(k=>(document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value)===k,pos);
    await chooseVttStart(gm);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${lang} ${viewport.width}: hidden shortcut, collapsed Settings action, Cancel leaves room untouched, confirm creates independent room, old guest unchanged`);
  }finally{await close();}
}
