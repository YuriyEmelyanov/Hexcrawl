import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const {attach, published} = createVttLoopbackFixture();
const simulateRtc = process.env.VTT_REAL_RTC !== '1';

const invite = '0123456789abcdefghijkL';
const masterKey = '12345678901234567890123456789012';
const vite = await createServer({configFile:false, server:{host:'127.0.0.1', port:0}});
let browser;
try {
  await vite.listen();
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port;
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args:['--allow-loopback-in-peer-connection', '--disable-features=WebRtcHideLocalIpsWithMdns']});
  async function createPage() {
    const context = await browser.newContext();
    await attach(context, {simulateRtc});
    const page = await context.newPage();
    await page.route(origin + '/vtt-transport-test', route => route.fulfill({contentType:'text/html', body:'<!doctype html><title>WebRTC test</title>'}));
    await page.goto(origin + '/vtt-transport-test');
    return page;
  }
  const [master, player] = await Promise.all([createPage(), createPage()]);
  const publicKey = await master.evaluate(async ({invite, masterKey}) => {
    const {VttP2pHost, vttHostPublicKey} = await import('/src/vttPeerTransport.ts');
    const host = new VttP2pHost();
    window.hexcrawlTestHost = host;
    const handler = async request => {
      const view = new URL(request.url).searchParams.get('view');
      if (view === 'player') return new Response(null, {status:304});
      if(view==='battle-scene-asset'){
        const asset=new URL(request.url).searchParams.get('asset');
        if(asset!=='00000000-0000-4000-8000-000000000081')return new Response(null,{status:404});
        const bytes=Uint8Array.from({length:6*1024*1024},(_,i)=>i%251);
        return new Response(bytes,{headers:{'content-type':'image/png'}});
      }
      if(view==='battle-scene')return Response.json({hero:request.headers.get('x-vtt-hero-access'),body:await request.json()});
      if (view === 'heroes') return Response.json({method:request.method, url:new URL(request.url).pathname,
        bearer:request.headers.get('authorization'), invitation:request.headers.get('x-preview-room'),
        hero:request.headers.get('x-vtt-hero-access'), request:await request.json()});
      const snapshot = 'Гекс 🎲\n'.repeat(460000);
      return new Response(snapshot, {headers:{'content-type':'application/x-ndjson'}});
    };
    window.hexcrawlListen = () => host.listen(invite, masterKey, handler);
    window.hexcrawlListen();
    return vttHostPublicKey(masterKey);
  }, {invite, masterKey});
  await player.evaluate(async ({invite, publicKey}) => {
    const {VttP2pGuest} = await import('/src/vttPeerTransport.ts');
    const guest = new VttP2pGuest(invite, publicKey);
    window.hexcrawlPeerRequest = (path, options) => guest.request(new Request(location.origin + path, options));
  }, {invite, publicKey});
  const [snapshot, action, disallowed, notModified] = await player.evaluate(async () => {
    const request = window.hexcrawlPeerRequest;
    return Promise.all([
      request('/state').then(async response => {
        const body = await response.text();
        return {contentType:response.headers.get('content-type'), length:body.length,
          exact:body === 'Гекс 🎲\n'.repeat(460000)};
      }),
      request('/state?view=heroes', {method:'POST', headers:{authorization:'Bearer should-not-arrive',
        'x-preview-room':'/play/fake-invitation', 'x-vtt-hero-access':'a'.repeat(64)},
      body:JSON.stringify({name:'Дозорный', note:'🎲'.repeat(8500)})}).then(response => response.json()),
      request('/open').then(response => response.status),
      request('/state?view=player').then(response => response.status)
    ]);
  });
  assert.deepEqual(snapshot, {contentType:'application/x-ndjson', length:3680000, exact:true});
  assert.equal(action.method, 'POST');
  assert.equal(action.url, '/state');
  assert.equal(action.bearer, null);
  assert.equal(action.invitation, '/play/' + invite);
  assert.equal(action.hero, 'a'.repeat(64));
  assert.deepEqual(action.request, {name:'Дозорный', note:'🎲'.repeat(8500)});
  assert.equal(disallowed, 405);
  assert.equal(notModified, 304);
  const mapTransfer=await player.evaluate(async()=>{
    const request=window.hexcrawlPeerRequest;
    const asset=await request('/state?view=battle-scene-asset&asset=00000000-0000-4000-8000-000000000081');
    const data=new Uint8Array(await asset.arrayBuffer());
    const mark=await request('/state?view=battle-scene',{method:'POST',
      headers:{'x-vtt-hero-access':'a'.repeat(64)},body:JSON.stringify({kind:'battle-mark-add',mark:{kind:'text',x:10,y:11,text:'Here'}})});
    const invalid=await request('/state?view=battle-scene-asset&asset=invalid');
    const forbidden=await request('/state?view=battle-scene-upload',{method:'POST',body:'{}'});
    return {image:asset.headers.get('content-type'),exact:data.length===6*1024*1024&&data.every((v,i)=>v===i%251),
      mark:await mark.json(),invalid:invalid.status,forbidden:forbidden.status};
  });
  assert.deepEqual(mapTransfer,{image:'image/png',exact:true,mark:{hero:'a'.repeat(64),body:{kind:'battle-mark-add',mark:{kind:'text',x:10,y:11,text:'Here'}}},invalid:405,forbidden:405});
  assert.ok(published.some(event => event.pubkey === publicKey));
  assert.ok(published.some(event => event.pubkey !== publicKey));
  assert.ok(published.every(event => !JSON.stringify(event).includes(invite) && !event.content.includes('a=fingerprint:')));

  await master.evaluate(invite => window.hexcrawlTestHost.unlisten(invite), invite);
  await master.evaluate(() => window.hexcrawlListen());
  const reconnected = await player.evaluate(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return (await window.hexcrawlPeerRequest('/state?view=player')).status; } catch {}
    }
    return null;
  });
  assert.equal(reconnected, 304);
  await master.evaluate(invite => window.hexcrawlTestHost.unlisten(invite, true), invite);
  const revoked = await player.evaluate(async () => {
    try {
      const response = await window.hexcrawlPeerRequest('/state?view=player');
      return {status:response.status, body:await response.json()};
    } catch { return null; }
  });
  assert.deepEqual(revoked, {status:404, body:{error:'Room unavailable', revoked:true}});
  console.log(`VTT transport (${simulateRtc ? 'simulated' : 'native'} data channel): encrypted signaling, streamed >4 MB, guest-only dispatch, reconnect and invitation revocation`);
} finally {
  await browser?.close();
  await vite.close();
}
