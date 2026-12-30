import fs from "node:fs";
import path from "node:path";
import {group} from "./group.mjs";
import {parseCSV} from "../../classification-runs/2026-12-30-0222-metadata-screen-v1/classify.mjs";
const root=process.argv[2]||process.cwd();
const summary=JSON.parse(fs.readFileSync(path.join(root,"agent-work/research/retail-catalogs/classification-runs/2026-12-30-0222-metadata-screen-v1/summary.json"),"utf8"));
const rows=summary.artifacts.listing_shards.flatMap(s=>parseCSV(fs.readFileSync(path.join(root,s.file),"utf8")).slice(1));
const inputs=JSON.parse(fs.readFileSync(new URL("./inputs.json",import.meta.url),"utf8"));
console.log(JSON.stringify(group(rows,inputs)));
