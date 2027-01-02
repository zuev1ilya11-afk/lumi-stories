// @vitest-environment node
import {it,expect} from 'vitest';import {readFileSync,existsSync} from 'node:fs';import {createHash} from 'node:crypto';
import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../story/engine';
import {getStoryRuntime} from '../story/stories';import {validateEpisode,enumeratePaths} from '../story/validator';
import {memoryE5Guard,memoryE5Edges,MEMORY_E5_GRAPH_SHA} from '../../supabase/functions/_shared/memoryE5/contract';
import graph from '../../supabase/functions/_shared/memoryE5/contract.json';
import type {SaveProgressInput,Progress} from '../../supabase/functions/_shared/repository';
import {getSceneBeats,getScenePresentation} from '../features/story/presentation';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../i18n/content';
import {isRewindEpisodeId} from '../../supabase/functions/lumi-api/rewind-targets';
import {createRereadSession} from '../progress/reread';
import {EPISODE_RECAPS} from '../features/shell/episodeRecaps';
import type {StoryState} from '../story/schema';
const story=getStoryRuntime('memory-for-two'),ep=story.episodes[4];const z:StoryState={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
const state=(id:string,s:StoryState):SaveProgressInput=>({storyId:story.id,seasonId:story.seasonId,episodeId:ep.id,sceneId:id,flags:s.flags,junhoScore:s.junhoScore,taeyunScore:s.taeyunScore,truthScore:s.truthScore,riskScore:s.riskScore});const canon=(s:SaveProgressInput):Progress=>({...s,playerId:'p',updatedAt:'2026-12-31T00:00:00Z'});
it('exact E5 authored 79 scenes 201 beats, all native artwork, 452 reviewed locale keys each, SQL graph exact, recap no paid rewind',()=>{
 const raw=readFileSync('src/content/memory-for-two/season-1/episode-5.json'),sha=createHash('sha256').update(raw).digest('hex');expect(sha).toBe('91b46f1088b3cece642b877bdb27b4a265ddd599ecafdc42ea9c6a4e39316cde');
 expect(ep.scenes).toHaveLength(79);expect(validateEpisode(ep)).toEqual([]);const g=JSON.parse(raw.toString());const projected={id:g.id,startSceneId:g.startSceneId,scenes:g.scenes.map((s:any)=>Object.fromEntries(['id','kind','choices','transitions','nextSceneId'].filter(k=>k in s).map(k=>[k,k==='choices'?s[k].map((c:any)=>Object.fromEntries(['id','nextSceneId','conditions','effects'].filter(k=>k in c).map(k=>[k,c[k]]))):s[k]])))};
 expect(projected).toEqual(graph);expect(createHash('sha256').update(JSON.stringify(projected)).digest('hex')).toBe(MEMORY_E5_GRAPH_SHA);expect(JSON.parse(readFileSync('supabase/migrations/20261231170000_lumi_memory_e5_canonical.sql','utf8').split('$graph$')[1])).toEqual(graph.scenes);
 const ru=extractEpisodeStrings(ep);expect(Object.keys(ru)).toHaveLength(452);for(const l of ['en','de','ko']){const pack=JSON.parse(readFileSync('src/i18n/approved/'+ep.id+'.'+l+'.json','utf8'));expect(pack.status).toBe('reviewed');expect(pack.sourceSha256).toBe(sha);const loc=applyEpisodeTranslation(ep,pack);expect(extractEpisodeStrings(loc)).toEqual(pack.strings);expect(applyEpisodeTranslation(loc,{episodeId:ep.id,strings:ru})).toEqual(ep);}
 let beats=0;const arts=new Set<string>();for(const s of ep.scenes)for(const b of getSceneBeats(s)){const p=getScenePresentation(s,b);expect(p.cg&&existsSync('public/'+p.cg),s.id).toBe(true);arts.add(p.cg!);beats++;}expect(beats).toBe(201);expect(arts.size).toBe(192);expect([...arts].filter(a=>a.includes('/ep5/approved/'))).toHaveLength(191);
 expect(isRewindEpisodeId(ep.id)).toBe(false);expect((EPISODE_RECAPS as any)[ep.id]?.number).toBe(5);
});
it('every actual engine edge across representative prior trust/disclosure/memory classes exactly matches CAS and E5 paths keep four distinct endings',()=>{
 let checked=0;const covered=new Set<string>(),endings=new Set<string>();
 for(const mem4_memory of ['bounded','text','closed'])for(const mem4_disclose of ['public','review','sealed'])for(const mem4_rey of ['accountable','evidence','distance'])for(const mem3_custody of ['kael','rey','sealed']){
 const s:StoryState={...z,flags:{mem4_memory,mem4_disclose,mem4_rey,mem3_custody,mem2_rey:'joint',mem2_meeting:'story',mem3_source:'contract',mem4_protect:'rey'}};
 const todo=[state(ep.startSceneId,s)],seen=new Set<string>();while(todo.length){const p=todo.pop()!,key=JSON.stringify(p);if(seen.has(key))continue;seen.add(key);covered.add(p.sceneId);const node=getScene(ep,p.sceneId),actual=memoryE5Edges(p);if(node.kind==='terminal'){expect(actual).toEqual([]);endings.add(node.id);expect(node.id).toBe('mem_ep5_24_'+p.flags.mem5_ending);if(p.flags.mem5_ending==='rey')expect(p.flags.mem5_rey_trust).toBe('confirmed');if(p.flags.mem5_ending==='kael')expect(p.flags.mem5_kael_trust).toBe('confirmed');continue;}
 const st:StoryState={flags:p.flags as StoryState['flags'],junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore};const choices=getAvailableChoices(node,st),expected=choices.length?choices.map(c=>state(c.nextSceneId,applyChoice(st,c))):[state(resolveNextScene(node,st)!,st)];
 for(const n of actual){expect(memoryE5Guard(canon(p),n)).toBe('next');expect(memoryE5Guard(canon(p),{...n,truthScore:n.truthScore+99})).toBeNull();checked++;}
 expect(actual.map(x=>[x.sceneId,x.flags,x.junhoScore,x.taeyunScore,x.truthScore,x.riskScore])).toEqual(expected.map(x=>[x.sceneId,x.flags,x.junhoScore,x.taeyunScore,x.truthScore,x.riskScore]));todo.push(...actual);
 }}
 expect(endings.size).toBe(4);expect(covered.size).toBeGreaterThan(60);expect(checked).toBeGreaterThan(1000);console.log({checked,covered:covered.size});
},30000);
it('four real completed canonical season routes reconstruct five chapters for free reread without changing saved terminal',()=>{
 const e1=enumeratePaths(story.episodes[0],z).find(x=>x.terminal)!;
 const e2=enumeratePaths(story.episodes[1],e1.state).find(x=>x.terminal&&x.state.flags.mem2_rey==='joint')!;
 const e3=enumeratePaths(story.episodes[2],e2.state).find(x=>x.terminal&&x.state.flags.mem3_custody==='kael')!;
 const e4=enumeratePaths(story.episodes[3],e3.state).find(x=>x.terminal&&x.state.flags.mem4_rey==='accountable')!;
 for(const end of ['kael','rey','self','withheld']){
 const r=enumeratePaths(ep,e4.state).find(x=>x.terminal&&x.sceneIds.at(-1)==='mem_ep5_24_'+end)!;expect(r).toBeTruthy();
 const canonical={episodeId:ep.id,sceneId:r.sceneIds.at(-1)!,storyState:r.state};const before=structuredClone(canonical);
 const replay=createRereadSession(story,canonical);expect(replay.episodes).toHaveLength(5);expect(replay.limited).toBe(false);expect(replay.machine.current().sceneId).toBe(story.firstEpisode.startSceneId);expect(canonical).toEqual(before);
 }
},30000);
