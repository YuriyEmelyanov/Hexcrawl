import {poiLocatorKey} from './src/manualPois.ts'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=JSON.parse(readFileSync('test/fixtures/classic-six-regions-seed42.json')).map
const row=m=>m.regions.find(x=>x.id===2)
const read=m=>{const r=row(m),h=r.pointsOfInterest.find(p=>p.q===1&&p.r===1)
assert.ok(h)
const hexKey=h.q+','+h.r
return [poiLocatorKey({kind:'land',regionId:r.id,hexKey}),r.pointOfInterestKinds[hexKey]]}
const copy=structuredClone(src)
row(copy).pointOfInterestKinds['1,1']='monastery'
const a=read(src),b=read(copy)
assert.equal(a[0],b[0]);assert.notEqual(a[1],b[1])
console.log(a,b)
