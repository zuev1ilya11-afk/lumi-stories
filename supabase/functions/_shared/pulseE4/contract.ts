import raw from './contract.json' with {type:'json'};
import type {Progress,SaveProgressInput} from '../repository.ts';
export const PULSE_E4='midnight-pulse-s1-e4',PULSE_E4_START='e4_drawer',PULSE_E4_END='e4_final',PULSE_E3='midnight-pulse-s1-e3';
export const PULSE_E4_GRAPH_SHA='d34d6efa00ff7e5aa70c2879e9621b736c278f33084e5db87eb4357615f0c9cc';
type Value=string|number|boolean;
type Condition={kind:'flagEquals';flag:string;value:Value};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:{kind:'setFlag';flag:string;value:Value}[]};
type Scene={id:string;kind:string;nextSceneId?:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[]};
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const e4Flags=new Set(['pulse-e4-strategy','pulse-e4-double','pulse-e4-workers','pulse-e4-route']);
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function equalJson(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>equalJson(v,b[i]));
 if(!plain(a)||!plain(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equalJson(a[k],b[k]));
}
function scope(p:SaveProgressInput):boolean{return p.storyId==='midnight-pulse'&&p.seasonId==='season-1'&&scores.every(k=>Number.isSafeInteger(p[k]))&&plain(p.flags);}
export function validPulseE4(p:SaveProgressInput):boolean{return scope(p)&&p.episodeId===PULSE_E4&&scenes.has(p.sceneId);}
function same(a:SaveProgressInput,b:SaveProgressInput):boolean{return scope(a)&&scope(b)&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&scores.every(k=>a[k]===b[k])&&equalJson(a.flags,b.flags);}
function matches(c:Condition,p:SaveProgressInput):boolean{return c.kind==='flagEquals'&&p.flags[c.flag]===c.value;}
export function pulseE4Edges(p:SaveProgressInput):SaveProgressInput[]{
 if(!validPulseE4(p))return [];
 const s=scenes.get(p.sceneId)!;if(s.kind==='terminal')return [];
 if(s.choices?.length)return s.choices.filter(c=>(c.conditions??[]).every(x=>matches(x,p))).map(c=>{
  const flags={...p.flags};
  for(const effect of c.effects??[]){if(effect.kind!=='setFlag'||!e4Flags.has(effect.flag))throw Error('UNSUPPORTED_PULSE_E4_EFFECT');flags[effect.flag]=effect.value;}
  return {...p,sceneId:c.nextSceneId,flags};
 });
 const next=s.transitions?.find(t=>(t.conditions??[]).every(c=>matches(c,p)))?.nextSceneId??s.nextSceneId;
 return next?[{...p,sceneId:next}]:[];
}
// Prior E3 used a registered-scene rather than full canonical CAS contract.
// Do not retroactively invalidate earlier saved scores/flags: carry the exact
// stored terminal snapshot. Newly reserved E4 decision flags cannot preexist.
export function pulseE4Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||!scope(previous)||!validPulseE4(input))return null;
 if(previous.episodeId===PULSE_E3&&previous.sceneId==='e3_end'&&!Object.keys(previous.flags).some(k=>e4Flags.has(k))&&same({...previous,episodeId:PULSE_E4,sceneId:PULSE_E4_START},input))return 'next';
 if(!validPulseE4(previous))return null;
 if(same(previous,input))return 'same';
 return pulseE4Edges(previous).some(p=>same(p,input))?'next':null;
}
export function exactPulseE4State(a:SaveProgressInput,b:SaveProgressInput):boolean{return same(a,b);}
