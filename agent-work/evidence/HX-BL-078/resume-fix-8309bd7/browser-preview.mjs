import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Miniflare} from 'miniflare';
const file = name => fileURLToPath(new URL(name,import.meta.url));
const runtime = new Miniflare({
  host:'127.0.0.1',port:4173,modules:true,scriptPath:file('dist/server/qa.js'),
  compatibilityDate:'2026-07-30',cf:false,
  d1Databases:{DB:'40c81f1d-9c71-4037-9c21-9da730e8959e'},
  assets:{directory:file('dist/client'),binding:'ASSETS',routerConfig:{invoke_user_worker_ahead_of_assets:true,has_user_worker:true}},
  bindings:{VTT_LOCAL_PILOT:'1'}
});
const db = await runtime.getD1Database('DB');
await db.prepare(await readFile(file('db/migrations/0001_vtt_pilot_rooms.sql'),'utf8')).run();
const close = async()=>{await runtime.dispose();process.exit(0);};
process.once('SIGTERM',close);
process.once('SIGINT',close);
console.log('Pinned developer preview available');
