import raw from './contract.json' with {type:'json'};
import previousRaw from '../whiteNoiseS2/contract.json' with {type:'json'};
import {verifiedWnS1Finale,SOURCE_KEYS,terminalS2,type S2Progress} from '../whiteNoiseS2/contract.ts';
export const EPISODE='white-noise-s2-e2',START=raw.episode.startSceneId,GRAPH_SHA=raw.graphSha;
export type E2Progress=S2Progress;
export type E2Action={kind:'advance'}|{kind:'choose';choiceId:string};
export type Snapshot={origin:E2Progress;current:E2Progress;revision:number};
export type FrozenE1=Snapshot;
const scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const keys=['storyId','seasonId','episodeId','sceneId','flags',...scores] as const;
const newFlags=new Set(['wn_s2_record2','wn_s2_friend2']);
type Cond={kind:'flagEquals';flag:string;value:string};
type Choice={id:string;nextSceneId:string;conditions?:Cond[];effects?:{kind:'setFlag';flag:string;value:string}[]};
type Scene={id:string;kind:string;nextSceneId?:string;transitions?:{nextSceneId:string;conditions?:Cond[]}[];choices?:Choice[]};
const scenes=new Map((raw.episode.scenes as Scene[]).map(s=>[s.id,s]));
const previousScenes=new Map((previousRaw.scenes as Scene[]).map(s=>[s.id,s]));
export const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
export const exactly=(v:Record<string,unknown>,ks:readonly string[])=>Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647;
const sameFlags=(a:Record<string,unknown>,b:Record<string,unknown>)=>exactly(a,Object.keys(b))&&Object.entries(a).every(([k,v])=>v===b[k]);
export const equalProgress=(a:E2Progress,b:E2Progress)=>keys.every(k=>k==='flags'?sameFlags(a.flags,b.flags):a[k]===b[k]);
const shape=(v:unknown,id:string,map:Map<string,Scene>):v is E2Progress=>record(v)&&exactly(v,keys)&&v.storyId==='white-noise'&&v.seasonId==='season-2'&&v.episodeId===id&&typeof v.sceneId==='string'&&map.has(v.sceneId)&&scores.every(k=>v[k]===0)&&record(v.flags)&&Object.values(v.flags).every(f=>typeof f==='string');
const prefix=(p:E2Progress,t:E2Progress)=>Object.entries(p.flags).every(([k,v])=>Object.hasOwn(t.flags,k)&&t.flags[k]===v);
const matches=(list:Cond[]|undefined,p:E2Progress)=>(list??[]).every(c=>c.kind==='flagEquals'&&Object.hasOwn(p.flags,c.flag)&&p.flags[c.flag]===c.value);
function reduce(p:E2Progress,a:E2Action):E2Progress|null{
 const s=scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(a.kind==='choose'){
  const c=s.choices?.find(x=>x.id===a.choiceId&&matches(x.conditions,p));if(!c||!scenes.has(c.nextSceneId))return null;
  const flags={...p.flags};for(const e of c.effects??[]){if(e.kind!=='setFlag'||!newFlags.has(e.flag)||Object.hasOwn(flags,e.flag))return null;flags[e.flag]=e.value;}
  return {...p,flags,sceneId:c.nextSceneId};
 }
 if(s.choices?.length)return null;
 const to=s.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??s.nextSceneId;
 return to&&scenes.has(to)?{...p,flags:{...p.flags},sceneId:to}:null;
}
function reachable(origin:E2Progress,target:E2Progress,n:number,map:Map<string,Scene>,step:(p:E2Progress,a:E2Action)=>E2Progress|null):boolean{
 if(n>map.size||!prefix(origin,target))return false;
 let calls=0;
 function walk(p:E2Progress,depth:number,seen:Set<string>):boolean{
  if(++calls>5000||depth>n||seen.has(p.sceneId)||!prefix(p,target))return false;
  if(depth===n)return equalProgress(p,target);
  const s=map.get(p.sceneId);if(!s||s.kind==='terminal')return false;
  const visited=new Set(seen).add(p.sceneId);
  const actions:E2Action[]=s.choices?.length?s.choices.map(c=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];
  return actions.some(a=>{const next=step(p,a);return !!next&&walk(next,depth+1,visited);});
 }
 return walk(origin,0,new Set());
}
// The actual E1 contract is unchanged. Reconstruct once on its graph with the
// same immutable-effect semantics instead of repeating S1 ancestry on every edge.
function reducePrevious(p:E2Progress,a:E2Action):E2Progress|null{
 const s=previousScenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(a.kind==='choose'){
  const c=s.choices?.find(x=>x.id===a.choiceId&&matches(x.conditions,p));if(!c||!previousScenes.has(c.nextSceneId))return null;
  const flags={...p.flags};for(const e of c.effects??[]){if(e.kind!=='setFlag'||!e.flag.startsWith('wn_s2_')||newFlags.has(e.flag)||SOURCE_KEYS.includes(e.flag)||Object.hasOwn(flags,e.flag)&&flags[e.flag]!==e.value)return null;flags[e.flag]=e.value;}
  return {...p,flags,sceneId:c.nextSceneId};
 }
 if(s.choices?.length)return null;
 const to=s.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??s.nextSceneId;
 return to&&previousScenes.has(to)?{...p,flags:{...p.flags},sceneId:to}:null;
}
export function verifyFrozenE1(v:unknown):v is FrozenE1{
 if(!record(v)||!exactly(v,['origin','current','revision'])||!revision(v.revision)||!shape(v.origin,previousRaw.id,previousScenes)||!shape(v.current,previousRaw.id,previousScenes)||!terminalS2(v.current)||v.origin.sceneId!==previousRaw.startSceneId||Object.keys(v.origin.flags).some(k=>!SOURCE_KEYS.includes(k)))return false;
 const {origin,current}=v;
 if(!verifiedWnS1Finale({...origin,seasonId:'season-1',episodeId:'white-noise-s1-e7',sceneId:'wn7_outcome_'+origin.flags.wn_relationship_final}))return false;
 const flags=current.flags;
 if(!['remove','record','credit'].includes(String(flags.wn_s2_photo1))||!['text','public','later'].includes(String(flags.wn_s2_contact1))||!['keep','delay'].includes(String(flags.wn_s2_plan1))||Object.keys(flags).some(k=>newFlags.has(k)))return false;
 return reachable(origin,current,v.revision,previousScenes,reducePrevious);
}
export function initializeE2(v:unknown):E2Progress|null{return verifyFrozenE1(v)?{...v.current,episodeId:EPISODE,sceneId:START,flags:{...v.current.flags}}:null;}
export function verifySnapshot(previous:unknown,v:unknown):v is Snapshot{
 if(!record(v)||!exactly(v,['origin','current','revision'])||!revision(v.revision)||!shape(v.origin,EPISODE,scenes)||!shape(v.current,EPISODE,scenes))return false;
 const origin=initializeE2(previous);return !!origin&&equalProgress(origin,v.origin)&&reachable(origin,v.current,v.revision,scenes,reduce);
}
export function transition(previous:unknown,v:unknown,a:E2Action):E2Progress|null{
 if(!verifySnapshot(previous,v))return null;
 if(a.kind!=='advance'&&a.kind!=='choose')return null;
 return reduce(v.current,a);
}
export const terminal=(p:E2Progress)=>scenes.get(p.sceneId)?.kind==='terminal';
export const samePrevious=(a:FrozenE1,b:FrozenE1)=>a.revision===b.revision&&equalProgress(a.origin,b.origin)&&equalProgress(a.current,b.current);
