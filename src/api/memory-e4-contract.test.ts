// @vitest-environment node
import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseEpisode,type StoryState} from '../story/schema';
import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../story/engine';
import {memoryE4Guard,memoryE4Edges,validMemoryE4} from '../../supabase/functions/_shared/memoryE4/contract';
import type {SaveProgressInput,Progress} from '../../supabase/functions/_shared/repository';
const ep=parseEpisode(JSON.parse(readFileSync('src/content/memory-for-two/season-1/episode-4.json','utf8')));
const zero:StoryState={junhoScore:7,taeyunScore:2,truthScore:11,riskScore:-3,flags:{legacy:'a'}};
const state=(sceneId:string,s:StoryState=zero):SaveProgressInput=>({storyId:'memory-for-two',seasonId:'season-1',episodeId:ep.id,sceneId,junhoScore:s.junhoScore,taeyunScore:s.taeyunScore,truthScore:s.truthScore,riskScore:s.riskScore,flags:s.flags});
const canon=(s:SaveProgressInput):Progress=>({...s,playerId:'p',updatedAt:'2026-12-31T00:00:00Z'});
it('only exact stored E3 terminal may start E4, keep inherited flags/scores and reject preseeded E4 flags',()=>{
 const p=canon({...state('mem_ep3_29'),episodeId:'memory-for-two-s1-e3'}),start=state(ep.startSceneId);
 expect(memoryE4Guard(p,start)).toBe('next');expect(memoryE4Guard({...p,sceneId:'mem_ep3_01'},start)).toBeNull();
 expect(memoryE4Guard(p,{...start,truthScore:12})).toBeNull();expect(memoryE4Guard(p,{...start,flags:{legacy:'b'}})).toBeNull();
 expect(memoryE4Guard(p,{...start,storyId:'midnight-pulse'})).toBeNull();expect(memoryE4Guard(p,{...start,seasonId:'season-2'})).toBeNull();
 expect(memoryE4Guard({...p,flags:{...p.flags,mem4_memory:'sealed'}},{...start,flags:{...p.flags,mem4_memory:'sealed'}})).toBeNull();expect(memoryE4Guard(canon(start),start)).toBe('same');expect(memoryE4Guard(canon(start),state('mem_ep4_29'))).toBeNull();
});
it('canonical edges use exact score increments, conditions, ordered graph and preserve prior flags',()=>{
 const classes=new Map<string,Set<unknown>>();for(const s of ep.scenes)for(const e of [...(s.choices??[]),...(s.transitions??[])])for(const x of e.conditions??[]){if(x.kind!=='flagEquals'||x.flag.startsWith('mem4_'))continue;const d=classes.get(x.flag)??new Set([undefined]);d.add(x.value);classes.set(x.flag,d);}
 let prior:Record<string,unknown>[]=[{}];for(const[k,v]of classes)prior=prior.flatMap(f=>[...v].map(x=>x===undefined?f:{...f,[k]:x}));let routes=0,edges=0;const covered=new Set<string>();
 for(const flags of prior){const seen=new Set<string>();function walk(id:string,s:StoryState,path:Set<string>){if(path.has(id))throw Error('cycle');const c=getScene(ep,id),p=state(id,s),key=JSON.stringify(p);if(seen.has(key))return;seen.add(key);covered.add(id);const actual=memoryE4Edges(p);if(c.kind==='terminal'){expect(actual).toEqual([]);routes++;return;}
 const choices=getAvailableChoices(c,s),expected=choices.length?choices.map(v=>state(v.nextSceneId,applyChoice(s,v))):[state(resolveNextScene(c,s)!,s)];if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('edge mismatch '+id);for(const n of actual){edges++;if(memoryE4Guard(canon(p),n)!=='next')throw Error('guard mismatch '+id);if(memoryE4Guard(canon(p),{...n,truthScore:n.truthScore+99})!==null)throw Error('forged score accepted '+id);walk(n.sceneId,n as StoryState,new Set(path).add(id));}}
 walk(ep.startSceneId,{...zero,flags:{...zero.flags,...flags}} as StoryState,new Set());}
 expect(covered.size).toBe(ep.scenes.length);expect(routes).toBeGreaterThan(0);expect(edges).toBeGreaterThan(0);console.log({classes:prior.length,routes,edges,scenes:covered.size});
},30000);
import {createHmac} from 'node:crypto';
import {handleProgress,type ProgressRepository} from '../../supabase/functions/lumi-api/routes/progress';
it('signed direct PUT cannot bypass release gate, season access, canonical edge, or stale E3 guard',async()=>{
 let current=canon({...state('mem_ep3_29'),episodeId:'memory-for-two-s1-e3'}),owned=false,gate=false,commits=0;
 const tok='synthetic-local-memory-e4',now=1800000000,params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:42,first_name:'Synthetic'})});params.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(tok).digest()).update([...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
 const repository:ProgressRepository={getOrCreatePlayer:async()=>({id:'p',telegramUserId:42,season1Owned:false,createdAt:''}),getProgress:async()=>current,saveProgress:async()=>{throw Error('generic write forbidden')},saveEpisodeCheckpoint:async()=>{throw Error('generic checkpoint forbidden')}};
 const call=(input:SaveProgressInput)=>handleProgress(new Request('https://synthetic.invalid/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':params.toString()},body:JSON.stringify(input)}),{botToken:tok,nowSeconds:now,repository,memoryE3Enabled:true,memoryE4Enabled:gate,canAccessSeason:async()=>owned,commitMemoryE4:async(_:string,p:Progress,n:SaveProgressInput)=>{commits++;if(p!==current)return null;current=canon(n);return current;}} as any);
 const start=state(ep.startSceneId);expect((await call(start)).status).toBe(409);gate=true;expect((await call(start)).status).toBe(403);owned=true;expect((await call(start)).status).toBe(200);expect((await call(start)).status).toBe(200);expect(commits).toBe(1);expect((await call({...state('mem_ep3_29'),episodeId:'memory-for-two-s1-e3'})).status).toBe(409);expect((await call(state('mem_ep4_29'))).status).toBe(409);
});
import {createHash} from 'node:crypto';import {existsSync} from 'node:fs';
import graph from '../../supabase/functions/_shared/memoryE4/contract.json';import {MEMORY_E4_GRAPH_SHA} from '../../supabase/functions/_shared/memoryE4/contract';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../i18n/content';import {getSceneBeats,getScenePresentation} from '../features/story/presentation';import {validateEpisode} from '../story/validator';
import {isRewindEpisodeId} from '../../supabase/functions/lumi-api/rewind-targets';import {seasonPurchaseEligible} from '../../supabase/functions/lumi-api/routes/payments';import {memoryE4Configured,memoryE4Effective,memoryE4SchemaReady} from '../../supabase/functions/lumi-api/continuation-release';
it('exact source, graph, all 151 approved artwork slots and 267 reviewed strings in each locale',async()=>{
 const raw=readFileSync('src/content/memory-for-two/season-1/episode-4.json'),sha=createHash('sha256').update(raw).digest('hex');expect(sha).toBe('ee28d08a112a9a48410ed2f79db030ffc4a71409ccf5f9e76683a6b6a779d69c');expect(validateEpisode(ep)).toEqual([]);
 const g=JSON.parse(raw.toString());const projected={id:g.id,startSceneId:g.startSceneId,scenes:g.scenes.map((s:any)=>Object.fromEntries(['id','kind','choices','transitions','nextSceneId'].filter(k=>k in s).map(k=>[k,k==='choices'?s[k].map((c:any)=>Object.fromEntries(['id','nextSceneId','conditions','effects'].filter(k=>k in c).map(k=>[k,c[k]]))):s[k]])))};
 expect(projected).toEqual(graph);expect(createHash('sha256').update(JSON.stringify(projected)).digest('hex')).toBe(MEMORY_E4_GRAPH_SHA);expect(JSON.parse(readFileSync('supabase/migrations/20261231032000_lumi_memory_e4_canonical.sql','utf8').split('$graph$')[1])).toEqual(graph.scenes);
 const ru=extractEpisodeStrings(ep);expect(Object.keys(ru)).toHaveLength(267);for(const lang of ['en','de','ko']){const pack=JSON.parse(readFileSync('src/i18n/approved/'+ep.id+'.'+lang+'.json','utf8'));expect(pack.status).toBe('reviewed');expect(pack.sourceSha256).toBe(sha);const loc=applyEpisodeTranslation(ep,pack);expect(extractEpisodeStrings(loc)).toEqual(pack.strings);expect(applyEpisodeTranslation(loc,{episodeId:ep.id,strings:ru})).toEqual(ep);}
 let beats=0;const arts=new Set<string>();for(const s of ep.scenes)for(const b of getSceneBeats(s)){const p=getScenePresentation(s,b);expect(p.cg&&existsSync('public/'+p.cg),s.id).toBe(true);arts.add(p.cg!);beats++;}expect(beats).toBe(151);expect(arts.size).toBe(134);expect([...arts].filter(a=>a.includes('/ep4/approved/'))).toHaveLength(131);expect([...arts].filter(a=>!a.includes('/ep4/approved/')).sort()).toEqual(['assets/memory-for-two/ep2/northline-lia-phone.webp','assets/memory-for-two/ep2/train-lia-question.webp','assets/memory-for-two/ep3/double.webp']);
 expect(memoryE4Configured(()=>undefined)).toBe(false);expect(memoryE4Effective(true,true,true)).toBe(true);for(const c of [[false,true,true],[true,false,true],[true,true,false]] as const)expect(memoryE4Effective(c[0],c[1],c[2])).toBe(false);expect(await memoryE4SchemaReady('https://synthetic.invalid','test',async()=>Response.json('lumi-memory-e4-canonical-v1'))).toBe(true);
 expect(isRewindEpisodeId(ep.id)).toBe(false);for(const i of [1,2,3])expect(isRewindEpisodeId('memory-for-two-s1-e'+i)).toBe(true);expect(seasonPurchaseEligible('memory-for-two','season-1',canon(state(ep.startSceneId)))).toBe(true);
});
