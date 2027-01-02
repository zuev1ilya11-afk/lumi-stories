import raw from './contract.json' with {type:'json'};
import type {Progress,SaveProgressInput} from '../repository.ts';
export const MEMORY_E4='memory-for-two-s1-e4',MEMORY_E4_START='mem_ep4_01',MEMORY_E4_END='mem_ep4_29',MEMORY_E3='memory-for-two-s1-e3';
export const MEMORY_E4_GRAPH_SHA='e8ce83378d5e64b5146042a9fda54a3fa139f4493ce84bf8ec0a76ad7f71a366';
type Value=string|number|boolean;
type Condition={kind:'flagEquals';flag:string;value:Value};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:({kind:'setFlag';flag:string;value:Value}|{kind:'inc';score:(typeof scores)[number];by:number})[]};
type Scene={id:string;kind:string;nextSceneId?:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[]};
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const e4Flags=new Set(['mem4_disclose','mem4_memory','mem4_protect','mem4_rey']);
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function equalJson(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>equalJson(v,b[i]));
 if(!plain(a)||!plain(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equalJson(a[k],b[k]));
}
function scope(p:SaveProgressInput):boolean{return p.storyId==='memory-for-two'&&p.seasonId==='season-1'&&scores.every(k=>Number.isSafeInteger(p[k]))&&plain(p.flags);}
export function validMemoryE4(p:SaveProgressInput):boolean{return scope(p)&&p.episodeId===MEMORY_E4&&scenes.has(p.sceneId);}
function same(a:SaveProgressInput,b:SaveProgressInput):boolean{return scope(a)&&scope(b)&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&scores.every(k=>a[k]===b[k])&&equalJson(a.flags,b.flags);}
function matches(c:Condition,p:SaveProgressInput):boolean{return c.kind==='flagEquals'&&p.flags[c.flag]===c.value;}
export function memoryE4Edges(p:SaveProgressInput):SaveProgressInput[]{
 if(!validMemoryE4(p))return [];
 const s=scenes.get(p.sceneId)!;if(s.kind==='terminal')return [];
 if(s.choices?.length)return s.choices.filter(c=>(c.conditions??[]).every(x=>matches(x,p))).map(c=>{
  const flags={...p.flags};const next={...p,sceneId:c.nextSceneId,flags};
  for(const effect of c.effects??[]){if(effect.kind==='inc'){if(!scores.includes(effect.score)||!Number.isSafeInteger(effect.by))throw Error('UNSUPPORTED_MEMORY_E4_EFFECT');next[effect.score]+=effect.by;}else{if(!e4Flags.has(effect.flag))throw Error('UNSUPPORTED_MEMORY_E4_EFFECT');flags[effect.flag]=effect.value;}}
  return next;
 });
 const next=s.transitions?.find(t=>(t.conditions??[]).every(c=>matches(c,p)))?.nextSceneId??s.nextSceneId;
 return next?[{...p,sceneId:next}]:[];
}
// Prior E3 used a registered-scene rather than full canonical CAS contract.
// Do not retroactively invalidate earlier saved scores/flags: carry the exact
// stored terminal snapshot. Newly reserved E4 decision flags cannot preexist.
export function memoryE4Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||!scope(previous)||!validMemoryE4(input))return null;
 if(previous.episodeId===MEMORY_E3&&previous.sceneId==='mem_ep3_29'&&!Object.keys(previous.flags).some(k=>e4Flags.has(k))&&same({...previous,episodeId:MEMORY_E4,sceneId:MEMORY_E4_START},input))return 'next';
 if(!validMemoryE4(previous))return null;
 if(same(previous,input))return 'same';
 return memoryE4Edges(previous).some(p=>same(p,input))?'next':null;
}
export function exactMemoryE4State(a:SaveProgressInput,b:SaveProgressInput):boolean{return same(a,b);}
