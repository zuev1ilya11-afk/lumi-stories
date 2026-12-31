import raw from './contract.json' with {type:'json'};
import type {Progress,SaveProgressInput} from '../repository.ts';
export const MEMORY_E5='memory-for-two-s1-e5',MEMORY_E5_START='mem_ep5_01',MEMORY_PREDECESSOR='memory-for-two-s1-e4';
export const MEMORY_E5_GRAPH_SHA='b357cbf5fe2b80c622b6123af6e8bcfe09c278d7d28124b75edd0655cac991bf';
type Value=string|number|boolean;
type Condition={kind:'flagEquals';flag:string;value:Value};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:({kind:'setFlag';flag:string;value:Value}|{kind:'inc';score:(typeof scores)[number];by:number})[]};
type Scene={id:string;kind:string;nextSceneId?:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[]};
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const e5Flags=new Set(["mem5_contact","mem5_disclosure","mem5_ending","mem5_kael_trust","mem5_memory","mem5_rey_trust","mem5_sender"]);
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function equalJson(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>equalJson(v,b[i]));
 if(!plain(a)||!plain(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equalJson(a[k],b[k]));
}
function scope(p:SaveProgressInput):boolean{return p.storyId==='memory-for-two'&&p.seasonId==='season-1'&&scores.every(k=>Number.isSafeInteger(p[k]))&&plain(p.flags);}
export function validMemoryE5(p:SaveProgressInput):boolean{return scope(p)&&p.episodeId===MEMORY_E5&&scenes.has(p.sceneId);}
function same(a:SaveProgressInput,b:SaveProgressInput):boolean{return scope(a)&&scope(b)&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&scores.every(k=>a[k]===b[k])&&equalJson(a.flags,b.flags);}
function matches(c:Condition,p:SaveProgressInput):boolean{return c.kind==='flagEquals'&&p.flags[c.flag]===c.value;}
export function memoryE5Edges(p:SaveProgressInput):SaveProgressInput[]{
 if(!validMemoryE5(p))return [];
 const s=scenes.get(p.sceneId)!;if(s.kind==='terminal')return [];
 if(s.choices?.length)return s.choices.filter(c=>(c.conditions??[]).every(x=>matches(x,p))).map(c=>{
  const flags={...p.flags};const next={...p,sceneId:c.nextSceneId,flags};
  for(const effect of c.effects??[]){if(effect.kind==='inc'){if(!scores.includes(effect.score)||!Number.isSafeInteger(effect.by))throw Error('UNSUPPORTED_MEMORY_E5_EFFECT');next[effect.score]+=effect.by;}else{if(!e5Flags.has(effect.flag))throw Error('UNSUPPORTED_MEMORY_E5_EFFECT');flags[effect.flag]=effect.value;}}
  return next;
 });
 const next=s.transitions?.find(t=>(t.conditions??[]).every(c=>matches(c,p)))?.nextSceneId??s.nextSceneId;
 return next?[{...p,sceneId:next}]:[];
}
// Preserve the exact canonical E4 terminal snapshot. Newly reserved E5 flags cannot preexist.
export function memoryE5Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||!scope(previous)||!validMemoryE5(input))return null;
 if(previous.episodeId===MEMORY_PREDECESSOR&&previous.sceneId==='mem_ep4_29'&&!Object.keys(previous.flags).some(k=>e5Flags.has(k))&&same({...previous,episodeId:MEMORY_E5,sceneId:MEMORY_E5_START},input))return 'next';
 if(!validMemoryE5(previous))return null;
 if(same(previous,input))return 'same';
 return memoryE5Edges(previous).some(p=>same(p,input))?'next':null;
}
export function exactMemoryE5State(a:SaveProgressInput,b:SaveProgressInput):boolean{return same(a,b);}
