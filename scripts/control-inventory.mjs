// Run from the repository root. Locations identify definitions, not entity instances.
import ts from 'typescript';
import {readFileSync,readdirSync} from 'node:fs';
const kinds=/^(button|select|input|textarea|summary|dialog|h[1-6]|legend|a|details|fieldset|label|header|option|output|form|optgroup|progress)$/;
const rows=[];
for(const dir of ['src','scripts/vtt-preview']){
 for(const file of readdirSync(dir,{recursive:true}).sort()){
  if(!/\.(tsx?|m?js|html)$/.test(file))continue;
  const path=dir+'/'+file, source=readFileSync(path,'utf8');
  const code=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  function add(pos,kind,name,states,mode){
    const {line,character}=code.getLineAndCharacterOfPosition(pos);
    rows.push({path,scope:/Guest|hero-player|index.html/.test(path)?'guest':/vtt|journey|party/i.test(path)?'game':file==='App.tsx'?'editor + game':'editor',at:[line+1,character+1],kind,name:name.replace(/\s+/g,' ').trim().slice(0,120),states,mode});
  }
  function visit(n){
    if(ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n)){
      const props=Object.fromEntries(n.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(code),a.initializer?.getText(code)??'true']));
      const tag=n.tagName.getText(code),kind=props.role?.replaceAll('"','')||tag;
      if(kinds.test(tag)||props.role){
        const body=ts.isJsxOpeningElement(n)?n.parent.children.map(x=>ts.isJsxText(x)||ts.isJsxExpression(x)?x.getText(code):'<'+(x.tagName||x.openingElement?.tagName)?.getText(code)+'>').join(''):'';
        add(n.getStart(code),kind,props['aria-label']||props['aria-labelledby']||body||props.title||props.id||props.name||props.type||tag,
            Object.keys(props).filter(k=>/^(aria-|disabled|checked|open|selected|hidden|type)/.test(k)),'jsx');
      }
    }
    if(ts.isCallExpression(n)&&/\bcreateElement(NS)?$/.test(n.expression.getText(code))){
      const arg=n.arguments[n.expression.getText(code).endsWith('NS')?1:0];
      if(arg && ts.isStringLiteral(arg)&&kinds.test(arg.text)) add(n.getStart(code),arg.text,n.parent.getText(code).slice(0,100),[],'factory');
    }
    if(ts.isCallExpression(n)){
      const fn=n.expression.getText(code),arg=n.arguments[0];
      if(file==='inventory-ui.mjs' && fn==='node' && arg && ts.isStringLiteral(arg) && kinds.test(arg.text))
        add(n.getStart(code),arg.text,n.arguments[1]?.getText(code)||n.parent.getText(code),[],'node');
      if((file==='inventory-ui.mjs'||file==='vttDiceTray.ts') && (fn==='button'||fn==='field') && arg)
        add(n.getStart(code),fn==='field'?'label':'button',arg.getText(code),n.arguments[2]?['conditional']:[],'helper');
    }
    ts.forEachChild(n,visit);
  }
  if(!file.endsWith('.html'))visit(code);
  if(!file.endsWith('.tsx'))for(const m of source.matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])([^<>]*)>/g)){
    if(kinds.test(m[1]))add(m.index,m[1],m[0],[],'markup');
  }
 }
}
console.log(JSON.stringify(rows,null,2));
