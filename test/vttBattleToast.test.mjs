import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshChatEvents} from '../src/vttChat.ts';
const now=123456;
const message=(sequence,extra={})=>({sequence,role:'player',kind:'message',at:now,text:`message${sequence}`,...extra});
const previous='instance:stream:1',next='instance:stream:4';
const event=message(2,{eventId:'receipt2'});
const select=(events,seen=[],options={})=>freshChatEvents(options.after===null?undefined:options.after??previous,
  options.cursor??next,events,seen,options.live??true,options.gap??false,now,options.master??false);

test('battle notices use only a continuous projected feed and preserve order',()=>{
 const events=[message(2),message(3),message(4)];
 assert.deepEqual(select(events),events);
 assert.deepEqual(select([message(1),...events,message(5)]),events);
 assert.deepEqual(select(events,[],{after:null}),[]);
 assert.deepEqual(select(events,[],{cursor:previous}),[]);
 assert.deepEqual(select(events,[],{cursor:'instance:newstream:4'}),[]);
 assert.deepEqual(select(events,[],{live:false}),[]);
 assert.deepEqual(select(events,[],{gap:true}),[]);
});
test('confirmed receipts and sequence duplicates do not flash; queued local actions are not confirmed',()=>{
 const nonReceipt=message(3);
 assert.deepEqual(select([event,event,nonReceipt,nonReceipt]),[event,nonReceipt]);
 assert.deepEqual(select([event,nonReceipt],[{...event,stream:'stream'},{...nonReceipt,stream:'instance:stream'}]),[]);
 assert.deepEqual(select([event],[{...event,localId:'queued'}]),[event]);
});
test('stale replay and GM-only events never become guest notifications',()=>{
 const masterPrivate=message(2,{role:'master',visibility:'gm'}), ownProjected=message(3,{visibility:'gm'}), publicEvent=message(4);
 const stale=message(5,{at:now-10001}), future=message(6,{at:now+1001});
 assert.deepEqual(select([masterPrivate,ownProjected,publicEvent,stale,future],[],{cursor:'instance:stream:6'}),[ownProjected,publicEvent]);
 assert.deepEqual(select([masterPrivate,ownProjected,publicEvent],[],{master:true}),[masterPrivate,ownProjected,publicEvent]);
});
