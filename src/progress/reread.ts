import {applyChoice,getAvailableChoices,getScene,resolveNextScene} from '../story/engine';
import type {StoryRuntime} from '../story/stories';
import type {Episode,FlagValue,ScoreName,StoryState} from '../story/schema';
import {createProgressMachine,progressFromDto,type ProgressState} from './model';
import {projectRereadLegacyAliases} from './legacyEpisode2';

/** Only previously completed chapters of the currently loaded story may be reread. */
export function completedEpisodes(story:StoryRuntime,canonical:ProgressState):readonly Episode[]{
  const index=story.episodes.findIndex(e=>e.id===canonical.episodeId);
  if(index<0)return [];
  const current=story.episodes[index];
  const terminal=current.scenes.find(s=>s.id===canonical.sceneId)?.kind==='terminal';
  return story.episodes.slice(0,index+(terminal?1:0));
}

const SCORES:readonly ScoreName[]=['junhoScore','taeyunScore','truthScore','riskScore'];
const MAX_STATES=50_000;
type Decision={sceneId:string;choiceId:string};
const sameFlags=(a:Record<string,FlagValue>,b:Record<string,FlagValue>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&b[k]===v);
const sameState=(a:StoryState,b:StoryState)=>SCORES.every(k=>a[k]===b[k])&&sameFlags(a.flags,b.flags);
const sameDecisions=(a:Decision[],b:Decision[])=>a.length===b.length&&a.every((d,i)=>d.sceneId===b[i].sceneId&&d.choiceId===b[i].choiceId);
const validState=(s:StoryState)=>!!s&&SCORES.every(k=>Number.isSafeInteger(s[k]))&&!!s.flags&&typeof s.flags==='object'&&!Array.isArray(s.flags)&&Object.values(s.flags).every(v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));

/**
 * A checkpoint is not an event log. Prove a matching path through the canonical
 * graph, and preserve only complete chapters whose exact choices are common
 * to EVERY matching path. This deliberately fails closed for legacy unknowns,
 * impossible snapshots, cycles, and search bounds. Single-writer flag values
 * and monotone scores prune the search before branching.
 */
function recover(story:StoryRuntime,canonical:ProgressState,initial:ProgressState,completed:number):Decision[][]|null{
 const targetIndex=story.episodes.findIndex(e=>e.id===canonical.episodeId);
 if(targetIndex<0||!validState(initial.storyState)||!validState(canonical.storyState))return null;
 const episodes=story.episodes.slice(0,targetIndex+1);
 if(initial.episodeId!==episodes[0].id||initial.sceneId!==episodes[0].startSceneId)return null;
 const maps=episodes.map(e=>new Map(e.scenes.map(s=>[s.id,s])));
 if(!maps[targetIndex].has(canonical.sceneId))return null;
 const writers=new Map<string,Set<string>>();
 const monotone=Object.fromEntries(SCORES.map(k=>[k,{nonnegative:true,nonpositive:true}])) as Record<ScoreName,{nonnegative:boolean;nonpositive:boolean}>;
 for(const episode of episodes)for(const scene of episode.scenes)for(const choice of scene.choices??[])for(const effect of choice.effects??[]){
  if(effect.kind==='setFlag'){
   const set=writers.get(effect.flag)??new Set<string>();set.add(`${episode.id}:${scene.id}`);writers.set(effect.flag,set);
  }else{
   if(effect.by<0)monotone[effect.score].nonnegative=false;
   if(effect.by>0)monotone[effect.score].nonpositive=false;
  }
 }
 const target=structuredClone(canonical.storyState);
 if(story.id==='last-online'&&story.seasonId==='season-1'){
  // Only documented aliases created by normalizeEpisode2Progress and proven
  // redundant with its mapped canonical values are removed. Unknown flags
  // stay in the comparison and can block replay.
  target.flags=projectRereadLegacyAliases(target.flags,new Set(writers.keys()));
  // Older saves can lack this redundant marker. The persisted E5 terminal ID
  // itself records the ending; exact scores/other flags and uniqueness still
  // must be proved. The saved progress is never changed.
  if(canonical.episodeId==='last-online-s1-e5'&&!Object.hasOwn(target.flags,'ep5_ending')){
   const ending=/^ep5_end_(junho|taeyun|self)$/.exec(canonical.sceneId)?.[1];
   if(ending)target.flags.ep5_ending=ending;
  }
 }
 let common:Decision[][]|null=null,visitCount=0,unsafe=false;
 const history:Decision[][]=episodes.map(()=>[]);
 const active=new Set<string>();
 function walk(ei:number,id:string,state:StoryState):void{
  if(unsafe||common?.length===0)return;
  if(++visitCount>MAX_STATES){unsafe=true;return;}
  if(SCORES.some(k=>(monotone[k].nonnegative&&state[k]>target[k])||(monotone[k].nonpositive&&state[k]<target[k])))return;
  const scene=maps[ei].get(id);
  const key=`${ei}:${id}`;
  if(!scene||active.has(key)){unsafe=true;return;}
  if(ei===targetIndex&&id===canonical.sceneId){
   if(sameState(state,target)){
    const prefix=history.slice(0,completed);
    if(common===null)common=prefix.map(choices=>choices.map(d=>({...d})));
    else{let k=0;while(k<common.length&&sameDecisions(common[k],prefix[k]))k++;common=common.slice(0,k);}
   }
   return;
  }
  active.add(key);
  try{
   if(scene.kind==='terminal'){
    if(ei<targetIndex)walk(ei+1,episodes[ei+1].startSceneId,state);
    return;
   }
   if(scene.choices?.length){
    const choices=getAvailableChoices(scene,state);
    for(const choice of choices){
     if(choice.effects?.some(effect=>effect.kind==='setFlag'&&writers.get(effect.flag)?.size===1&&(!Object.hasOwn(target.flags,effect.flag)||target.flags[effect.flag]!==effect.value)))continue;
     history[ei].push({sceneId:id,choiceId:choice.id});
     walk(ei,choice.nextSceneId,applyChoice(state,choice));
     history[ei].pop();
     if(unsafe||common?.length===0)return;
    }
    return;
   }
   const to=resolveNextScene(scene,state);if(to)walk(ei,to,state);
  }finally{active.delete(key);}
 }
 walk(0,initial.sceneId,initial.storyState);
 return unsafe?null:common;
}

/** Local, canonical replay. Alternative choices can neither mutate the server
 * nor traverse the local graph; even direct machine.choose/advance calls guard. */
export function createRereadSession(story:StoryRuntime,canonical:ProgressState,origin?:ProgressState,startEpisodeId?:string){
  const completed=completedEpisodes(story,canonical);
  if(completed.length===0)throw new Error('NO_COMPLETED_EPISODES');
  // Season two is authoritative and separately initialized by the server, not
  // from an empty S1 state. Missing origin is not permission to guess.
  if((story.seasonId==='season-1'&&origin)||(story.seasonId!=='season-1'&&!origin))throw new Error('CANONICAL_ROUTE_UNRECOVERABLE');
  const initial=structuredClone(origin??progressFromDto(null,story.firstEpisode));
  const verified=recover(story,canonical,initial,completed.length);
  if(!verified?.length)throw new Error('CANONICAL_ROUTE_UNRECOVERABLE');
  const episodes=completed.slice(0,verified.length);
  // Only a verified S1 prefix can supply the state at an earlier chapter.
  // Advance transitions carry state unchanged; only choices have effects.
  const start=startEpisodeId===undefined?0:episodes.findIndex(e=>e.id===startEpisodeId);
  if(start<0||(startEpisodeId!==undefined&&story.seasonId!=='season-1'))throw new Error('CANONICAL_ROUTE_UNRECOVERABLE');
  let entryState=initial.storyState;
  for(let i=0;i<start;i++){
    for(const decision of verified[i]){
      const scene=getScene(episodes[i],decision.sceneId);
      const choice=getAvailableChoices(scene,entryState).find(c=>c.id===decision.choiceId);
      if(!choice)throw new Error('CANONICAL_ROUTE_UNRECOVERABLE');
      entryState=applyChoice(entryState,choice);
    }
  }
  const entry=episodes[start];
  function chosenChoiceId(progress:ProgressState):string|undefined{
    const index=episodes.findIndex(e=>e.id===progress.episodeId);
    return verified![index]?.find(d=>d.sceneId===progress.sceneId)?.choiceId;
  }
  const local=createProgressMachine({
    episode:entry,episodes,storyId:story.id,seasonId:story.seasonId,
    initial:start===0?initial:{episodeId:entry.id,sceneId:entry.startSceneId,storyState:entryState},
    save:async dto=>dto,
  });
  const machine={...local,
    choose(choiceId:string){
      if(chosenChoiceId(local.current())!==choiceId)return Promise.reject(new Error('CANONICAL_CHOICE_LOCKED'));
      return local.choose(choiceId);
    },
    advance(){
      const p=local.current(),e=episodes.find(e=>e.id===p.episodeId)!;
      if(getScene(e,p.sceneId).choices?.length)return Promise.reject(new Error('CANONICAL_CHOICE_REQUIRED'));
      return local.advance();
    },
  };
  return {episodes,machine,chosenChoiceId,limited:episodes.length<completed.length};
}
