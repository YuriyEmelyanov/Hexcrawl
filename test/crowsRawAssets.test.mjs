import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {startPreview} from '../scripts/vtt-preview/server.mjs';

test('Raw master and player serve the full Crows profile module graph as browser JavaScript', async()=>{
  const preview=await startPreview({playerPort:0});
  try {
    for(const base of [preview.base,preview.playerBase]){
      const graph=new Map();
      for(const module of ['hero-player-ui.mjs','crow-sheet.mjs','crow-trait-ui.mjs','crow-traits.mjs','crow-play-reference.mjs','crow-play-reference-ui.mjs','item-position.mjs','compendium-item.mjs','crow-pt3-item-notes.mjs','crow-sheet-edit.mjs','crow-profile-locale.mjs','crow-reference-catalog.mjs','crow-pt3.mjs','crow-pt3-reference-view.mjs','crow-pt3-trait-effects.mjs','crow-pt3-page-bounds.mjs','crow-item-catalogue.mjs','crow-equipment.mjs','crow-pt3-base-items.mjs','crow-item-activation.mjs','crow-item-activation-text.mjs','crow-trade-ui.mjs','crow-weapon-recipes.mjs','crow-item-icons.mjs','crow-pet-catalog.mjs']){
        const response=await fetch(new URL(module,base));
        assert.equal(response.status,200,base+'/'+module);
        assert.match(response.headers.get('content-type'),/^text\/javascript/);
        const source=await response.text();
        const raw=module==='crow-pet-catalog.mjs'
          ?stripTypeScriptTypes(await readFile(new URL('../src/crowsTransport.ts',import.meta.url),'utf8'))
          :await readFile(new URL('../scripts/vtt-preview/'+module,import.meta.url),'utf8');
        assert.equal(source,raw);
        assert.doesNotMatch(source,/from ['"][^'"]*\.tsx?['"]/);
        graph.set(module,source);
      }
      const catalog=await fetch(new URL('crow-trait-catalog.json',base));
      assert.equal(catalog.status,200);assert.match(catalog.headers.get('content-type'),/^application\/json/);assert.equal((await catalog.json()).length,23);
      assert.match(graph.get('crow-sheet.mjs'),/from '\.\/crow-profile-locale\.mjs'/);
      assert.match(graph.get('crow-sheet-edit.mjs'),/from '\.\/crow-profile-locale\.mjs'/);
      assert.match(graph.get('crow-reference-catalog.mjs'),/from '\.\/crow-pt3\.mjs'/);
      assert.match(graph.get('crow-profile-locale.mjs'),/from '\.\/crow-pt3\.mjs'/);
    }
  } finally {await preview.close();}
});
