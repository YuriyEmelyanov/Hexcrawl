import k from './src/tags/knaveCatalogData.ts'
import {mythicCatalog as t} from './src/tags/mythicData.ts'
import {mythMaterialRecords as m} from './src/tags/mythMaterialData.ts'
import {CROWS_BUILDINGS as b} from './src/crowsSettlements.ts'
const knave=Object.fromEntries(Object.entries(k.tables).map(([name,list])=>[name,{size:list.length,filled:list.filter((x,i)=>x.ru?.trim()&&x.sourceRef?.row===i+1).length}]))
import assert from 'node:assert/strict'
import {mythicDefinitions as defs,tagPolicy} from './src/tags/mythic.ts'
import {resolved} from './src/tags/engine.ts'
import {knaveFactsFixture} from './test/helpers/knave-fixture.mjs'
import {emptyKnaveContent,fillKnaveContent,validateKnaveContent,knaveCompatibleRows} from './src/tags/knave.ts'
assert(tagPolicy('sanctuary').automatic.includes('seer'))
let seers=0
for(let i=0;i<72;i++){
 const r=resolved(defs['mb.seer'],[[Math.floor(i/12)+1],[i%12+1]])
 assert.equal(r.texts[0].ru,t[i].seer);seers++
}
const land=knaveFactsFixture(),draws=[]
for(const seed of [0,5,42]){
 const data=fillKnaveContent(emptyKnaveContent(),k,[land],seed)
 validateKnaveContent(JSON.parse(JSON.stringify(data)),new Set([land.owner]))
 const {site,trait}=data.byPoi[land.owner]
 assert(knaveCompatibleRows(site.table,land).includes(site.sourceRow))
 assert.equal(site.ru,k.tables[site.table][site.sourceRow-1].ru)
 assert.equal(trait.ru,k.tables.place_traits[trait.roll-1].ru)
 draws.push({seed,table:site.table,row:site.sourceRow,d100:trait.roll})
}
console.log(JSON.stringify({knave,draws,seers,myth:t.filter(x=>x.myth&&x.seer).length,material:new Set(m.filter(x=>x.locales.ru.omens?.length&&x.locales.ru.roles?.length).map(x=>x.entryId)).size,buildings:Object.keys(b).length},null,2))
