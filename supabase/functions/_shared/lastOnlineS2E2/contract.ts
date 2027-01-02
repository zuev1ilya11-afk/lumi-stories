import raw from './contract.json' with {type:'json'};
import e1Graph from '../season2/contract.json' with {type:'json'};
import {verifyFinale,transitionS2,validS2Record,terminalS2,S2_START,type State,type Ending,type S2Progress} from '../season2/contract.ts';
/** Standalone graph contract only. NOT a release registry, API, payment or entitlement gate. */
export const STORY='last-online', SEASON='season-2', EPISODE='last-online-s2-e2';
export const S2E2_START=raw.startSceneId;
export type S2E2Progress=State&{storyId:typeof STORY;seasonId:typeof SEASON;episodeId:typeof EPISODE;sceneId:string};
export type ContinuationAction={kind:'advance'}|{kind:'choose';choiceId:string};
type Score='junhoScore'|'taeyunScore'|'truthScore'|'riskScore';
type Flag=boolean|string|number;
type Condition={kind:'scoreAtLeast';score:Score;value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Effect={kind:'inc';score:Score;by:number}|{kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:Effect[]};
type Scene={id:string;kind:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[];nextSceneId?:string};
const scores:Score[]=['junhoScore','taeyunScore','truthScore','riskScore'];
const scenes=new Map((raw.scenes as Scene[]).map(s=>[s.id,s]));
const e1Scenes=new Map((e1Graph.premiere.scenes as Scene[]).map(s=>[s.id,s]));
const endings:readonly Ending[]=['junho','taeyun','self'];
const stateKeys=['storyId','seasonId','episodeId','sceneId','junhoScore','taeyunScore','truthScore','riskScore','flags'];
function isObject(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function exactFlags(a:Record<string,Flag>,b:Record<string,Flag>):boolean{
 return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&b[k]===v);
}
function equalState(a:State,b:State):boolean{return scores.every(s=>a[s]===b[s])&&exactFlags(a.flags,b.flags)}
function cleanState(s:State):State{return {junhoScore:s.junhoScore,taeyunScore:s.taeyunScore,truthScore:s.truthScore,riskScore:s.riskScore,flags:{...s.flags}}}
function exactRecordShape(v:unknown):boolean{return isObject(v)&&Object.keys(v).length===stateKeys.length&&stateKeys.every(k=>Object.hasOwn(v,k))&&isObject(v.flags)&&Object.values(v.flags).every(x=>typeof x==='string'||typeof x==='boolean'||(typeof x==='number'&&Number.isFinite(x)))}
/** E1 canonical origin is the immutable row origin, not current mutable S1 or an arbitrary request DTO. */
function verifyCanonicalS1Origin(origin:S2Progress):boolean{
 if(!exactRecordShape(origin)||!validS2Record(origin)||origin.sceneId!==S2_START)return false;
 const ending=origin.flags.ep5_ending;
 if(typeof ending!=='string'||!endings.includes(ending as Ending))return false;
 const verified=verifyFinale({...cleanState(origin),playerId:'',updatedAt:'',storyId:STORY,seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending});
 return verified.status==='eligible'&&equalState(verified.origin,origin);
}
/** Prove exact persisted completed E1 is reachable from its verified immutable origin. Never accepts missing E1 state or inferred choices. */
export function createS2E2Origin(e1Origin:unknown,e1Current:unknown):S2E2Progress|null{
 if(!exactRecordShape(e1Origin)||!validS2Record(e1Origin)||!verifyCanonicalS1Origin(e1Origin)||!exactRecordShape(e1Current)||!validS2Record(e1Current)||!terminalS2(e1Current)||e1Current.sceneId!=='s2e1_32')return null;
 const target=e1Current;
 let hops=0;
 function find(current:S2Progress,depth=0):boolean{
  if(++hops>20000||depth>e1Scenes.size)return false;
  if(terminalS2(current))return current.sceneId===target.sceneId&&equalState(current,target);
  const scene=e1Scenes.get(current.sceneId);if(!scene)return false;
  if(scene.choices?.length){
   for(const c of scene.choices){if(c.effects?.some(e=>e.kind==='setFlag'&&target.flags[e.flag]!==e.value))continue;
    const next=transitionS2(current,{kind:'choose',choiceId:c.id});if(next&&find(next,depth+1))return true;}
   return false;
  }
  const next=transitionS2(current,{kind:'advance'});return !!next&&find(next,depth+1);
 }
 if(!find(e1Origin))return null;
 return {...cleanState(target),storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:S2E2_START};
}
export function validS2E2Record(value:unknown):value is S2E2Progress{
 if(!exactRecordShape(value))return false;
 const p=value as S2E2Progress;
 return p.storyId===STORY&&p.seasonId===SEASON&&p.episodeId===EPISODE&&typeof p.sceneId==='string'&&scenes.has(p.sceneId)&&scores.every(s=>Number.isSafeInteger(p[s]));
}
const matches=(list:Condition[]|undefined,state:State)=>!list||list.every(c=>c.kind==='scoreAtLeast'?state[c.score]>=c.value:state.flags[c.flag]===c.value);
function advanceUnchecked(p:S2E2Progress,a:ContinuationAction):S2E2Progress|null{
 const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 let result=cleanState(p);let to:string|undefined;
 if(a.kind==='choose'){
  const choice=s.choices?.find(c=>c.id===a.choiceId&&matches(c.conditions,p));if(!choice)return null;
  // E2 canonical effects are exclusively new S2E2 flags. Fail closed if future graph ever overwrites prior state.
  for(const effect of choice.effects??[]){
   if(effect.kind!=='setFlag'||!effect.flag.startsWith('s2e2_')||Object.hasOwn(result.flags,effect.flag))return null;
   result.flags[effect.flag]=effect.value;
  }
  to=choice.nextSceneId;
 }else{
  if(s.choices?.length)return null;
  to=s.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??s.nextSceneId;
 }
 return to&&scenes.has(to)?{...result,storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:to}:null;
}
/** Validate an authoritative E2 persisted snapshot using immutable E2 origin. Recheck createS2E2Origin(e1Origin,e1Terminal) at integration; never accept an origin from request body. */
export function verifyE2Record(origin:unknown,current:unknown):boolean{
 if(!validS2E2Record(origin)||origin.sceneId!==S2E2_START||!validS2E2Record(current))return false;
 if(!endings.includes(origin.flags.ep5_ending as Ending)||Object.keys(origin.flags).some(k=>k.startsWith('s2e2_')))return false;
 if(scores.some(s=>origin[s]!==current[s])||Object.entries(origin.flags).some(([k,v])=>!Object.hasOwn(current.flags,k)||current.flags[k]!==v))return false;
 const target=current;
 let count=0;
 function search(p:S2E2Progress,depth=0):boolean{
  if(++count>10000||depth>scenes.size)return false;
  if(p.sceneId===target.sceneId)return equalState(p,target);
  const s=scenes.get(p.sceneId)!;if(s.kind==='terminal')return false;
  if(s.choices?.length){for(const c of s.choices){if(c.effects?.some(e=>e.kind==='setFlag'&&target.flags[e.flag]!==e.value))continue;const n=advanceUnchecked(p,{kind:'choose',choiceId:c.id});if(n&&search(n,depth+1))return true;}return false;}
  const next=advanceUnchecked(p,{kind:'advance'});return !!next&&search(next,depth+1);
 }
 return search(origin);
}
function action(value:unknown):value is ContinuationAction{
 if(!isObject(value))return false;
 return value.kind==='advance'&&Object.keys(value).length===1||value.kind==='choose'&&typeof value.choiceId==='string'&&Object.keys(value).length===2;
}
export function transitionS2E2(origin:unknown,current:unknown,request:unknown):S2E2Progress|null{
 if(!action(request)||!validS2E2Record(current)||!verifyE2Record(origin,current))return null;
 return advanceUnchecked(current,request);
}
export function terminalS2E2(origin:unknown,current:unknown):boolean{
 return validS2E2Record(current)&&verifyE2Record(origin,current)&&scenes.get(current.sceneId)?.kind==='terminal';
}
