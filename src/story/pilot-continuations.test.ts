// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {getStoryRuntime} from './stories';
import {getStoryCatalogEntry} from './catalog';
import {enumeratePaths,validateEpisode} from './validator';
import {pilotPublishedSceneIds} from '../../supabase/functions/lumi-api/pilot-episodes';
import {createProgressMachine} from '../progress/model';
import type {ProgressDto} from '../api/types';

const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
describe('two exact published pilot chapters',()=>{
 for(const storyId of ['memory-for-two','midnight-pulse'] as const)it(storyId+' preserves actual E1 ending state into E2 and forbids unauthored episodes',async()=>{
   const r=getStoryRuntime(storyId),cat=getStoryCatalogEntry(storyId),e2=r.episodes[1];
   expect(cat.episodes.filter(e=>e.id).map(e=>e.id)).toEqual(r.episodes.map(e=>e.id));
   expect(r.episodes).toHaveLength(storyId==='memory-for-two'?3:2);expect(cat.pilot).toBe(true);
   expect([...pilotPublishedSceneIds(storyId)].sort()).toEqual(e2.scenes.map(s=>s.id).sort());
   expect(validateEpisode(e2)).toEqual([]);
   const ends=enumeratePaths(r.firstEpisode,zero).filter(x=>x.terminal);expect(ends.length).toBeGreaterThan(1);
   for(const ending of [ends[0],ends[Math.floor(ends.length/2)],ends.at(-1)!]){
     const initial={episodeId:r.firstEpisode.id,sceneId:ending.sceneIds.at(-1)!,storyState:ending.state};
     let saved:ProgressDto|undefined;
     const m=createProgressMachine({episode:r.firstEpisode,episodes:r.episodes,storyId,seasonId:'season-1',initial,save:async x=>(saved=x)});
     const next=await m.nextEpisode();
     expect(next.episodeId).toBe(e2.id);expect(next.sceneId).toBe(e2.startSceneId);expect(next.storyState).toEqual(initial.storyState);expect(saved?.flags).toEqual(ending.state.flags);
     const outcomes=enumeratePaths(e2,next.storyState);expect(outcomes.length).toBe(storyId==='memory-for-two'?81:54);expect(outcomes.every(x=>x.terminal)).toBe(true);
   }
 });
});
