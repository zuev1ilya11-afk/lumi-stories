import {useEffect,useState} from 'react';
import {isCompleted,type ReaderProgress} from '../../progress/readerProgress';
import {getEpisodeNumber} from '../../story/episodes';
import {getStoryRuntime} from '../../story/stories';
import type {ProgressDto} from '../../api/types';
import {getPaymentStatus} from '../../api/client';
import {season2Request} from '../../api/season2';
import {lastOnlineSeason2ContinuationRequest as lo2,continuationMatchesPremiere as m2} from '../../api/lastOnlineSeason2Continuation';
import {lastOnlineSeason2Episode3Request as lo3,episode3MatchesEpisode2 as m3} from '../../api/lastOnlineSeason2Episode3';
import {lastOnlineSeason2Episode4Request as lo4,episode4MatchesEpisode3 as m4} from '../../api/lastOnlineSeason2Episode4';
import {lastOnlineSeason2Episode5Request as lo5,episode5MatchesEpisode4 as m5} from '../../api/lastOnlineSeason2Episode5';
import {rosesSeason2Request as r1} from '../../api/rosesSeason2Draft';
import {rosesSeason2ContinuationRequest as r2,continuationMatchesPremiere as rm2} from '../../api/rosesSeason2Continuation';
import {rosesSeason2Episode3Request as r3,episode3MatchesPredecessor as rm3} from '../../api/rosesSeason2Episode3';
import {rosesSeason2Episode4Request as r4,episode4MatchesPredecessor as rm4} from '../../api/rosesSeason2Episode4';
import {rosesSeason2Episode5Request as r5,episode5MatchesPredecessor as rm5} from '../../api/rosesSeason2Episode5';
import {whiteNoiseSeason2Request as w1} from '../../api/whiteNoiseSeason2';
import {whiteNoiseSeason2Episode2Request as w2,matchesE1} from '../../api/whiteNoiseSeason2Episode2';
import {rosesE4ClientCapability} from './rosesE4Gate';
import {rosesE5ClientCapability} from './rosesE5Gate';
import type {LibraryState} from './libraryState';

type ReadState={season:1|2;chapter:number;done:boolean;at:number};
type Step={get:(init:string,action:undefined,signal:AbortSignal)=>Promise<{status:string;current?:ProgressDto;origin?:ProgressDto;completed?:boolean}>;matches?:(origin:ProgressDto,previous:ProgressDto)=>boolean};
const loaders:Record<string,Step[]>={
 'white-noise':[{get:w1},{get:w2,matches:matchesE1}],
 'last-online':[{get:season2Request},{get:lo2,matches:m2},{get:lo3,matches:m3},{get:lo4,matches:m4},{get:lo5,matches:m5}],
 'house-of-black-roses':[{get:r1},{get:r2,matches:rm2},{get:r3,matches:rm3},{get:r4,matches:rm4},{get:r5,matches:rm5}],
};
// The original bootstrap only contains S1 progress. Retrieve S2 in order, and only
// after a finished S1. These are cancellable reads, not episode starts.
async function secondSeason(id:string,limit:number,init:string,signal:AbortSignal) {
 let last:ReadState|undefined,previous:ProgressDto|undefined;
 for(const [index,step] of (loaders[id]??[]).slice(0,limit).entries()){
   if(signal.aborted)return;
   if(id==='house-of-black-roses'&&index>=3){
     const payment=await getPaymentStatus(init,id,'season-2');
     const enabled=index===3?rosesE4ClientCapability(payment.episode4ContinuationAvailable,payment.season1Owned,payment.storyId,payment.seasonId):
        rosesE5ClientCapability(payment.episode5ContinuationAvailable,payment.season1Owned,payment.storyId,payment.seasonId);
     if(!enabled||signal.aborted)break;
   }
   const snap=await step.get(init,undefined,signal);
   if(snap.status!=='ready')break;
   if(!snap.current||snap.current.storyId!==id||snap.current.seasonId!=='season-2'||snap.current.episodeId!==id+'-s2-e'+(index+1)
     ||typeof snap.completed!=='boolean'||(step.matches&&(!previous||!snap.origin||!step.matches(snap.origin,previous))))break;
   previous=snap.current;
   last={season:2,chapter:index+1,done:snap.completed,at:Date.parse(previous.updatedAt??'')||0};
   if(!last.done)break;
 }
 return last;
}
export function useLibraryProgress(rows:ReaderProgress|undefined,init:string|undefined,limits:Record<string,number>,last:LibraryState['last']){
 const [second,setSecond]=useState<Record<string,ReadState>>({});
 const candidates=Object.values(rows??{}).filter(row=>limits[row.storyId]>0&&row.episodeId===getStoryRuntime(row.storyId).episodes.at(-1)?.id&&isCompleted(row));
 const key=JSON.stringify(candidates.map(row=>[row.storyId,limits[row.storyId],row.updatedAt]));
 useEffect(()=>{
    const abort=new AbortController();
    setSecond({});
    if(init)for(const {storyId:id} of candidates){
      void secondSeason(id,limits[id],init,abort.signal).then(result=>{
       if(result&&!abort.signal.aborted)setSecond(prev=>({...prev,[id]:result}));
      }).catch(()=>{/* Signed season menu remains available to retry. */});
    }
    return ()=>abort.abort();
 },[init,key]);
 const result:Record<string,ReadState>={};
 for(const row of Object.values(rows??{})){
    const id=row.storyId,at=Date.parse(row.updatedAt??'')||0;
    const next=candidates.some(c=>c.storyId===id)?second[id]:undefined;
    const current:ReadState=next?{...next,at:next.at||at}:{season:1,chapter:getEpisodeNumber(row.episodeId),done:isCompleted(row),at};
    if(last?.id===id&&last.season===current.season&&last.episode===current.chapter)current.at=Math.max(current.at,last.at);
    result[id]=current;
 }
 return result;
}
