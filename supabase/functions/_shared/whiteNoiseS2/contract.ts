import raw from './contract.json' with {type:'json'};
import { WN_E7, validWnE7 } from '../whiteNoise/contract.ts';
import type {Progress,SaveProgressInput} from '../repository.ts';
export const STORY='white-noise',SEASON='season-2',EPISODE='white-noise-s2-e1';
export const S2_START=raw.startSceneId;
const ENDINGS=['leave','stay','return'] as const;
export type Ending=typeof ENDINGS[number];
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
type Flag=boolean|string|number;
type Cond={kind:'flagEquals';flag:string;value:Flag}|{kind:'scoreAtLeast';score:typeof scores[number];value:number};
type Effect={kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Cond[];effects?:Effect[]};
type Scene={id:string;kind:string;nextSceneId?:string;transitions?:{nextSceneId:string;conditions?:Cond[]}[];choices?:Choice[]};
export type S2Progress=SaveProgressInput;
export type Action={kind:'start'}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number};
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
export const SOURCE_KEYS=Object.freeze([...Array.from({length:22},(_,i)=>'wn_c'+(i+1)),'wn_relationship_final']);
const baseKey=new Set<string>(SOURCE_KEYS);
const s2Flags=new Map<string,Set<Flag>>();
for(const scene of scenes.values())for(const c of scene.choices??[])for(const e of c.effects??[]){
 if(e.kind!=='setFlag'||!e.flag.startsWith('wn_s2_')||baseKey.has(e.flag))throw Error('UNSAFE_WN_S2_CONTRACT');
 const set=s2Flags.get(e.flag)??new Set<Flag>();set.add(e.value);s2Flags.set(e.flag,set);
}
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(a:Record<string,unknown>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&b[k]===v);
const condition=(c:Cond,p:S2Progress)=>c.kind==='flagEquals'?p.flags[c.flag]===c.value:p[c.score]>=c.value;
const conditions=(cs:Cond[]|undefined,p:S2Progress)=>(cs??[]).every(c=>condition(c,p));
/** No compatibility guesses. Every inherited choice must be canonically
 * reachable through the committed S1 E1–E7 server graph. */
export function verifiedWnS1Finale(p:Progress|SaveProgressInput|null):p is Progress|SaveProgressInput{
 if(!p||p.storyId!==STORY||p.seasonId!=='season-1'||p.episodeId!==WN_E7||scores.some(k=>p[k]!==0)||!isObject(p.flags))return false;
 if(Object.keys(p.flags).some(k=>!baseKey.has(k)))return false;
 const ending=p.flags.wn_relationship_final;
 return ENDINGS.includes(ending as Ending)&&p.sceneId==='wn7_outcome_'+ending&&validWnE7(p);
}
export function verifyFinale(source:Progress|null):{status:'blocked'}|{status:'eligible';origin:S2Progress}{
 if(!verifiedWnS1Finale(source))return {status:'blocked'};
 return {status:'eligible',origin:{storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:S2_START,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{...source.flags}}};
}
function validInherited(flags:Record<string,unknown>):boolean{
 const from=Object.fromEntries(Object.entries(flags).filter(([k])=>baseKey.has(k)));
 return verifiedWnS1Finale({storyId:STORY,seasonId:'season-1',episodeId:WN_E7,sceneId:'wn7_outcome_'+from.wn_relationship_final,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:from});
}
export function validS2Record(v:unknown):v is S2Progress{
 if(!isObject(v)||v.storyId!==STORY||v.seasonId!==SEASON||v.episodeId!==EPISODE||typeof v.sceneId!=='string'||!scenes.has(v.sceneId)||scores.some(k=>v[k]!==0)||!isObject(v.flags))return false;
 return validInherited(v.flags)&&Object.entries(v.flags).every(([k,f])=>baseKey.has(k)||s2Flags.get(k)?.has(f as Flag)===true);
}
export function terminalS2(p:S2Progress):boolean{return scenes.get(p.sceneId)?.kind==='terminal';}
export function transitionS2(p:S2Progress,a:Exclude<Action,{kind:'start'}>):S2Progress|null{
 if(!validS2Record(p))return null;
 const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(a.kind==='choose'){
  const c=s.choices?.find(x=>x.id===a.choiceId&&conditions(x.conditions,p));if(!c||!scenes.has(c.nextSceneId))return null;
  const flags={...p.flags};
  for(const e of c.effects??[]){
   if(e.kind!=='setFlag'||!e.flag.startsWith('wn_s2_')||baseKey.has(e.flag))return null;
   // No retroactive modification of choices, including context fallbacks.
   if(Object.hasOwn(flags,e.flag)&&flags[e.flag]!==e.value)return null;
   flags[e.flag]=e.value;
  }
  return {...p,flags,sceneId:c.nextSceneId};
 }
 if(s.choices?.length)return null;
 const next=s.transitions?.find(t=>conditions(t.conditions,p))?.nextSceneId??s.nextSceneId;
 return next&&scenes.has(next)?{...p,sceneId:next}:null;
}
/** Reprove snapshot ancestry before presenting or advancing. */
export function validS2Pair(origin:unknown,current:unknown):boolean{
 if(!validS2Record(origin)||!validS2Record(current)||origin.sceneId!==S2_START||Object.keys(origin.flags).some(k=>!baseKey.has(k))||SOURCE_KEYS.some(k=>Object.hasOwn(origin.flags,k)!==Object.hasOwn(current.flags,k)||origin.flags[k]!==current.flags[k]))return false;
 const target=current;
 const limit=2000;let visited=0;
 function walk(p:S2Progress,seen:Set<string>):boolean{
  if(++visited>limit||seen.has(p.sceneId)||Object.entries(p.flags).some(([k,v])=>target.flags[k]!==v))return false;
  if(p.sceneId===target.sceneId&&exact(p.flags,target.flags))return true;
  const s=scenes.get(p.sceneId);if(!s)return false;
  const memo=new Set(seen).add(p.sceneId);
  const a:Exclude<Action,{kind:'start'}>[]=s.choices?.length?s.choices.map(c=>({kind:'choose',choiceId:c.id,revision:0})):[{kind:'advance',revision:0}];
  return a.some(action=>{const n=transitionS2(p,action);return n?walk(n,memo):false});
 }
 return walk(origin,new Set());
}
