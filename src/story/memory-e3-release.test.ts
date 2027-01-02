import {describe,it,expect} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEpisode} from './schema';
import {enumeratePaths,validateEpisode} from './validator';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../i18n/content';
import {createRereadSession} from '../progress/reread';
import e1raw from '../content/memory-for-two/season-1/episode-1.json';
import e2raw from '../content/memory-for-two/season-1/episode-2.json';
import e3raw from '../content/memory-for-two/season-1/episode-3.json';
import type {StoryRuntime} from './stories';
const ep=[e1raw,e2raw,e3raw].map(parseEpisode),e3=ep[2];
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
describe('Memory E3 isolated release',()=>{
 it('graph and all carried forward routes remain complete',()=>{
  expect(validateEpisode(e3)).toEqual([]);
  const seeds=new Map<string,ReturnType<typeof enumeratePaths>[number]['state']>();
  for(const first of enumeratePaths(ep[0],zero)){
   for(const second of enumeratePaths(ep[1],first.state)){
    const key=String(second.state.flags.mem2_registry)+':'+String(second.state.flags.mem_disclosure);
    if(!seeds.has(key))seeds.set(key,second.state);
   }
  }
  expect(seeds.size).toBe(9);
  const reach=new Set<string>();
  for(const seed of seeds.values()){
   const p=enumeratePaths(e3,seed);expect(p).toHaveLength(81);expect(p.every(v=>v.terminal)).toBe(true);
   expect(new Set(p.map(v=>JSON.stringify(v.state.flags))).size).toBe(81);
   for(const path of p){path.sceneIds.forEach(x=>reach.add(x));for(const [k,v] of Object.entries(seed.flags))expect(path.state.flags[k]).toBe(v);}
  }
  expect(reach.size).toBe(e3.scenes.length);
  console.log('729 complete adaptive paths; 40 scenes reached');
 });
 it('all locales match the exact current source and all extracted text fields',()=>{
   const sha=createHash('sha256').update(readFileSync('src/content/memory-for-two/season-1/episode-3.json')).digest('hex');
   for(const lang of ['en','de','ko']){
    const pack=JSON.parse(readFileSync('src/i18n/approved/memory-for-two-s1-e3.'+lang+'.json','utf8'));
    expect(pack.sourceSha256).toBe(sha);expect(pack.status).toBe('reviewed');
    expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(e3)).sort());
    const translated=applyEpisodeTranslation(e3,pack);
    expect(extractEpisodeStrings(translated)).toEqual(pack.strings);
    expect(translated.scenes.map(s=>s.choices?.map(c=>c.effects))).toEqual(e3.scenes.map(s=>s.choices?.map(c=>c.effects)));
   }
 });
 it('all scene and beat assets exist; the image of the doubled Lia never appears before beat 3',()=>{
   for(const s of e3.scenes){
    expect(existsSync('public/'+s.presentation?.cg)).toBe(true);
    for(const [i,b] of (s.beats??[]).entries()){
     expect(existsSync('public/'+b.presentation?.cg)).toBe(true);
     if(b.presentation?.cg?.endsWith('/double.webp'))expect(s.id==='mem_ep3_29'||s.id==='mem_ep3_28'&&i>=3).toBe(true);
    }
   }
 });
 it('canonical reread reconstructs and locks every E3 choice across representative terminal routes',async()=>{
   const runtime={id:'memory-for-two',seasonId:'season-1',firstEpisode:ep[0],episodes:ep,free:false} as StoryRuntime;
   const a=enumeratePaths(ep[0],zero);
   for(const i of [0,Math.floor(a.length/2),a.length-1]){
    const b=enumeratePaths(ep[1],a[i].state);
    const c=enumeratePaths(e3,b[i%b.length].state);
    for(const k of [0,40,80]){
     const target=c[k];
     const canonical={episodeId:e3.id,sceneId:target.sceneIds.at(-1)!,storyState:target.state,revision:0};
     const session=createRereadSession(runtime,canonical);
     expect(session.limited).toBe(false);expect(session.episodes).toHaveLength(3);
     let guard=0;
     while(guard++<300){
      const p=session.machine.current(),e=ep.find(x=>x.id===p.episodeId)!,s=e.scenes.find(x=>x.id===p.sceneId)!;
      if(s.choices?.length){
       const chosen=session.chosenChoiceId(p)!;expect(chosen).toBeTruthy();
       const wrong=s.choices.find(c=>c.id!==chosen)!;
       await expect(session.machine.choose(wrong.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');
       await session.machine.choose(chosen);
      }else if(s.kind==='terminal'){
       if(p.episodeId===e3.id){expect(p.storyState).toEqual(target.state);break;}
       await session.machine.nextEpisode();
      }else await session.machine.advance();
     }
     expect(guard).toBeLessThan(300);
    }
   }
 });
});
import {pilotPublishedSceneIds,pilotEpisodeGuard,pilotPurchaseEligible} from '../../supabase/functions/lumi-api/pilot-episodes';
import {EPISODE_REWIND_TARGETS} from '../../supabase/functions/lumi-api/rewind-targets';
import {getStoryRuntime} from './stories';
it('registered production-shaped graph and backend exact IDs share the same source, not a draft alias',()=>{
 const r=getStoryRuntime('memory-for-two');expect(r.episodes[2]).toEqual(e3);
 expect([...pilotPublishedSceneIds(r.id as 'memory-for-two',e3.id)].sort()).toEqual(e3.scenes.map(s=>s.id).sort());
 expect(pilotPublishedSceneIds('memory-for-two','memory-for-two-s1-e4')).toEqual([]);
 expect(EPISODE_REWIND_TARGETS[e3.id as 'memory-for-two-s1-e3']).toEqual({storyId:r.id,seasonId:r.seasonId,index:2,startSceneId:e3.startSceneId,terminalSceneIds:['mem_ep3_29']});
 const e2state={storyId:r.id,seasonId:r.seasonId,episodeId:r.episodes[1].id,sceneId:'mem_ep2_29',junhoScore:2,taeyunScore:1,truthScore:3,riskScore:0,flags:{mem2_registry:'masked'}};
 const prev={...e2state,playerId:'synthetic',updatedAt:''};
 const input={...e2state,episodeId:e3.id,sceneId:e3.startSceneId};
 expect(pilotEpisodeGuard(input,prev).allowed).toBe(true);
 expect(pilotEpisodeGuard({...input,flags:{}},prev).allowed).toBe(false);
 expect(pilotEpisodeGuard({...input,sceneId:'mem_ep3_29'},prev).allowed).toBe(false);
 expect(pilotPurchaseEligible(r.id,{...prev,...input})).toBe(true);
});

import {cueForScene,correctVisualWeather} from '../features/audio/sceneAudio';
import {getScenePresentation} from '../features/story/presentation';
it('all E3 beats retain the score; only real weather and exact authored event cues',()=>{
 const expected:Record<string,string>={'mem_ep3_01_case3:0':'phone','mem_ep3_01_after:0':'phone','mem_ep3_04:0':'chime','mem_ep3_17:2':'phone','mem_ep3_21:1':'thud','mem_ep3_28:0':'chime','mem_ep3_28:4':'footstep','mem_ep3_29:0':'phone'};
 let count=0;for(const s of e3.scenes)for(const [i,b] of s.beats!.entries()){
  const p=getScenePresentation(s,b),cue=cueForScene('memory-for-two',s,p,i);
  expect(cue.music).toBeTruthy();expect(cue.effect).toBe(expected[s.id+':'+i]);
  if(p.location?.includes('оранжерея')){expect(cue.ambient).toBe('rain-indoor');expect(correctVisualWeather(p,cue.ambient).ambient).not.toBe('rain');}
  if(p.location?.includes('северный корпус')||p.location?.includes('зимний двор'))expect(cue.ambient).toBe('rain');
  if(p.location?.includes('комната')||p.location?.includes('холл')||p.location?.includes('резервное хранение'))expect(cue.ambient).toBeUndefined();
  count++;
 }expect(count).toBe(171);
});
