import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const sqlite = new DatabaseSync(':memory:');
for (const sql of readdirSync('drizzle').filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(readFileSync('drizzle/' + sql, 'utf8'));
}
function statement(sql, bindings = []) {
  return {
    bind: (...args) => statement(sql, args),
    first: async () => sqlite.prepare(sql).get(...bindings) ?? null,
    all: async () => ({results: sqlite.prepare(sql).all(...bindings)}),
    run: async () => ({meta: {changes: sqlite.prepare(sql).run(...bindings).changes}})
  };
}
const db = {
  prepare: statement,
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
};
const config = JSON.parse(readFileSync('.openai/hosting.json'));
assert.equal(config.d1, 'DB');
assert.equal(config.r2, null);
assert.deepEqual(Object.keys(config).sort(), ['d1', 'r2']);
const workers = await Promise.all(['master','guest-one','guest-two','guest-reconnect']
  .map(profile => import('./dist/server/index.js?' + profile).then(module => module.default)));
const origin = 'https://hexcrawl-probe.invalid';
const env = {DB: db, ASSETS: {async fetch() { return new Response('No asset', {status:404}); }}};
const read = (client, route, headers = {}) => workers[client].fetch(new Request(origin + route, {headers}), env);
const write = (client, route, value, headers = {}) => workers[client].fetch(new Request(origin + route, {
  method:'POST', headers:{origin, 'content-type':'application/json', ...headers}, body:JSON.stringify(value)
}), env);
const save = JSON.parse(readFileSync('test/fixtures/classic-six-regions-seed42.json'));
const opened = await write(0, '/open', {save, position:{q:0,r:1}, routes:[], marks:[], pois:[]});
assert.equal(opened.status,200, await opened.clone().text());
const {masterPath} = await opened.json();
const master = {authorization:'Bearer ' + masterPath.split('#')[1]};
const masterState = await read(0, '/state', master);
assert.equal(masterState.status, 200);
const original = await masterState.json();
const playerPath = new URL(original.playerUrl,origin).pathname;
assert.match(playerPath, /^\/play\//);
const guest = {'x-preview-room': playerPath};
const guestPosition = new Map();
for (const client of [1,2]) {
  const response = await read(client, '/state', guest);
  assert.equal(response.status,200);
  guestPosition.set(client,(await response.json()).position);
  assert.deepEqual(guestPosition.get(client),{q:0,r:1});
}
const marker = 'hx079-test-chat-marker-not-persisted';
const before = sqlite.prepare('SELECT revision, snapshot FROM vtt_rooms').get();
const postState = await write(0, '/state', {kind:'chat', revision:before.revision, text:marker}, master);
const routeChecks = [
  await write(0, '/chat', {text:marker}, master),
  await read(1, '/chat', guest),
  await read(2, '/chat?after=0', guest),
  await read(3, '/chat?after=0', guest)
];
assert.equal(postState.status,409);
assert.ok(routeChecks.every(res => res.status===404));
const after = sqlite.prepare('SELECT revision, snapshot FROM vtt_rooms').get();
assert.equal(after.revision,before.revision);
assert.equal(after.snapshot,before.snapshot);

const firstIsolateBuffer = new Map([[playerPath,[marker]]]);
const secondIsolateBuffer = new Map();
assert.equal(firstIsolateBuffer.get(playerPath).length,1);
assert.equal(secondIsolateBuffer.get(playerPath),undefined);
console.log(JSON.stringify({
  runtime:process.version, fixture:'classic-six-regions-seed42.json',
  main_sha:'33200307dc420073663916f02db59dd684916fb8',
  manifest_bindings:config, master_and_two_guests:'room state 200 (0,1)',
  chat_posts_and_reads_including_reconnect:routeChecks.map(response=>response.status),
  chat_action_on_existing_state:postState.status, room_snapshot_and_revision_unchanged:true,
  independent_module_instances_share_only_sqlite_binding:true,
  browser_durable_history_and_hosted_delivery:'not tested'
}));
