import raw from './contract.json' with {type:'json'};
import {STORY,SEASON} from '../rosesSeason2/contract.ts';
import {verifyE2Snapshot,terminalE2,type E1Snapshot,type E2Snapshot,type E2Progress} from '../rosesSeason2E2/contract.ts';
export const EPISODE='house-of-black-roses-s2-e3';
export const PREVIOUS_GRAPH_SHA=raw.previousGraphSha;
export const GRAPH_SHA=raw.graphSha;
export type FrozenE2=E2Snapshot&{preview:E1Snapshot;graphSha:string};
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
type Score=typeof scoreKeys[number]; type Flag=boolean|string|number;
type State=Record<Score,number>&{flags:Record<string,Flag>};
export type E3Progress=State&{storyId:typeof STORY;seasonId:typeof SEASON;episodeId:typeof EPISODE;sceneId:string};
export type E3Action={kind:'advance'}|{kind:'choose';choiceId:string};
export type E3Snapshot={origin:E3Progress;current:E3Progress;revision:number};
type Condition={kind:'scoreAtLeast';score:Score;value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Effect={kind:'inc';score:Score;by:number}|{kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:Effect[]};
type Scene={id:string;kind:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[];nextSceneId?:string};
const ep=raw.episode as {id:string;startSceneId:string;scenes:Scene[]};
const scenes=new Map(ep.scenes.map(s=>[s.id,s]));
export const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
export const exactly=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const progressKeys=['storyId','seasonId','episodeId','sceneId','flags',...scoreKeys];
function equalState(a:State,b:State){return scoreKeys.every(k=>a[k]===b[k])&&Object.keys(a.flags).length===Object.keys(b.flags).length&&Object.entries(a.flags).every(([k,v])=>Object.hasOwn(b.flags,k)&&b.flags[k]===v);}
export const equalProgress=(a:E3Progress,b:E3Progress)=>a.storyId===b.storyId&&a.seasonId===b.seasonId&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&equalState(a,b);
function clone(p:State,sceneId:string):E3Progress{return {storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId,junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:{...p.flags}};}
const shape=(v:unknown):v is E3Progress=>record(v)&&exactly(v,progressKeys)&&v.storyId===STORY&&v.seasonId===SEASON&&v.episodeId===EPISODE&&typeof v.sceneId==='string'&&scenes.has(v.sceneId)&&record(v.flags)&&Object.values(v.flags).every(f=>typeof f==='boolean'||typeof f==='string'||typeof f==='number'&&Number.isSafeInteger(f))&&scoreKeys.every(k=>Number.isSafeInteger(v[k])&&(v[k] as number)>=0);
export function verifyFrozenE2(value:unknown):value is FrozenE2{
 if(!record(value)||!exactly(value,['preview','graphSha','origin','current','revision'])||value.graphSha!==PREVIOUS_GRAPH_SHA)return false;
 const snapshot={origin:value.origin,current:value.current,revision:value.revision};
 return verifyE2Snapshot(value.preview,snapshot)&&terminalE2((value.preview as E1Snapshot).current,snapshot.current);
}
export function initializeE3(previous:unknown):E3Progress|null{return verifyFrozenE2(previous)?clone(previous.current,ep.startSceneId):null;}
const matches=(list:Condition[]|undefined,state:State)=>!list||list.every(c=>c.kind==='scoreAtLeast'?state[c.score]>=c.value:Object.hasOwn(state.flags,c.flag)&&state.flags[c.flag]===c.value);
function isAction(v:unknown):v is E3Action{return record(v)&&(v.kind==='advance'&&exactly(v,['kind'])||v.kind==='choose'&&exactly(v,['kind','choiceId'])&&typeof v.choiceId==='string'&&/^br2e3_[a-z0-9_]+$/.test(v.choiceId));}
function reduce(p:E3Progress,a:E3Action):E3Progress|null{
 const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(a.kind==='choose'){
  const c=s.choices?.find(x=>x.id===a.choiceId&&matches(x.conditions,p));if(!c||!scenes.has(c.nextSceneId))return null;
  const n=clone(p,c.nextSceneId);for(const e of c.effects??[]){if(e.kind==='inc')n[e.score]+=e.by;else{if(!e.flag.startsWith('br2e3_')||Object.hasOwn(n.flags,e.flag))return null;n.flags[e.flag]=e.value;}}
  return scoreKeys.every(k=>Number.isSafeInteger(n[k])&&n[k]>=0)?n:null;
 }
 if(s.choices?.length)return null;
 const to=s.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??s.nextSceneId;
 return to&&scenes.has(to)?clone(p,to):null;
}
function reachable(origin:E3Progress,target:E3Progress,revision?:number):boolean{
 if(Object.entries(origin.flags).some(([k,v])=>!Object.hasOwn(target.flags,k)||target.flags[k]!==v))return false;
 let n=0;
 function walk(p:E3Progress,path:Set<string>):boolean{
  if(++n>25000||path.has(p.sceneId)||scoreKeys.some(k=>p[k]>target[k])||revision!==undefined&&path.size>revision)return false;
  if(p.sceneId===target.sceneId&&equalState(p,target)&&(revision===undefined||path.size===revision))return true;
  const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return false;
  const nextPath=new Set(path).add(p.sceneId);
  const actions:E3Action[]=s.choices?.length?s.choices.map(c=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];
  for(const a of actions){const next=reduce(p,a);if(next&&walk(next,nextPath))return true;}return false;
 }
 return walk(origin,new Set());
}
export function verifyE3Snapshot(previous:unknown,value:unknown):value is E3Snapshot{
 if(!record(value)||!exactly(value,['origin','current','revision'])||!Number.isSafeInteger(value.revision)||(value.revision as number)<0||!shape(value.origin)||!shape(value.current))return false;
 const origin=initializeE3(previous);return !!origin&&equalProgress(value.origin,origin)&&reachable(origin,value.current,value.revision as number);
}
export function transitionE3(previous:unknown,current:unknown,action:unknown):E3Progress|null{
 if(!shape(current)||!isAction(action))return null;const origin=initializeE3(previous);
 return origin&&reachable(origin,current)?reduce(current,action):null;
}
export function terminalE3(previous:unknown,current:unknown):boolean{
 if(!shape(current)||scenes.get(current.sceneId)?.kind!=='terminal')return false;const origin=initializeE3(previous);return !!origin&&reachable(origin,current);
}
