// Pure graph reducer for a future paid S2 continuation. No entitlement, DB or HTTP side effects.
import raw from './contract.json' with {type:'json'};
import premiereRaw from '../rosesSeason2/contract.json' with {type:'json'};
import {STORY,SEASON,EPISODE as PREMIERE,validRosesRecord,transitionRosesS2,terminalRosesS2,type RosesS2Progress,type Ending} from '../rosesSeason2/contract.ts';
export const EPISODE='house-of-black-roses-s2-e2';
export const SOURCE_SHA256=raw.sourceSha256;
export const PREMIERE_SHA256=raw.premiereSha256;
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
type Score=typeof scoreKeys[number];type Flag=boolean|string|number;
type State=Record<Score,number>&{flags:Record<string,Flag>};
export type E2Progress=State&{storyId:typeof STORY;seasonId:typeof SEASON;episodeId:typeof EPISODE;sceneId:string};
export type E2Action={kind:'advance'}|{kind:'choose';choiceId:string};
type Condition={kind:'scoreAtLeast';score:Score;value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Effect={kind:'inc';score:Score;by:number}|{kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:Effect[]};
type Scene={id:string;kind:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[];nextSceneId?:string};
type Episode={id:string;startSceneId:string;scenes:Scene[]};
const premiere=premiereRaw.premiere as Episode,ep=raw.episode as Episode;
const e1Scenes=new Map(premiere.scenes.map(s=>[s.id,s])), scenes=new Map(ep.scenes.map(s=>[s.id,s]));
const endings:Ending[]=['adrian','lucian','self','house'];
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exactKeys=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const progressKeys=['storyId','seasonId','episodeId','sceneId','flags',...scoreKeys];
const stateEqual=(a:State,b:State)=>scoreKeys.every(k=>a[k]===b[k])&&Object.keys(a.flags).length===Object.keys(b.flags).length&&Object.entries(a.flags).every(([k,v])=>Object.hasOwn(b.flags,k)&&b.flags[k]===v);
const cloneState=(p:State):State=>({junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:{...p.flags}});
const e1Shape=(v:unknown):v is RosesS2Progress=>record(v)&&exactKeys(v,progressKeys)&&record(v.flags)&&validRosesRecord(v);
const e2Shape=(v:unknown):v is E2Progress=>record(v)&&exactKeys(v,progressKeys)&&v.storyId===STORY&&v.seasonId===SEASON&&v.episodeId===EPISODE&&typeof v.sceneId==='string'&&scenes.has(v.sceneId)&&record(v.flags)&&Object.values(v.flags).every(f=>typeof f==='boolean'||typeof f==='string'||typeof f==='number'&&Number.isSafeInteger(f))&&scoreKeys.every(k=>Number.isSafeInteger(v[k])&&(v[k] as number)>=0);
const matches=(list:Condition[]|undefined,state:State)=>!list||list.every(c=>c.kind==='scoreAtLeast'?state[c.score]>=c.value:Object.hasOwn(state.flags,c.flag)&&state.flags[c.flag]===c.value);
function actualAction(v:unknown):v is E2Action{
 if(!record(v))return false;
 return v.kind==='advance'&&exactKeys(v,['kind'])||v.kind==='choose'&&exactKeys(v,['kind','choiceId'])&&typeof v.choiceId==='string'&&/^br2e2_[a-z0-9_]+$/.test(v.choiceId);
}
function startE1(route:Ending):RosesS2Progress{return {storyId:STORY,seasonId:SEASON,episodeId:PREMIERE,sceneId:premiere.startSceneId,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:route}};}
/** Caller must supply the actual persisted E1 current row from the authenticated player's isolated state table, not a JSON body. Reject merely shape-valid or forged impossible terminal records. */
function verifyE1TerminalAtRevision(source:unknown,revision?:number):source is RosesS2Progress{
 if(!e1Shape(source)||!terminalRosesS2(source)||!endings.includes(source.flags.br2e1_s1_final as Ending))return false;
 const target:RosesS2Progress=source;
 let n=0;
 function walk(p:RosesS2Progress,path:Set<string>):boolean{
  if(++n>25000||path.has(p.sceneId)||scoreKeys.some(k=>p[k]>target[k]))return false;
  if(terminalRosesS2(p))return p.sceneId===target.sceneId&&stateEqual(p,target)&&(revision===undefined||path.size===revision);
  const s=e1Scenes.get(p.sceneId);if(!s)return false;
  const nextPath=new Set(path).add(p.sceneId);
  // E1 transitions are applied by the existing server-authoritative reducer, not client hints.
  const actions=s.choices?.length?s.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}];
  for(const a of actions){const next=transitionRosesS2(p,a);if(next&&walk(next,nextPath))return true;}
  return false;
 }
 return walk(startE1(source.flags.br2e1_s1_final as Ending),new Set());
}
export function verifyE1Terminal(source:unknown):source is RosesS2Progress{return verifyE1TerminalAtRevision(source);}
export type E1Snapshot={origin:RosesS2Progress;current:RosesS2Progress;revision:number};
/** Validate exact E1 origin/current/revision as persisted by the E1 CAS store. Start at revision 0. */
export function verifyE1Snapshot(value:unknown):value is E1Snapshot{
 if(!record(value)||!exactKeys(value,['origin','current','revision'])||!Number.isSafeInteger(value.revision)||(value.revision as number)<0||!e1Shape(value.origin)||!verifyE1TerminalAtRevision(value.current,value.revision as number))return false;
 const expected=startE1(value.current.flags.br2e1_s1_final as Ending);
 return value.origin.sceneId===expected.sceneId&&stateEqual(value.origin,expected);
}
/** Initialize ONLY after verified S2 entitlement is checked in a trusted server transaction. This pure function cannot authorize payment or sales. */
export function initializeE2(source:unknown):E2Progress|null{
 if(!verifyE1Terminal(source))return null;
 return {...cloneState(source),storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:ep.startSceneId};
}
function reduceUnchecked(p:E2Progress,a:E2Action):E2Progress|null{
 const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(a.kind==='choose'){
  const c=s.choices?.find(x=>x.id===a.choiceId&&matches(x.conditions,p));if(!c||!scenes.has(c.nextSceneId))return null;
  const state=cloneState(p);for(const e of c.effects??[]){if(e.kind==='inc')state[e.score]+=e.by;else{if(!e.flag.startsWith('br2e2_'))return null;state.flags[e.flag]=e.value;}}
  if(scoreKeys.some(k=>!Number.isSafeInteger(state[k])||state[k]<0))return null;
  return {...state,storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:c.nextSceneId};
 }
 if(s.choices?.length)return null;
 const to=s.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??s.nextSceneId;
 return to&&scenes.has(to)?{...cloneState(p),storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:to}:null;
}
/** Verifies E2 state is reachable from the exact trusted frozen E1 terminal; no E1 mutation, cross-origin romance or arbitrary score/flag injection. */
function validE2RecordAtRevision(source:unknown,current:unknown,revision?:number):current is E2Progress{
 if(!e2Shape(current))return false;const origin=initializeE2(source);if(!origin)return false;
 if(Object.entries(origin.flags).some(([k,v])=>!Object.hasOwn(current.flags,k)||current.flags[k]!==v))return false;
 const target:E2Progress=current;
 let n=0;
 function walk(p:E2Progress,path:Set<string>):boolean{
  if(++n>12000||path.has(p.sceneId)||scoreKeys.some(k=>p[k]>target[k]))return false;
  if(p.sceneId===target.sceneId&&stateEqual(p,target)&&(revision===undefined||path.size===revision))return true;
  const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return false;
  const nextPath=new Set(path).add(p.sceneId);
  const actions:E2Action[]=s.choices?.length?s.choices.map(c=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];
  for(const a of actions){const next=reduceUnchecked(p,a);if(next&&walk(next,nextPath))return true;}return false;
 }
 return walk(origin,new Set());
}
export function validE2Record(source:unknown,current:unknown):current is E2Progress{return validE2RecordAtRevision(source,current);}
export type E2Snapshot={origin:E2Progress;current:E2Progress;revision:number};
/** Do not accept client-supplied snapshots. Verify the frozen E1 then E2 origin/current/revision from storage. */
export function verifyE2Snapshot(frozenE1:unknown,value:unknown):value is E2Snapshot{
 if(!verifyE1Snapshot(frozenE1)||!record(value)||!exactKeys(value,['origin','current','revision'])||!Number.isSafeInteger(value.revision)||(value.revision as number)<0||!e2Shape(value.origin)||!validE2RecordAtRevision(frozenE1.current,value.current,value.revision as number))return false;
 const expected=initializeE2(frozenE1.current);
 return !!expected&&value.origin.sceneId===expected.sceneId&&stateEqual(value.origin,expected);
}
export function transitionE2(source:unknown,current:unknown,action:unknown):E2Progress|null{
 if(!actualAction(action)||!validE2Record(source,current))return null;
 return reduceUnchecked(current,action);
}
export function terminalE2(source:unknown,current:unknown):boolean{return validE2Record(source,current)&&scenes.get(current.sceneId)?.kind==='terminal';}
