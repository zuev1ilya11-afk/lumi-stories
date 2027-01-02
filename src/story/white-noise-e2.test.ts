import {describe,it,expect} from 'vitest';
import {existsSync} from 'node:fs';
import {getStoryRuntime} from './stories';
import {validateEpisode,enumeratePaths} from './validator';
import {createProgressMachine,progressFromDto} from '../progress/model';
import {createRereadSession} from '../progress/reread';
import {parseEpisode} from './schema';
import raw from '../content/white-noise/season-1/episode-2.json';
import {cueForScene} from '../features/audio/sceneAudio';
import {getScenePresentation} from '../features/story/presentation';
const story=getStoryRuntime('white-noise'),e1=story.firstEpisode,e2=parseEpisode(raw);
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
const oldPaths=enumeratePaths(e1,zero);
describe('White Noise chapter two',()=>{
 it('exhaustively validates 162 inherited decisions × 42 continuations',()=>{
  expect(validateEpisode(e2)).toEqual([]);
  const visited=new Set<string>(),outcomes=new Set<string>();
  for(const old of oldPaths){
   const paths=enumeratePaths(e2,old.state);
   expect(paths).toHaveLength(42);
   for(const path of paths){
    for(const id of path.sceneIds)visited.add(id);
    const f=path.state.flags;
    for(const [k,v] of Object.entries(old.state.flags))expect(f[k]).toBe(v);
    expect(Object.keys(f).sort()).toEqual(Array.from({length:f.wn_c7==='C'?8:9},(_,i)=>'wn_c'+(i+1)));
    expect(path.sceneIds.includes('wn2_choice9')).toBe(f.wn_c7!=='C');
    expect(path.sceneIds.includes('wn2_c9a')).toBe(f.wn_c9==='A');
    expect(path.sceneIds.includes('wn2_c9b')).toBe(f.wn_c9==='B');
    expect(path.sceneIds.includes('wn2_c9c')).toBe(f.wn_c9==='C');
    expect(path.sceneIds.includes('wn2_reflect_accept')).toBe(f.wn_c9==='A');
    expect(path.sceneIds.includes('wn2_reflect_refuse')).toBe(f.wn_c9==='B');
    expect(path.sceneIds.includes('wn2_reflect_stay')).toBe(f.wn_c9==='C');
    expect(path.terminal).toBe(true);
    expect(path.sceneIds).toContain('wn2_morning_'+String(f.wn_c5).toLowerCase());
    expect(path.sceneIds.filter(id=>/^wn2_morning_[abc]$/.test(id))).toHaveLength(1);
    expect(path.sceneIds).toContain(f.wn_c2==='A'?'wn2_lab_portrait':'wn2_lab_public');
    expect(path.sceneIds.includes('wn2_lab_private')).toBe(f.wn_c2==='B');
    expect(path.sceneIds.includes('wn2_lab_shared')).toBe(f.wn_c2==='C');
    expect(path.sceneIds.includes('wn2_studio_old')).toBe(f.wn_c4==='A');
    expect(path.sceneIds.includes('wn2_evening_known')).toBe(f.wn_c5==='A');
    expect(path.sceneIds.includes('wn2_c7a')).toBe(f.wn_c7==='A');
    expect(path.sceneIds.includes('wn2_pool')).toBe(f.wn_c8==='A');
    expect(path.sceneIds.includes('wn2_home')).toBe(f.wn_c8==='B');
    expect(path.sceneIds.at(-1)).toBe(f.wn_c8==='A'?'wn2_pool_final':'wn2_home_final');
    outcomes.add(JSON.stringify(f));
   }
  }
  expect(visited.size).toBe(e2.scenes.length);
  expect(outcomes.size).toBe(6804);
 },60000);
 it('continues at chapter two with exact inherited flags',async()=>{
  const terminal=oldPaths[0].state;
  const initial=progressFromDto({storyId:story.id,seasonId:story.seasonId,episodeId:e1.id,sceneId:'wn_end',...terminal,updatedAt:'2026-12-29T00:00:00Z'},e1);
  const saves:unknown[]=[];
  const m=createProgressMachine({episode:e1,episodes:story.episodes,storyId:story.id,seasonId:story.seasonId,initial,save:async dto=>{saves.push(dto);return dto;}});
  await m.nextEpisode();
  expect(m.current().episodeId).toBe(e2.id);
  expect(m.current().sceneId).toBe(e2.startSceneId);
  expect(m.current().storyState).toEqual(terminal);
  expect(saves).toHaveLength(1);
 });
 it('rereads both chapters on the exact canonical route including every alternate endpoint',async()=>{
  for(const old of [oldPaths[0],oldPaths[oldPaths.length-1]]) for(const path of enumeratePaths(e2,old.state)){
   const final=progressFromDto({storyId:story.id,seasonId:story.seasonId,episodeId:e2.id,sceneId:path.sceneIds.at(-1)!,...path.state,updatedAt:'2026-12-29T00:00:00Z'},e2);
   const session=createRereadSession(story,final);
   expect(session.episodes).toEqual(story.episodes.slice(0,2));
   for(const route of [old.sceneIds,path.sceneIds]){
    for(const id of route.slice(0,-1)){
     expect(session.machine.current().sceneId).toBe(id);
     const choice=session.chosenChoiceId(session.machine.current());
     if(choice){await expect(session.machine.choose('alternative')).rejects.toThrow('CANONICAL_CHOICE_LOCKED'); await session.machine.choose(choice);}
     else await session.machine.advance();
    }
    expect(session.machine.current().sceneId).toBe(route.at(-1));
    if(route===old.sceneIds)await session.machine.nextEpisode();
   }
   expect(session.machine.current().storyState).toEqual(path.state);
  }
 });
 it('has a real, local CG for every shot and no remote cutaway to the pool',()=>{
  for(const scene of e2.scenes){
   for(const p of [scene.presentation,...(scene.beats??[]).map(b=>b.presentation)]){
    expect(p?.cg&&existsSync('public/'+p.cg),scene.id).toBe(true);
    if(scene.id.startsWith('wn2_home'))expect(p?.cg).not.toContain('pool-');
    if(scene.id!=='wn2_c7a')expect(p?.cg).not.toContain('studio-kiss');
    expect(p?.cg).not.toContain('apartment-kiss');
   }
  }
 });
 it('uses score-only in quiet home and pool conversations, with effects reserved for explicit beats',()=>{
  for(const scene of e2.scenes){
   for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
    const cue=cueForScene(story.id,scene,getScenePresentation(scene,scene.beats?.[i]),i);
    if(scene.id.startsWith('wn2_home'))expect(cue.ambient).toBeUndefined();
    if(scene.id==='wn2_pool'&&i===0)expect(cue.ambient).toBeUndefined();
    if(scene.id==='wn2_pool_debt')expect(cue.ambient).toBeUndefined();
   }
  }
 });
});
