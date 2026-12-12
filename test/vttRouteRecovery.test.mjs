import assert from 'node:assert/strict';
import test from 'node:test';
import {preferCachedRouteRecovery} from '../src/vttRouteRecovery.ts';

const first = {id:'turn-one', order:1, steps:[{from:{q:0,r:1}, to:{q:0,r:0}, direction:2}]};
const second = {id:'turn-two', order:2, steps:[{from:{q:0,r:0}, to:{q:-1,r:0}, direction:3}]};
const source = (revision, archive, active, campaignId = 'room-one', lineageId = 'first') =>
  ({revision, recovery:{routeHistory:{boundary:{lineageId}, journal:{campaignId, archive, active}}}});

test('a later cache can extend a saved route and archive its active expedition', () => {
  const file = source(3, [], {id:'trip-one', turns:[first]});
  const cache = source(9, [{id:'trip-one', turns:[first]}], {id:'trip-two', turns:[second]});
  assert.equal(preferCachedRouteRecovery(file, cache), true);
  assert.equal(preferCachedRouteRecovery(cache, file), false);
  assert.equal(preferCachedRouteRecovery({revision:2}, cache), false);
  assert.equal(preferCachedRouteRecovery({revision:2,recovery:{routeHistory:{boundary:{lineageId:'first'},journal:null}}}, cache), true);
});

test('a higher revision cannot join different campaigns or replace saved turns or closed expeditions', () => {
  const file = source(3, [{id:'trip-one', turns:[first]}], null);
  assert.equal(preferCachedRouteRecovery(file, source(9, [{id:'trip-one', turns:[first]}], null, 'other')), false);
  assert.equal(preferCachedRouteRecovery(file, source(9, [{id:'trip-one', turns:[first]}], null, 'room-one', 'rollback')), false);
  assert.equal(preferCachedRouteRecovery(file, source(9, [{id:'trip-one', turns:[{...first,id:'alternate'}]}], null)), false);
  assert.equal(preferCachedRouteRecovery(file, source(9, [], {id:'trip-one', turns:[first]})), false);
  assert.equal(preferCachedRouteRecovery(file, {revision:9}), false);
});

test('a verified legacy file can recover a later cache on the same map and initial room lineage', () => {
  const file = {revision:1, recovery:{version:1, mapDigest:'original-map'}};
  const route = source(3, [], {id:'trip-one', turns:[first]}, 'room-one', 'initial-lineage');
  const cache = {...route, recovery:{...route.recovery, mapDigest:'original-map'}};
  assert.equal(preferCachedRouteRecovery(file, cache, 'initial-lineage'), true);
  assert.equal(preferCachedRouteRecovery(file, cache), false);
  assert.equal(preferCachedRouteRecovery(file, cache, 'different-room'), false);
  assert.equal(preferCachedRouteRecovery(file, {...cache, revision:1}, 'initial-lineage'), false);
  assert.equal(preferCachedRouteRecovery({...file, recovery:{...file.recovery, mapDigest:'different-map'}},
    cache, 'initial-lineage'), false);
  assert.equal(preferCachedRouteRecovery({...file, recovery:{...file.recovery, routeHistory:null}},
    cache, 'initial-lineage'), false);
});
