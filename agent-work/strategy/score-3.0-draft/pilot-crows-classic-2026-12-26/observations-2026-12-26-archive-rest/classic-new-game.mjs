import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab} from './.model3-classic-fixture.mjs';
import {chooseVttStart,openVttNewGameControl,clickVttNewGame} from './vtt-start.mjs';

const waitGuestPosition=(guest,pos,timeout=18000)=>guest.waitForFunction(k=>document.querySelector('#position')?.value===k,pos,{timeout});
const waitGuestOffline=(guest)=>guest.waitForFunction(()=>document.querySelector('#position')?.value==='—'&&document.querySelector('#movement')?.disabled===true&&document.querySelector('[data-party]')===null&&document.querySelector('#map [data-cell]')===null,undefined,{timeout:35000});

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
    const oldGuestUrl=guest.url();
    await waitGuestPosition(guest,pos);
    const files=gm.locator('[data-vtt-game-files]');
    const [download]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
    const originalBackup=await readFile(await download.path());
    const originalMaster=JSON.parse(originalBackup.toString()).vttMaster;
    await section.waitFor();
    assert.equal(await section.getAttribute('open'),null,'game management is collapsed by default');
    assert.equal(await newGame.isVisible(),false);
    await tab(guest,'settings');
    assert.equal(await guest.locator('[data-vtt-new-game],[data-vtt-section=game-management]').count(),0,'guests have no game management');
    await clickVttNewGame(gm,{accept:false});
    assert.equal(await invite.getAttribute('href'),oldInvite,'cancel preserves invitation');
    assert.equal(await party.getAttribute('data-vtt-party'),pos,'cancel preserves party position');
    await waitGuestPosition(guest,pos);
    assert.equal(guest.url(),oldGuestUrl,'cancel retains old guest invitation');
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
    // The active GM hosts B, not A. Wait for actual peer closure rather
    // than accepting a stale last position before asynchronous disconnection.
    await waitGuestOffline(guest);
    assert.equal(guest.url(),oldGuestUrl);
    const otherPos=pos==='0,0'?'1,0':'0,0';
    await gm.locator(`polygon.hex[data-hex-key="${otherPos}"]`).click();
    await chooseVttStart(gm);
    assert.equal(await party.getAttribute('data-vtt-party'),otherPos);
    await waitGuestOffline(guest);
    assert.equal(guest.url(),oldGuestUrl,'old guest does not attach to placed B');
    await tab(gm,'settings');
    const [otherDownload]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
    const other=JSON.parse(await readFile(await otherDownload.path(),'utf8')).vttMaster;
    assert.notEqual(other.masterKey,originalMaster.masterKey);
    const [chooser]=await Promise.all([gm.waitForEvent('filechooser'),files.getByRole('button',{name:/^(Загрузить JSON|Load JSON)$/}).click()]);
    await chooser.setFiles({name:'original-game.json',mimeType:'application/json',buffer:originalBackup});
    await party.and(gm.locator(`[data-vtt-party="${pos}"]`)).waitFor();
    await waitGuestPosition(guest,pos,35000);
    assert.equal(guest.url(),oldGuestUrl,'old guest automatically reconnects to A');
    await tab(gm,'settings');
    assert.equal(await invite.getAttribute('href'),oldInvite);
    const [restoredDownload]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
    const restored=JSON.parse(await readFile(await restoredDownload.path(),'utf8')).vttMaster;
    assert.equal(restored.masterKey,originalMaster.masterKey);
    assert.deepEqual(restored.snapshot.position,originalMaster.snapshot.position);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${lang} ${viewport.width}: hidden shortcut, collapsed Settings action, Cancel leaves room untouched, confirm creates independent room, old guest offline while B active, automatically rejoins A with same invitation and restored backup`);
  }finally{await close();}
}
