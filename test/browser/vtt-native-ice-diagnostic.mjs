// Optional environment diagnostic: no HexCrawl, STUN, Nostr, or mocked RTC.
// Tests local native ICE and data-channel echo; it is NOT a cross-network proof.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const srv=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><title>Native ICE diagnostic</title>')});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
try {
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+srv.address().port);
 const result=await page.evaluate(async()=>{
 let events=[];let pc=new RTCPeerConnection({iceServers:[]}),q=new RTCPeerConnection({iceServers:[]});
 const observe=(p,name)=>{p.addEventListener('icecandidate',e=>events.push({name,type:e.candidate?.type??'complete'}));p.addEventListener('icecandidateerror',e=>events.push({name,error:e.errorCode,text:e.errorText}));p.addEventListener('connectionstatechange',()=>events.push({name,state:p.connectionState}));};observe(pc,'a');observe(q,'b');
 const wait=p=>new Promise(r=>{const t=setTimeout(r,3000);p.addEventListener('icegatheringstatechange',()=>{if(p.iceGatheringState==='complete'){clearTimeout(t);r()}});if(p.iceGatheringState==='complete'){clearTimeout(t);r()}});
 const dc=pc.createDataChannel('test');q.ondatachannel=e=>{e.channel.onmessage=m=>e.channel.send(m.data)};
 await pc.setLocalDescription(await pc.createOffer());await wait(pc);await q.setRemoteDescription(pc.localDescription);await q.setLocalDescription(await q.createAnswer());await wait(q);await pc.setRemoteDescription(q.localDescription);
 let data=null;dc.onmessage=e=>data=e.data;dc.onopen=()=>dc.send('native echo');await new Promise(r=>setTimeout(r,2000));
 const candidateCount=s=>s.split('\n').filter(l=>l.startsWith('a=candidate:')).length;
 const result={events,candidatesA:candidateCount(pc.localDescription.sdp),candidatesB:candidateCount(q.localDescription.sdp),connectionA:pc.connectionState,connectionB:q.connectionState,channel:dc.readyState,data};pc.close();q.close();return result;
 });console.log(JSON.stringify(result,null,2));if(result.data!=='native echo')process.exitCode=1;
}finally{await b.close();srv.close()}
