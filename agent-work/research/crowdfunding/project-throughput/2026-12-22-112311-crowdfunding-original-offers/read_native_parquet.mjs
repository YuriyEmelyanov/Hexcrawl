import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { gzipSync, gunzipSync, brotliDecompressSync, zstdDecompressSync } from 'node:zlib'
import { asyncBufferFromFile, parquetMetadataAsync, parquetReadObjects } from './hyparquet/src/node.js'

const [input, output] = process.argv.slice(2)
const file = await asyncBufferFromFile(input)
const metadata = await parquetMetadataAsync(file)
const fields = ['id','name','blurb','category_name','state','created_at','deadline','is_launched']
const available = new Set(metadata.schema.map(x => x.name))
if (fields.some(x => !available.has(x))) {
  throw new Error('Missing a required field in the pinned source.')
}
const codec = [...new Set(metadata.row_groups.flatMap(group => group.columns.map(column => column.meta_data.codec)))]
console.log(JSON.stringify({rowCount:String(metadata.num_rows),rowGroups:metadata.row_groups.map(group=>String(group.num_rows)),codec,fields}))
const compressors = {GZIP:gunzipSync,BROTLI:brotliDecompressSync,ZSTD:zstdDecompressSync}
const out = createWriteStream(output)
let pos = 0
for (const group of metadata.row_groups) {
  const end = pos+Number(group.num_rows)
  const rows = await parquetReadObjects({file,metadata,columns:fields,rowStart:pos,rowEnd:end,compressors})
  if (rows.length!==end-pos) throw new Error('Row group length mismatch')
  for (const [i,row] of rows.entries()) {
    const entry = [pos+i+1,...fields.map(f=>row[f])]
    const line = JSON.stringify(entry,(_,v) => typeof v==='bigint'?Number(v):v)+'\n'
    if (!out.write(line)) await once(out,'drain')
  }
  pos = end
}
out.end()
await once(out,'finish')
