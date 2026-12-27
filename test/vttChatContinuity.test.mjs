import assert from 'node:assert/strict';
import test from 'node:test';
import {chatContinuity,mergeChatContinuity,excludeVisibleArchiveRows} from '../src/vttChat.ts';
import {createChatRelay,chatRetentionMs} from '../scripts/vtt-static/chat-relay.mjs';
const stream='epoch:session';
const ev=(sequence,eventStream=stream)=>({sequence,stream:eventStream,kind:'message',role:'master',at:1});

test('same-stream holes are proven, including gaps that a cache can fully or partially repair',()=>{
 assert.equal(chatContinuity(`${stream}:1`,`${stream}:4`,true,[ev(2),ev(4)]),'missing');
 assert.equal(chatContinuity(`${stream}:1`,`${stream}:4`,true,[ev(2),ev(3),ev(4)]),'complete');
 assert.equal(chatContinuity(`${stream}:1`,`${stream}:4`,false,[ev(2),ev(3,'old:session'),ev(4),ev(4)]),'missing');
 assert.equal(chatContinuity(`${stream}:1`,`${stream}:1`,false,[]),'complete');
});
test('a restart cannot prove an unseen ordinary message was lost, even with full replay of durable events',()=>{
 assert.equal(chatContinuity('old:session:8',`${stream}:9`,true,Array.from({length:9},(_,i)=>ev(i+1))),'unverified');
 assert.equal(chatContinuity('old:session:8',`${stream}:9`,true,[]),'unverified');
 assert.equal(chatContinuity(undefined,`${stream}:9`,false,[]),'complete');
});
test('real ephemeral relay reset with an unseen message stays a warning; actual same-session expiry is proven',()=>{
 let now=0;
 const relay=createChatRelay({periodic:false,now:()=>now});
 const master=crypto.randomUUID(),room='r';
 const prior=relay.view(room).cursor;
 relay.accept(room,'master',{kind:'message',text:'notYetReceived',requestId:crypto.randomUUID()},{role:'master'},master);
 const reboot=createChatRelay({periodic:false,now:()=>now});
 const reset=reboot.view(room,prior);
 assert.equal(chatContinuity(prior,reset.cursor,reset.gap,reset.events),'unverified');
 now=chatRetentionMs+1;
 const expired=relay.view(room,prior);
 assert.equal(chatContinuity(prior,expired.cursor,expired.gap,expired.events),'missing');
 relay.dispose();reboot.dispose();
});

test('later reconnects and successful polls cannot downgrade a previously proven gap',()=>{
 assert.equal(mergeChatContinuity('missing','unverified'),'missing');
 assert.equal(mergeChatContinuity('unverified','missing'),'missing');
 assert.equal(mergeChatContinuity('missing','complete'),'missing');
 assert.equal(mergeChatContinuity('unverified','complete'),'unverified');
 assert.equal(mergeChatContinuity('complete','unverified'),'unverified');
});

test('scrolling older shared history never repeats a delayed live receipt, but preserves identical formulas with distinct IDs',()=>{
 const first={id:'a',formula:'2d6+23',total:30};
 const second={id:'b',formula:'2d6+23',total:30};
 const third={id:'c',formula:'1d6',total:5};
 assert.deepEqual(excludeVisibleArchiveRows([first,second,third,second],['a']),[second,third]);
 assert.deepEqual(excludeVisibleArchiveRows([first,second],[]),[first,second]);
 assert.deepEqual(excludeVisibleArchiveRows([first],['a','b']),[]);
});
