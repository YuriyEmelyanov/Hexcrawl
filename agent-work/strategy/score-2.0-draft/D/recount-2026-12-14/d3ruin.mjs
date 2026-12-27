import {createGenerationHarness} from './helpers/generation-harness.mjs'
import {findTag,resolved} from '../src/tags/engine.ts'
import {mythicDefinitions as definitions} from '../src/tags/mythic.ts'
import {localizedTagText} from '../src/tags/tagPresentation.ts'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const load=async data=>{
 const h=createGenerationHarness(42)
 h.setWindow({alert:m=>{throw Error(m)},matchMedia:()=>({matches:false})})
 h.injectFunction('readTextFile',async f=>f.text)
 await h.render().handleImportJson({target:{files:[{text:JSON.stringify(data)}],value:''}})
 return h
}
const original=await load(JSON.parse(fs.readFileSync('test/fixtures/import-v2/baseline-mythic.json')))
original.render().fillMissingTags()
const fixture=JSON.parse(JSON.stringify(original.render().createSaveData()))
const all=fixture.map.tags.instances, ru=all.find(t=>t.definitionId==='mb.ruin'),my=all.find(t=>t.definitionId==='mb.myth')
const def=definitions['mb.ruin'], target='Кровавое поле битвы',idx=def.tables[0].findIndex(x=>x.ru===target)
assert.ok(idx>=0)
for(const tag of [ru,my]){
 tag.values=[[Math.floor(idx/12)+1],[idx%12+1]]
 Object.assign(tag,resolved(definitions[tag.definitionId],tag.values))
}
const h=await load(fixture)
const read=a=>localizedTagText(findTag(a.render().tags,ru.owner,'mb.ruin'),def,0,'ru')
const others=a=>JSON.stringify(a.render().tags.instances.filter(t=>t.definitionId!=='mb.ruin'||JSON.stringify(t.owner)!==JSON.stringify(ru.owner)))
assert.equal(read(h),target)
const before=others(h),edit='У развалин видны старые знамёна'
assert.ok(h.render().mutateTag(ru.owner,'mb.ruin',undefined,{index:0,text:edit}))
assert.equal(read(h),edit)
const fresh=await load(h.render().createSaveData())
assert.equal(read(fresh),edit)
assert.equal(others(fresh),before)
console.log(JSON.stringify({id:'MB-QS-002-L1',owner:ru.owner,row:idx+1,matched:true,edited:true,reopened:true,otherTagsUnchanged:true}))
