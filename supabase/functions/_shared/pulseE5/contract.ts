import raw from './contract.json' with {type:'json'};
import type {Progress,SaveProgressInput} from '../repository.ts';
export const PULSE_E5='midnight-pulse-s1-e5',PULSE_E5_START='e5_01',PULSE_E4='midnight-pulse-s1-e4',PULSE_E4_END='e4_final';
export const PULSE_E5_GRAPH_SHA='356020a879bd48df01466041233b316fadeb037571884eaa0760997644a23941';
type Value=string|number|boolean;
type Condition={kind:'flagEquals';flag:string;value:Value};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:{kind:'setFlag';flag:string;value:Value}[]};
type Scene={id:string;kind:string;nextSceneId?:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[]};
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const e5Flags=new Set(["pulse-e5-dawns", "pulse-e5-double", "pulse-e5-ending", "pulse-e5-proof", "pulse-e5-resolution", "pulse-e5-resolution-intent"]);
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function equalJson(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>equalJson(v,b[i]));
 if(!plain(a)||!plain(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equalJson(a[k],b[k]));
}
function scope(p:SaveProgressInput):boolean{return p.storyId==='midnight-pulse'&&p.seasonId==='season-1'&&scores.every(k=>Number.isSafeInteger(p[k]))&&plain(p.flags);}
export function validPulseE5(p:SaveProgressInput):boolean{return scope(p)&&p.episodeId===PULSE_E5&&scenes.has(p.sceneId);}
// Exact six relevant inherited choices from the editorial 486-class audit. Missing
// or unsupported legacy ancestry cannot select a default tape or romantic route.
const ancestryValues:Record<string,readonly string[]>={
 'pulse-e3-proof':['nika','leya','splice'], 'pulse-e3-bond':['friends','mara','noel'],
 'pulse-e4-strategy':['dispute','inventory','guests'], 'pulse-e4-double':['separate','memory'],
 'pulse-e4-workers':['mara','noel','both'], 'pulse-e4-route':['stage','stairs','cash'],
};
export function validPulseE5Ancestry(flags:Record<string,unknown>):boolean{
 return plain(flags)&&Object.entries(ancestryValues).every(([key,allowed])=>typeof flags[key]==='string'&&allowed.includes(flags[key] as string));
}

function same(a:SaveProgressInput,b:SaveProgressInput):boolean{return scope(a)&&scope(b)&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&scores.every(k=>a[k]===b[k])&&equalJson(a.flags,b.flags);}
function matches(c:Condition,p:SaveProgressInput):boolean{return c.kind==='flagEquals'&&p.flags[c.flag]===c.value;}
export function pulseE5Edges(p:SaveProgressInput):SaveProgressInput[]{
 if(!validPulseE5(p)||!validPulseE5Ancestry(p.flags))return [];
 const s=scenes.get(p.sceneId)!;if(s.kind==='terminal')return [];
 if(s.choices?.length)return s.choices.filter(c=>(c.conditions??[]).every(x=>matches(x,p))).map(c=>{
  const flags={...p.flags};
  for(const effect of c.effects??[]){if(effect.kind!=='setFlag'||!e5Flags.has(effect.flag))throw Error('UNSUPPORTED_PULSE_E5_EFFECT');flags[effect.flag]=effect.value;}
  return {...p,sceneId:c.nextSceneId,flags};
 });
 const next=s.transitions?.find(t=>(t.conditions??[]).every(c=>matches(c,p)))?.nextSceneId??s.nextSceneId;
 return next?[{...p,sceneId:next}]:[];
}
// Exact E4 canonical terminal is the sole predecessor. Preserve its stored
// scores and flags without retroactive edits; newly reserved E5 flags cannot preexist.
export function pulseE5Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||!scope(previous)||!validPulseE5(input)||!validPulseE5Ancestry(previous.flags)||!validPulseE5Ancestry(input.flags))return null;
 if(previous.episodeId===PULSE_E4&&previous.sceneId===PULSE_E4_END&&!Object.keys(previous.flags).some(k=>e5Flags.has(k))&&same({...previous,episodeId:PULSE_E5,sceneId:PULSE_E5_START},input))return 'next';
 if(!validPulseE5(previous))return null;
 if(same(previous,input))return 'same';
 return pulseE5Edges(previous).some(p=>same(p,input))?'next':null;
}
export function exactPulseE5State(a:SaveProgressInput,b:SaveProgressInput):boolean{return same(a,b);}
