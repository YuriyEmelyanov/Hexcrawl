import assert from 'node:assert/strict';
import test from 'node:test';
import {workspaceNavigation} from '../src/workspaceNavigation.ts';

test('workspace keeps only presentation state in the current room and role scope', () => {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),
  }});
  try {
    const master = workspaceNavigation('master:room-a');
    assert.equal(master.select('reference'),'reference');
    master.capture('reference',64);
    master.setReference({table:'campaign:audit-fen',card:'review-crane',query:'Audit Fen',game:'',kind:'event',
      disclosure:true,listTop:56,itemQuery:'no matching item',itemOpen:true,authorization:'never-save',invalidDraft:'never-save'});
    const restored = workspaceNavigation('master:room-a');
    assert.equal(restored.active(),'reference');
    assert.equal(restored.offset('reference'),64);
    assert.deepEqual(restored.reference(),{table:'campaign:audit-fen',card:'review-crane',query:'Audit Fen',
      itemQuery:'no matching item',itemOpen:true,game:'',kind:'event',disclosure:true,listTop:56,reading:undefined});
    assert.equal([...values.values()].some(value => value.includes('never-save')),false);
    assert.equal(workspaceNavigation('master:room-b').active(),'hexcrawl');
    assert.equal(workspaceNavigation('guest:room-a:player').reference(),undefined);
    assert.equal(workspaceNavigation('master:room-a',['hexcrawl']).active(),'hexcrawl');
    restored.setReference({query:'a'.repeat(121),reading:['note:public','\\hidden'],listTop:-1});
    assert.equal(restored.reference().query,undefined);
    assert.equal(restored.reference().listTop,undefined);
    assert.deepEqual(restored.reference().reading,['note:public']);
    restored.select('battle');
    assert.equal(restored.battleView(),true);
    restored.select('chat');
    const resumed=workspaceNavigation('master:room-a');
    assert.equal(resumed.active(),'chat');
    assert.equal(resumed.battleView(),true);
    assert.equal(workspaceNavigation('master:room-b').battleView(),false);
    assert.equal(workspaceNavigation('master:room-a',['hexcrawl']).battleView(),false);
    resumed.select('world');
    assert.equal(resumed.battleView(),false);

  } finally {
    if (previous) Object.defineProperty(globalThis,'sessionStorage',previous);
    else delete globalThis.sessionStorage;
  }
});
