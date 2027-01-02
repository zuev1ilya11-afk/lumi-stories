import e3 from '../rosesSeason2E3/contract.json' with{type:'json'};
import e4 from '../rosesSeason2E4/contract.json' with{type:'json'};
import {priorTerminals} from '../rosesSeason2E3/fixtures.ts';
import {initializeE3,transitionE3,terminalE3,type FrozenE2} from '../rosesSeason2E3/contract.ts';
import {initializeE4,transitionE4,terminalE4,type FrozenE3} from '../rosesSeason2E4/contract.ts';
import {type FrozenE4} from './contract.ts';
export function actions(ep:any,id:string){const s=ep.scenes.find((x:any)=>x.id===id);return s.choices?.length?s.choices.map((c:any)=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];}
function firstE3(previous:FrozenE2,evidence:string):FrozenE3 {
 const origin=initializeE3(previous)!; let cur=origin,revision=0;
 while(!terminalE3(previous,cur)){
  const opts=actions(e3.episode,cur.sceneId).map((a:any)=>transitionE3(previous,cur,a)).filter(Boolean);
  const desired=opts.find((n:any)=>n.flags.br2e3_evidence===evidence);
  const next=desired??opts.find((n:any)=>!Object.hasOwn(n.flags,'br2e3_evidence'))??opts[0];if(!next)throw Error('E3 terminal unreachable');cur=next; if(++revision>100)throw Error('E3 cycle');
 }
 if(cur.flags.br2e3_evidence!==evidence)throw Error('E3 evidence path not selected: '+evidence);
 return {previous,origin,current:cur,revision,graphSha:e3.graphSha};
}
export function representativeE4Terminals():FrozenE4[]{
 const roots=priorTerminals();
 const out:FrozenE4[]=[];for(const ending of ['adrian','lucian','self','house'])for(const evidence of ['copy','remove','leave']){
  const prev=roots.find(x=>x.current.flags.br2e1_s1_final===ending);if(!prev)throw Error('Missing authentic S1-origin path '+ending);
  const prior=firstE3(prev,evidence),origin=initializeE4(prior)!;
  function walk(current:typeof origin,revision:number){
   if(terminalE4(prior,current)){out.push({previous:prior,origin,current,revision,graphSha:e4.graphSha});return;}
   for(const a of actions(e4.episode,current.sceneId)){const n=transitionE4(prior,current,a as any);if(n)walk(n,revision+1)}
  }walk(origin,0);
 }
 return out;
}
