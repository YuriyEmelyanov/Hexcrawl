import test from 'node:test';
import assert from 'node:assert/strict';

import { getOnlyOutgoingRiversPreferredHeight, getRiverBiomeHeightConstraint } from '../src/biomeHeight.ts';
import { chooseBiomeForRegion, AUTOMATIC_BIOMES } from '../src/regionBiome.ts';
import { createGenerationState, streamsFor } from '../src/worldRandom.ts';

test('prefers one level above the highest neighbour for only outgoing rivers', () => {
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1 }
  ]), 2);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 2 }
  ]), 3);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1 },
    { endpointType: 'start', touchingHeight: 2 }
  ]), 3);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 3 }
  ]), 3);
});

test('prefers height one when a full river flows into a height-one neighbour', () => {
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1, fullness: 3 }
  ]), 1);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1, fullness: 5 },
    { endpointType: 'start', touchingHeight: 2, fullness: 1 }
  ]), 1);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1, fullness: 2 }
  ]), 2);
});

test('does not apply the preference without rivers or with an incoming river', () => {
  assert.equal(getOnlyOutgoingRiversPreferredHeight([]), undefined);
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start', touchingHeight: 1 },
    { endpointType: 'end', touchingHeight: 2 }
  ]), undefined);
});

test('keeps the normal fallback when no neighbouring height is known', () => {
  assert.equal(getOnlyOutgoingRiversPreferredHeight([
    { endpointType: 'start' }
  ]), undefined);
});

test('the shared biome rule uses river heights and preserves RNG on a refused forced biome', () => {
  const constraint = getRiverBiomeHeightConstraint([
    {riverId:1,endpointType:'end',touchingHeight:2,fullness:3},
    {riverId:2,endpointType:'start',touchingHeight:2,fullness:3}
  ]);
  assert.deepEqual(constraint,{
    minHeight:2,maxHeight:2,preferredHeight:undefined,
    reasons:['incoming river 1: new height <= 2','outgoing river 2: new height >= 2']
  });
  const request = {constraint,landType:'wild',adjacentBiomeIds:['open_hills'],regionId:7,isFirstRegion:false};
  const state = createGenerationState(42);
  const rng = streamsFor(state);
  const before = structuredClone(state);
  assert.deepEqual(chooseBiomeForRegion({...request,forcedBiome:'desert'},rng),
    {biomeId:null,reason:'river_height_constraint_failed'});
  assert.deepEqual(state,before);
  const chosen = chooseBiomeForRegion(request,rng);
  assert.equal(AUTOMATIC_BIOMES[chosen.biomeId].heightLevel,2);
  assert.equal(state.streams.poi,before.streams.poi);
  assert.notEqual(state.streams.geography,before.streams.geography);
});
