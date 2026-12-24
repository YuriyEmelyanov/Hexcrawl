import {access, readFile} from 'node:fs/promises';
import {publicVttAssets} from '../vtt-preview/public-assets.mjs';
import ts from 'typescript';

// Parse only our explicit public entry points. Static imports and literal
// dynamic imports must resolve within the built client archive.
export async function verifyPublicVttAssets(client){
  const paths=new Set(publicVttAssets.map(([path])=>path));
  for(const path of paths){
    const file=new URL(path.slice(1),client);
    await access(file);
    if(!path.endsWith('.mjs')||path.startsWith('/crow-pdf'))continue;
    const source=ts.createSourceFile(path,await readFile(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
    const imports=[];
    const visit=node=>{
      if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier))imports.push(node.moduleSpecifier.text);
      else if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword&&ts.isStringLiteral(node.arguments[0]))imports.push(node.arguments[0].text);
      ts.forEachChild(node,visit);
    };
    visit(source);
    for(const spec of imports){
      if(!spec.startsWith('/')&&!spec.startsWith('.'))continue;
      const resolved=new URL(spec,new URL(path,'https://vtt.example')).pathname;
      if(!paths.has(resolved))throw Error(`Public VTT module ${path} imports an asset outside the allowlist: ${resolved}`);
      await access(new URL(resolved.slice(1),client));
    }
  }
  console.log(`Verified ${paths.size} explicit VTT public assets and browser import dependencies.`);
}
