// @vitest-environment node
import {it,expect} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';import{createHash,createHmac}from'node:crypto';
import {parseEpisode,type StoryState} from '../story/schema';import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../story/engine';import {validateEpisode} from '../story/validator';import {getStoryRuntime} from '../story/stories';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../i18n/content';import {getSceneBeats,getScenePresentation} from '../features/story/presentation';import {cueForScene} from '../features/audio/sceneAudio';
import {pulseE4Guard,pulseE4Edges,validPulseE4,PULSE_E4_GRAPH_SHA} from '../../supabase/functions/_shared/pulseE4/contract';import graph from '../../supabase/functions/_shared/pulseE4/contract.json';
import {pulseE4Configured,pulseE4Effective,pulseE4SchemaReady,pulseE3ReleaseEnabled} from '../../supabase/functions/lumi-api/continuation-release';
import {handleProgress,createPulseE4Commit,type ProgressRepository} from '../../supabase/functions/lumi-api/routes/progress';import{createPulseE4RewindPreapproval}from'../../supabase/functions/lumi-api/routes/telegram-webhook';
import {isRewindEpisodeId} from '../../supabase/functions/lumi-api/rewind-targets';import {seasonPurchaseEligible,SEASON_PRODUCT_PREFIX} from '../../supabase/functions/lumi-api/routes/payments';
import {createProgressMachine,progressFromDto}from'../progress/model';import{createRereadSession}from'../progress/reread';import type{SaveProgressInput,Progress}from'../../supabase/functions/_shared/repository';
const source='src/content/midnight-pulse/season-1/episode-4.json',raw=readFileSync(source),ep=parseEpisode(JSON.parse(raw.toString())),story=getStoryRuntime('midnight-pulse');
const zero:StoryState={junhoScore:7,taeyunScore:2,truthScore:11,riskScore:-3,flags:{}};
const state=(sceneId:string,s:StoryState=zero):SaveProgressInput=>({storyId:'midnight-pulse',seasonId:'season-1',episodeId:ep.id,sceneId,junhoScore:s.junhoScore,taeyunScore:s.taeyunScore,truthScore:s.truthScore,riskScore:s.riskScore,flags:s.flags});
const canon=(s:SaveProgressInput):Progress=>({...s,playerId:'p',updatedAt:'2026-12-31T00:00:00Z'});
it('binds exact frozen graph, every artwork and all 331 reviewed locale strings; five exact sound events only',()=>{
 expect(validateEpisode(ep)).toEqual([]);expect(ep.scenes).toHaveLength(50);
 const g=JSON.parse(raw.toString());const projected={id:g.id,startSceneId:g.startSceneId,scenes:g.scenes.map((s:any)=>Object.fromEntries(['id','kind','choices','transitions','nextSceneId'].filter(k=>k in s).map(k=>[k,k==='choices'?s[k].map((c:any)=>Object.fromEntries(['id','nextSceneId','conditions','effects'].filter(k=>k in c).map(k=>[k,c[k]]))):s[k]])))};
 expect(projected).toEqual(graph);expect(createHash('sha256').update(JSON.stringify(projected)).digest('hex')).toBe(PULSE_E4_GRAPH_SHA);
 const sql=readFileSync('supabase/migrations/20261231030000_lumi_pulse_e4_canonical.sql','utf8');expect(JSON.parse(sql.split('$graph$')[1])).toEqual(graph.scenes);
 const ru=extractEpisodeStrings(ep);expect(Object.keys(ru)).toHaveLength(331);const sha=createHash('sha256').update(raw).digest('hex');expect(sha).toBe('0a8f41152e6a527bf522efec4f1acfbcbfd186ca61cf3115cb1be00c35f24051');
 for(const lang of ['en','de','ko']){const pack=JSON.parse(readFileSync('src/i18n/approved/'+ep.id+'.'+lang+'.json','utf8'));expect(pack.status).toBe('reviewed');expect(pack.sourceSha256).toBe(sha);const loc=applyEpisodeTranslation(ep,pack);expect(extractEpisodeStrings(loc)).toEqual(pack.strings);expect(applyEpisodeTranslation(loc,{episodeId:ep.id,strings:ru})).toEqual(ep);}
 const effects:string[]=[];let beats=0;const arts=new Set<string>();for(const s of ep.scenes)for(const [i,b]of getSceneBeats(s).entries()){const p=getScenePresentation(s,b);expect(p.cg&&existsSync('public/'+p.cg),s.id+':'+i).toBe(true);arts.add(p.cg!);const cue=cueForScene(story.id,s,p,i);expect(cue.ambient).toBeUndefined();expect(cue.music).toBeTruthy();if(cue.effect){expect(cue.effectBeat).toBe(i);effects.push(s.id+':'+i+'='+cue.effect);expect(existsSync('public/assets/audio/effects/'+cue.effect+'.m4a')).toBe(true);}beats++;}
 expect(beats).toBe(172);expect(arts.size).toBe(147);expect(effects.sort()).toEqual(['e4_offer:5=glass-thud','e4_route_stage:2=footstep','e4_route_stairs:2=door','e4_route_cash:2=door','e4_final:5=tick'].sort());
});
it('all symbolic inherited flag equivalence classes and engine edges are exact, preserve legacy scores and old flags',()=>{
 const domains=new Map<string,Set<unknown>>();for(const s of graph.scenes as any[])for(const c of [...(s.choices??[]),...(s.transitions??[])])for(const x of c.conditions??[]){if(x.flag.startsWith('pulse-e4-'))continue;const v=domains.get(x.flag)??new Set([undefined]);v.add(x.value);domains.set(x.flag,v);}
 let combos:Record<string,unknown>[]=[{}];for(const [k,v]of domains)combos=combos.flatMap(f=>[...v].map(x=>x===undefined?f:{...f,[k]:x}));
 const sceneMap=new Map(ep.scenes.map(s=>[s.id,s]));const reached=new Set<string>();let terminals=0,edges=0;
 for(const flags of combos){
  const origin={...zero,flags:{...flags,legacy:'opaque'}} as StoryState;
  function walk(id:string,s:StoryState,path:Set<string>){
   if(path.has(id))throw Error('cycle');const c=sceneMap.get(id)!;reached.add(id);const p=state(id,s),actual=pulseE4Edges(p);if(c.kind==='terminal'){if(id!=='e4_final'||actual.length)throw Error('bad terminal');terminals++;return;}
   const choices=getAvailableChoices(c,s);const expected=choices.length?choices.map(v=>state(v.nextSceneId,applyChoice(s,v))):[state(resolveNextScene(c,s)!,s)];
   if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('edge mismatch '+id);for(const n of actual){edges++;if(n.junhoScore!==origin.junhoScore||n.riskScore!==origin.riskScore||n.flags.legacy!=='opaque')throw Error('lost inherited state');walk(n.sceneId,n as StoryState,new Set(path).add(id));}
  }
  walk(ep.startSceneId,origin,new Set());
 }
 expect(combos.length).toBeGreaterThan(1);expect(terminals).toBe(combos.length*54);expect(edges).toBeGreaterThan(0);console.log('Pulse E4 exact symbolic prior classes',combos.length,'routes',terminals,'edges',edges,'scenes',reached.size);
},20000);
it('default-off stage, exact old stored terminal, no E2 grandfathering or forged scores, no generic paid E4 rewind',async()=>{
 expect(pulseE4Configured(()=>undefined)).toBe(false);expect(pulseE3ReleaseEnabled(()=>undefined)).toBe(true);expect(pulseE4Effective(true,true,true)).toBe(true);for(const c of [[false,true,true],[true,false,true],[true,true,false]] as const)expect(pulseE4Effective(c[0],c[1],c[2])).toBe(false);
 expect(await pulseE4SchemaReady('https://synthetic.invalid','test',async()=>Response.json('lumi-pulse-e4-canonical-v1'))).toBe(true);expect(await pulseE4SchemaReady('https://synthetic.invalid','test',async()=>Response.json('other'))).toBe(false);
 const prev=canon({...state('e3_end',{...zero,flags:{legacy:'a'}}),episodeId:'midnight-pulse-s1-e3'});const start={...state('e4_drawer'),flags:prev.flags};expect(pulseE4Guard(prev,start)).toBe('next');expect(pulseE4Guard({...prev,sceneId:'e3_cashier'},start)).toBeNull();expect(pulseE4Guard(prev,{...start,truthScore:0})).toBeNull();expect(pulseE4Guard(prev,{...start,flags:{legacy:'b'}})).toBeNull();expect(pulseE4Guard(canon(start),start)).toBe('same');expect(isRewindEpisodeId(ep.id)).toBe(false);for(const i of [1,2,3])expect(isRewindEpisodeId('midnight-pulse-s1-e'+i)).toBe(true);expect(seasonPurchaseEligible('midnight-pulse','season-1',canon(start))).toBe(true);
 let current=prev,owned=false,commitCalls=0,gate=false;
 const token='synthetic-local-pulse-e4',now=1800000000,params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:42,first_name:'Synthetic'})});params.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(token).digest()).update([...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
 const repository:ProgressRepository={getOrCreatePlayer:async()=>({id:'p',telegramUserId:42,season1Owned:false,createdAt:''}),getProgress:async()=>current,saveProgress:async()=>{throw Error('generic write forbidden')},saveEpisodeCheckpoint:async()=>{throw Error('generic checkpoint forbidden')}};
 const req=(input:SaveProgressInput)=>handleProgress(new Request('https://synthetic.invalid/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':params.toString()},body:JSON.stringify(input)}),{botToken:token,nowSeconds:now,repository,pulseE3Enabled:true,pulseE4Enabled:gate,canAccessSeason:async()=>owned,commitPulseE4:async(_,p,n)=>{commitCalls++;if(p!==current)return null;current=canon(n);return current;}});
 expect((await req(start)).status).toBe(409);gate=true;expect((await req(start)).status).toBe(403);owned=true;expect((await req(start)).status).toBe(200);expect((await req(start)).status).toBe(200);expect(commitCalls).toBe(1);expect((await req({...state('e3_end'),episodeId:'midnight-pulse-s1-e3'})).status).toBe(409);expect((await req(state('e4_final'))).status).toBe(409);
 const pending=createPulseE4Commit('https://synthetic.invalid','test',async()=>Response.json({message:'PULSE_E4_REWIND_PENDING'},{status:400}));await expect(pending('p',prev,start)).rejects.toThrow('PULSE_E4_REWIND_PENDING');
});
it('actual canonical free E4 replay locks all alternatives and never writes/changes canonical progress',async()=>{
 const initial=progressFromDto(null,story.firstEpisode);const m=createProgressMachine({episode:story.firstEpisode,episodes:story.episodes,storyId:story.id,seasonId:story.seasonId,initial,save:async v=>v});
 const picks=new Map<string,string>();for(let i=0;i<500;i++){const p=m.current(),e=story.episodes.find(e=>e.id===p.episodeId)!,s=getScene(e,p.sceneId);if(s.kind==='terminal'){if(e.id===ep.id)break;await m.nextEpisode();continue;}const choices=getAvailableChoices(s,p.storyState);if(choices.length){const c=choices.at(-1)!;picks.set(e.id+':'+s.id,c.id);await m.choose(c.id);}else await m.advance();}
 const saved=structuredClone(m.current());expect(saved.episodeId).toBe(ep.id);expect(saved.sceneId).toBe('e4_final');const rr=createRereadSession(story,saved,undefined,ep.id);expect(rr.machine.current().sceneId).toBe(ep.startSceneId);let locked=0;
 for(let i=0;i<100;i++){const p=rr.machine.current(),s=getScene(ep,p.sceneId);if(s.kind==='terminal')break;const choices=getAvailableChoices(s,p.storyState);if(choices.length){const chosen=rr.chosenChoiceId(p)!;expect(chosen).toBe(picks.get(ep.id+':'+s.id));for(const c of choices.filter(c=>c.id!==chosen)){await expect(rr.machine.choose(c.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');locked++;}await rr.machine.choose(chosen);}else await rr.machine.advance();}
 expect(locked).toBe(7);expect(rr.machine.current()).toEqual(saved);expect(m.current()).toEqual(saved);
});
