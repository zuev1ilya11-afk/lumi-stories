import raw from './contract.json' with {type:'json'};
import type {Progress} from '../repository.ts';
export const STORY='last-online',SEASON='season-2',EPISODE='last-online-s2-e1';
export type Ending='junho'|'taeyun'|'self';
type Score='junhoScore'|'taeyunScore'|'truthScore'|'riskScore';
type Flag=boolean|string|number;
export type State=Record<Score,number>&{flags:Record<string,Flag>};
export type S2Progress=State&{storyId:typeof STORY;seasonId:typeof SEASON;episodeId:typeof EPISODE;sceneId:string};
type Condition={kind:'scoreAtLeast';score:Score;value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Effect={kind:'inc';score:Score;by:number}|{kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:Effect[]};
type Scene={id:string;kind:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[];nextSceneId?:string};
type Episode={id:string;startSceneId:string;scenes:Scene[]};
const contract=raw as {season1:Episode[];premiere:Episode};
export const S2_START=contract.premiere.startSceneId;
const ENDINGS:Record<Ending,string>={junho:'ep5_end_junho',taeyun:'ep5_end_taeyun',self:'ep5_end_self'};
const scores:Score[]=['junhoScore','taeyunScore','truthScore','riskScore'];
const empty=():State=>({junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}});
const condition=(c:Condition,s:State)=>c.kind==='scoreAtLeast'?s[c.score]>=c.value:s.flags[c.flag]===c.value;
const matches=(list:Condition[]|undefined,state:State)=>!list||list.every(c=>condition(c,state));
const next=(scene:Scene,state:State)=>scene.kind==='terminal'?undefined:scene.transitions?.find(t=>matches(t.conditions,state))?.nextSceneId??scene.nextSceneId;
function apply(state:State,choice:Choice):State{
 const result={...state,flags:{...state.flags}};
 for(const effect of choice.effects??[]){
  if(effect.kind==='inc')result[effect.score]+=effect.by;
  else result.flags[effect.flag]=effect.value;
 }
 return result;
}
const sceneMaps=contract.season1.map(ep=>new Map(ep.scenes.map(s=>[s.id,s])));
const s2Scenes=new Map(contract.premiere.scenes.map(s=>[s.id,s]));
const knownFlags=new Set<string>();
for(const ep of contract.season1)for(const sc of ep.scenes)for(const ch of sc.choices??[])for(const ef of ch.effects??[])if(ef.kind==='setFlag')knownFlags.add(ef.flag);
const exactFlags=(a:Record<string,Flag>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
/**
 * Historic S1 saves were accepted as client DTOs. We cannot attest past clicks,
 * but must prove the signed-account persisted snapshot is reachable in the exact
 * canonical engine before inheriting any values. Canonical choice flags are
 * single-assignment per choice scene, so incompatible paths are pruned.
 * Unknown/unsupported histories fail closed, never synthesize an ending.
 */
export function verifyFinale(source:Progress|null,legacyConfirmation?:Ending):
 {status:'eligible';origin:S2Progress;ending:Ending}|{status:'confirm';ending:Ending}|{status:'blocked'}{
 if(!source||source.storyId!==STORY||source.seasonId!=='season-1'||source.episodeId!=='last-online-s1-e5'||!source.flags||typeof source.flags!=='object')return {status:'blocked'};
 const ending=(Object.keys(ENDINGS) as Ending[]).find(e=>ENDINGS[e]===source.sceneId);
 if(!ending||!scores.every(s=>Number.isSafeInteger(source[s])))return {status:'blocked'};
 const missing=!Object.hasOwn(source.flags,'ep5_ending');
 if(!missing&&source.flags.ep5_ending!==ending)return {status:'blocked'};
 if(legacyConfirmation!==undefined&&(!missing||legacyConfirmation!==ending))return {status:'blocked'};
 const target:Record<string,unknown>={};
 for(const k of knownFlags)if(Object.hasOwn(source.flags,k))target[k]=source.flags[k];
 if(missing)target.ep5_ending=ending;
 let visited=0;
 function walk(ei:number,id:string,state:State):State|null{
   if(++visited>20000)return null;
   const scene=sceneMaps[ei].get(id);if(!scene)return null;
   if(scene.kind==='terminal'){
     const following=contract.season1[ei+1];
     if(following)return walk(ei+1,following.startSceneId,state);
     return id===source!.sceneId&&scores.every(s=>source![s]===state[s])&&exactFlags(state.flags,target)?state:null;
   }
   if(scene.choices?.length){
     for(const c of scene.choices){
       if(!matches(c.conditions,state)||c.effects?.some(e=>e.kind==='setFlag'&&target[e.flag]!==e.value))continue;
       const result=walk(ei,c.nextSceneId,apply(state,c));if(result)return result;
     }
     return null;
   }
   const to=next(scene,state);return to?walk(ei,to,state):null;
 }
 const verified=walk(0,contract.season1[0].startSceneId,empty());
 if(!verified)return {status:'blocked'};
 if(missing&&!legacyConfirmation)return {status:'confirm',ending};
 return {status:'eligible',ending,origin:{...verified,storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:S2_START}};
}
export function transitionS2(progress:S2Progress,action:{kind:'advance'}|{kind:'choose';choiceId:string}):S2Progress|null{
 if(progress.storyId!==STORY||progress.seasonId!==SEASON||progress.episodeId!==EPISODE)return null;
 const scene=s2Scenes.get(progress.sceneId);if(!scene||scene.kind==='terminal')return null;
 if(action.kind==='choose'){
   const choice=scene.choices?.find(c=>c.id===action.choiceId&&matches(c.conditions,progress));if(!choice)return null;
   const result=apply(progress,choice);
   if(!s2Scenes.has(choice.nextSceneId))return null;
   return {...result,storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:choice.nextSceneId};
 }
 if(scene.choices?.length)return null;
 const to=next(scene,progress);return to&&s2Scenes.has(to)?{...progress,sceneId:to}:null;
}
export function terminalS2(progress:S2Progress):boolean{return s2Scenes.get(progress.sceneId)?.kind==='terminal';}
export function validS2Record(value:unknown):value is S2Progress{
 if(!value||typeof value!=='object')return false;
 const v=value as S2Progress;
 return v.storyId===STORY&&v.seasonId===SEASON&&v.episodeId===EPISODE&&s2Scenes.has(v.sceneId)&&scores.every(s=>Number.isSafeInteger(v[s]))&&v.flags!==null&&typeof v.flags==='object'&&!Array.isArray(v.flags)&&Object.values(v.flags).every(x=>typeof x==='string'||typeof x==='boolean'||(typeof x==='number'&&Number.isFinite(x)));
}
