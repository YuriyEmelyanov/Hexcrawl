import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const file='test/hc17-216-probe.mjs'
const original=readFileSync('test/vttStaticRoomService.test.mjs','utf8')
const source=original.replace('  const late = await read(lateGuest,{lang:\'ru\'});',`
  for(const [role,id] of [['master',master],['guest',guest],['other',lateGuest]]){
    const events=(await read(id,{lang:'ru'})).rows
    console.log(role,JSON.stringify(events.map(x=>({kind:x.kind,keys:Object.keys(x),placeKeys:Object.keys(x.places[0]??{}),date:x.date,placeNames:x.places.flatMap(p=>p.names)}))))
    assert.ok(events.every(e=>!('sessionId' in e || 'factionDecision' in e || 'openTasks' in e)))
  }
  const late = await read(lateGuest,{lang:'ru'});`).replace('  const stored = JSON.stringify(store.master(key).snapshot);',`
  const stored = JSON.stringify(store.master(key).snapshot);`)
if(!source.includes('placeKeys:'))throw Error('fixture changed')
writeFileSync(file,source,{flag:'wx'})
try{execFileSync(process.execPath,['--test','--test-name-pattern=game history orders|reference rolls persist|personal place grant',file],{stdio:'inherit'})}finally{unlinkSync(file)}
