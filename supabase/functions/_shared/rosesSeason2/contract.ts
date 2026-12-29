// Story-scoped premiere contract; live activation requires the release flag. Projected from exact S1 and S2 graphs.
import raw from './contract.json' with {type:'json'};
import type {Progress} from '../repository.ts';
export const STORY='house-of-black-roses',SEASON='season-2',EPISODE='house-of-black-roses-s2-e1';
export type Ending='adrian'|'lucian'|'self'|'house';
type Score='junhoScore'|'taeyunScore'|'truthScore'|'riskScore';
type Flag=boolean|string|number;
type State=Record<Score,number>&{flags:Record<string,Flag>};
export type RosesS2Progress=State&{storyId:typeof STORY;seasonId:typeof SEASON;episodeId:typeof EPISODE;sceneId:string};
type Condition={kind:'scoreAtLeast';score:Score;value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Effect={kind:'inc';score:Score;by:number}|{kind:'setFlag';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:Effect[]};
type Scene={id:string;kind:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[];nextSceneId?:string};
type Episode={id:string;startSceneId:string;scenes:Scene[]};
const contract=raw as {season1:Episode[];premiere:Episode};
const endings:Record<Ending,string>={adrian:'gothic_ep5_end_adrian',lucian:'gothic_ep5_end_lucian',self:'gothic_ep5_end_self',house:'gothic_ep5_end_house'};
const routes=Object.keys(endings) as Ending[];
const scores:Score[]=['junhoScore','taeyunScore','truthScore','riskScore'];
const empty=():State=>({junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}});
const matches=(list:Condition[]|undefined,state:State)=>!list||list.every(c=>c.kind==='scoreAtLeast'?state[c.score]>=c.value:state.flags[c.flag]===c.value);
const next=(s:Scene,state:State)=>s.kind==='terminal'?undefined:s.transitions?.find(t=>matches(t.conditions,state))?.nextSceneId??s.nextSceneId;
function apply(state:State,c:Choice):State{const n={...state,flags:{...state.flags}};for(const e of c.effects??[]){if(e.kind==='inc')n[e.score]+=e.by;else n.flags[e.flag]=e.value;}return n;}
const s1Maps=contract.season1.map(ep=>new Map(ep.scenes.map(s=>[s.id,s])));
const s2Scenes=new Map(contract.premiere.scenes.map(s=>[s.id,s]));
const knownFlags=new Set<string>();
for(const ep of contract.season1)for(const sc of ep.scenes)for(const c of sc.choices??[])for(const e of c.effects??[])if(e.kind==='setFlag')knownFlags.add(e.flag);
const s2Values=new Map<string,Set<Flag>>([['br2e1_s1_final',new Set(routes)]]);
for(const s of contract.premiere.scenes)for(const c of s.choices??[])for(const e of c.effects??[])if(e.kind==='setFlag'){
 const values=s2Values.get(e.flag)??new Set<Flag>();values.add(e.value);s2Values.set(e.flag,values);
}
const flagsMatch=(a:Record<string,Flag>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
/** Validate persisted signed-account source from S1, not a user-selected ending. Both reused S1 proof flags are write-true-only; pruning by required target remains safe. Missing legacy ending fails closed, never infers from UI. */
export function verifyRosesFinale(source:Progress|null):{ending:Ending;origin:RosesS2Progress}|null{
 if(!source||source.storyId!==STORY||source.seasonId!=='season-1'||source.episodeId!=='house-of-black-roses-s1-e5'||!source.flags||typeof source.flags!=='object'||Array.isArray(source.flags)||!scores.every(s=>Number.isSafeInteger(source[s])))return null;
 const ending=routes.find(r=>endings[r]===source.sceneId);if(!ending||source.flags.gothic_ending!==ending)return null;
 const target:Record<string,unknown>={};for(const k of knownFlags)if(Object.hasOwn(source.flags,k))target[k]=source.flags[k];
 let visited=0;
 function walk(i:number,id:string,state:State):State|null{
  if(++visited>50000)return null;
  const s=s1Maps[i].get(id);if(!s)return null;
  if(s.kind==='terminal'){
   const following=contract.season1[i+1];if(following)return walk(i+1,following.startSceneId,state);
   return id===source!.sceneId&&scores.every(k=>state[k]===source![k])&&flagsMatch(state.flags,target)?state:null;
  }
  if(s.choices?.length){for(const c of s.choices){if(!matches(c.conditions,state)||c.effects?.some(e=>e.kind==='setFlag'&&target[e.flag]!==e.value))continue;const found=walk(i,c.nextSceneId,apply(state,c));if(found)return found;}return null;}
  const to=next(s,state);return to?walk(i,to,state):null;
 }
 if(!walk(0,contract.season1[0].startSceneId,empty()))return null;
 return {ending,origin:{...empty(),flags:{br2e1_s1_final:ending},storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:contract.premiere.startSceneId}};
}
export function validRosesRecord(value:unknown):value is RosesS2Progress{
 if(!value||typeof value!=='object')return false;const v=value as RosesS2Progress;
 return v.storyId===STORY&&v.seasonId===SEASON&&v.episodeId===EPISODE&&s2Scenes.has(v.sceneId)&&scores.every(s=>Number.isSafeInteger(v[s])&&v[s]>=0)&&v.flags!==null&&typeof v.flags==='object'&&!Array.isArray(v.flags)&&routes.includes(v.flags.br2e1_s1_final as Ending)&&Object.entries(v.flags).every(([k,val])=>s2Values.get(k)?.has(val)===true);
}
export function transitionRosesS2(p:RosesS2Progress,action:{kind:'advance'}|{kind:'choose';choiceId:string}):RosesS2Progress|null{
 if(!validRosesRecord(p))return null;const s=s2Scenes.get(p.sceneId);if(!s||s.kind==='terminal')return null;
 if(action.kind==='choose'){const c=s.choices?.find(c=>c.id===action.choiceId&&matches(c.conditions,p));if(!c||!s2Scenes.has(c.nextSceneId))return null;const n={...apply(p,c),storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:c.nextSceneId};return validRosesRecord(n)&&n.flags.br2e1_s1_final===p.flags.br2e1_s1_final?n:null;}
 if(s.choices?.length)return null;const to=next(s,p);return to&&s2Scenes.has(to)?{...p,sceneId:to}:null;
}
export function terminalRosesS2(p:RosesS2Progress):boolean{return validRosesRecord(p)&&s2Scenes.get(p.sceneId)?.kind==='terminal';}
