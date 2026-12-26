import fs from 'node:fs';
import path from 'node:path';
export function calculate(base, sources, read){
  const rank = (rows, score) => {
    const ordered = [...rows].sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id));
    const result = {};
    for(let i=0;i<ordered.length;){
      let j=i+1;
      while(j<ordered.length && Math.abs(score(ordered[j])-score(ordered[i]))<1e-8) j++;
      for(let k=i;k<j;k++) result[ordered[k].id]=(i+1+j)/2;
      i=j;
    }
    return result;
  };
  const names=["create","develop","play_now"];
  const output={version:"v6-gross",scope:"research_only",coverage:base.threshold,spotlight:base.spotlight,variants:[]};
  const keys=[...sources.core_signals.flatMap(x=>x.campaigns),...sources.formats.flatMap(x=>x.campaigns??[x])].map(x=>x.key);
  if(new Set(keys).size!==keys.length) throw Error("Duplicate campaign");
  for(const v of base.variants){
    const mode=sources.modes[v.label], priorReady=read(v.label,"play_now").filter(x=>x.after_v6.rank!==null);
    const priorTotal=read(v.label,"overall").filter(x=>x.after_v6.rank!==null);
    const readyById=Object.fromEntries(priorReady.map(r=>[r.id,r]));
    const out={label:v.label};
    for(const unified of [false,true]){
      const numbers={};
      const ready=priorReady.map(r=>({id:r.id,title:r.title,...r.after_v6}));
      for(const row of ready){
        const signal=sources.core_signals.find(x=>x.id===row.id && (unified||x.id==="MAUS"));
        if(!signal) continue;
        const old={...row}, N=signal.campaigns.reduce((sum,c)=>sum+c.n,0), B=N*mode.K*mode.G;
        row.p=old.p+(1-old.p)*(-Math.expm1(-mode.w*B/old.M));
        row.D=row.M*row.p*row.T;
        row.U=row.D*row.R*row.C;
        numbers[row.id]={old,new:{...row},N,B,w:mode.w,K:mode.K,G:mode.G};
      }
      if(unified){
        const common=readyById.MAUS.after_v6;
        for(const format of sources.formats){
          const q=format.mixed?mode.q:1, p=mode.ready;
          const M=format.n*q*mode.K*mode.G, D=M*p*common.T, U=D*common.R*common.C;
          ready.push({id:format.id,title:format.title,M,D,U,p,T:common.T,R:common.R,C:common.C,N:format.n,q,K:mode.K,G:mode.G,role:"separate_format"});
        }
      }
      const readyRank=rank(ready,x=>x.U), readyMap=Object.fromEntries(ready.map(x=>[x.id,x]));
      const shared=priorTotal.map(x=>({id:x.id,title:x.title,axes:{...x.after_v6.axes,play_now:readyMap[x.id]},prior:x.after_v6.rank}));
      const local=names.map(axis=>rank(shared,x=>x.axes[axis].U));
      const mean=x=>local.reduce((sum,r)=>sum+r[x.id],0)/3;
      const overall=rank(shared,x=>-mean(x));
      const before=priorTotal.find(x=>x.id==="MAUS").after_v6;
      const order=(x,r)=>[...x].sort((a,b)=>r[a.id]-r[b.id]||a.id.localeCompare(b.id));
      const pack={
        mausritter:{create:v.orders.create.indexOf("MAUS")+1,develop:v.orders.develop.indexOf("MAUS")+1,ready_before:numbers.MAUS.old.rank,ready:readyRank.MAUS,overall_before:before.rank,overall:overall.MAUS},
        core_updates:numbers,
        ready:order(ready,readyRank).map(x=>({...x,rank_v6:readyById[x.id]?.after_v6.rank??null,rank:readyRank[x.id]})),
        overall:order(shared,overall).map(x=>({id:x.id,title:x.title,rank_v6:x.prior,rank:overall[x.id],mean:mean(x),scenario_ranks:local.map(r=>r[x.id])})),
        create_top20:v.top20.create,develop_top20:v.top20.develop
      };
      for(const axis of ["create","develop"]){
        const match=read(v.label,axis).find(x=>x.id==="MAUS");
        pack.mausritter[axis]=match.after_v6.rank;
      }
      out[unified?"unified_proposal":"mausritter_correction"]=pack;
    }
    output.variants.push(out);
  }
  return output;
}
if(process.argv[2]){
  const dir=process.argv[2], sources=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
  const base=JSON.parse(fs.readFileSync(path.join(dir,"ranking.json"),"utf8"));
  const read=(label,axis)=>fs.readFileSync(path.join(dir,"movements-"+label+"-"+axis+".ndjson"),"utf8").trim().split("\n").map(JSON.parse);
  process.stdout.write(JSON.stringify(calculate(base,sources,read))+"\n");
}
