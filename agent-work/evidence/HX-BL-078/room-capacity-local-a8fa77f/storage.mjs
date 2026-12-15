import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'hx078-capacity-'));
const path=join(dir,'storage.sqlite');
const db=new DatabaseSync(path);
let result;
try {
 db.exec('PRAGMA page_size=4096;');
 for(const schema of ['drizzle/0001_vtt_pilot_rooms.sql','drizzle/0002_vtt_room_launches.sql'])db.exec(readFileSync(schema,'utf8'));
 const limit=1048576, roomCount=1000, marker='{"syntheticSnapshot":"';
 const fixed=marker+'x'.repeat(limit-marker.length-2)+'"}';
 assert.equal(Buffer.byteLength(fixed),limit);
 const insert=db.prepare('INSERT INTO vtt_rooms(master_key,player_path,revision,snapshot) VALUES(?,?,0,?)');
 db.exec('BEGIN');
 for(let i=0;i<roomCount;i++)insert.run(String(i).padStart(32,'0'),'/play/'+String(i).padStart(22,'0'),fixed);
 db.exec('COMMIT');
 const row=db.prepare('SELECT count(*) AS rooms, min(length(CAST(snapshot AS BLOB))) AS min_snapshot_bytes, max(length(CAST(snapshot AS BLOB))) AS max_snapshot_bytes FROM vtt_rooms').get();
 const pages=db.prepare('PRAGMA page_count').get().page_count, pageSize=db.prepare('PRAGMA page_size').get().page_size;
 assert.equal(row.rooms,roomCount); assert.equal(row.min_snapshot_bytes,limit); assert.equal(row.max_snapshot_bytes,limit);
 result={...row,snapshot_bytes:roomCount*limit,page_count:pages,page_size_bytes:pageSize,database_file_bytes:statSync(path).size,overhead_bytes:pages*pageSize-roomCount*limit};
 assert.equal(result.database_file_bytes,pages*pageSize);
} finally {db.close();rmSync(dir,{recursive:true,force:true});}
console.log(JSON.stringify(result,null,2));
