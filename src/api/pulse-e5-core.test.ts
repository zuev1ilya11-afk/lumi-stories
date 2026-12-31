// @vitest-environment node
import {it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';import{createHash,createHmac}from'node:crypto';
import {parseEpisode,type StoryState} from '../story/schema';
import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../story/engine';
import {getStoryRuntime} from '../story/stories';
import {enumeratePaths} from '../story/validator';
import {createRereadSession} from '../progress/reread';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../i18n/content';
import {pulseE5Guard,pulseE5Edges,validPulseE5Ancestry,PULSE_E5_GRAPH_SHA} from '../../supabase/functions/_shared/pulseE5/contract';
import graph from '../../supabase/functions/_shared/pulseE5/contract.json';
import {pulseE5Configured,pulseE5Effective,pulseE5SchemaReady} from '../../supabase/functions/lumi-api/continuation-release';
import {isRewindEpisodeId} from '../../supabase/functions/lumi-api/rewind-targets';
import {handleAdminPrices} from '../../supabase/functions/lumi-api/routes/admin-prices';
import {SEASON_PRICE_CATALOG} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import type{SaveProgressInput,Progress}from'../../supabase/functions/_shared/repository';
const source=readFileSync('src/content/midnight-pulse/season-1/episode-5.json'),ep=parseEpisode(JSON.parse(source.toString()));
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const values:Record<string,string[]>={'pulse-e3-bond':['friends','mara','noel'],'pulse-e3-proof':['nika','leya','splice'],'pulse-e4-double':['separate','memory'],'pulse-e4-route':['stage','stairs','cash'],'pulse-e4-strategy':['dispute','inventory','guests'],'pulse-e4-workers':['mara','noel','both']};
const seeds=Object.entries(values).reduce<Record<string,unknown>[]>((a,[k,v])=>a.flatMap(x=>v.map(t=>({...x,[k]:t}))),[{}]);
const origin=(flags:Record<string,unknown>):StoryState=>({junhoScore:7,taeyunScore:2,truthScore:11,riskScore:-3,flags:{...flags,legacy:'opaque'}});
const state=(id:string,s:StoryState):SaveProgressInput=>({storyId:'midnight-pulse',seasonId:'season-1',episodeId:ep.id,sceneId:id,junhoScore:s.junhoScore,taeyunScore:s.taeyunScore,truthScore:s.truthScore,riskScore:s.riskScore,flags:s.flags});
const prev=(s:StoryState):Progress=>({...state('e4_final',s),episodeId:'midnight-pulse-s1-e4',playerId:'synthetic',updatedAt:'2026-12-31T00:00:00Z'});
it('binds exact frozen V6 semantic source and embedded SQL, with all original text and three locale keysets, not partial art',()=>{
 // Art and scoped presentation may change; exact reviewed V6 textual fields must not.
 expect(sha(JSON.stringify(extractEpisodeStrings(ep)))).toBe('230d48c1f2bf48e1956f885662794b19a93094b1440175cc4fa3df3bc60a7f7f');
 expect(ep.scenes).toHaveLength(75);expect(ep.scenes.reduce((n,s)=>n+(s.beats?.length??0),0)).toBe(203);
 const project={id:ep.id,startSceneId:ep.startSceneId,scenes:ep.scenes.map(s=>Object.fromEntries(['id','kind','choices','transitions','nextSceneId'].filter(k=>Object.hasOwn(s,k)).map(k=>[k,(s as any)[k]])))};
 expect(project).toEqual(graph);expect(sha(JSON.stringify(graph))).toBe(PULSE_E5_GRAPH_SHA);
 const files=readdirSync('supabase/migrations').filter(x=>x.endsWith('_lumi_pulse_e5_canonical.sql'));expect(files).toHaveLength(1);const sql=readFileSync('supabase/migrations/'+files[0],'utf8');
 const embedded=sql.match(/\$graph\$(.*?)\$graph\$/s)?.[1];expect(JSON.parse(embedded!)).toEqual(graph.scenes);
 const src=extractEpisodeStrings(ep);expect(Object.keys(src)).toHaveLength(425);
 for(const l of ['en','de','ko']){const pack=JSON.parse(readFileSync('src/i18n/approved/'+ep.id+'.'+l+'.json','utf8'));expect(pack.sourceSha256).toBe(sha(source));expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(src).sort());expect(pack.status).toBe('reviewed');const translated=applyEpisodeTranslation(ep,pack);expect(extractEpisodeStrings(translated)).toEqual(pack.strings);const semantic=(e:typeof ep)=>e.scenes.map(s=>({id:s.id,kind:s.kind,nextSceneId:s.nextSceneId,transitions:s.transitions,choices:s.choices?.map(({text,...c})=>c)}));expect(semantic(translated)).toEqual(semantic(ep));}
 expect(isRewindEpisodeId(ep.id)).toBe(false);
});
it('all 486 exact prior flag classes yield the same 196830 backend and actual story-engine routes, with independent major outcomes',()=>{
 expect(seeds).toHaveLength(486);const terminals:Record<string,number>={},outcomes:Record<string,number>={},seen=new Set<string>();let routes=0,steps=0;
 for(const f of seeds){const start=origin(f);expect(validPulseE5Ancestry(start.flags)).toBe(true);expect(pulseE5Guard(prev(start),state(ep.startSceneId,start))).toBe('next');
 const walk=(id:string,s:StoryState,path:Set<string>)=>{
  if(path.has(id))throw Error('cycle '+id);seen.add(id);const scene=getScene(ep,id);const actual=pulseE5Edges(state(id,s));
  if(scene.kind==='terminal'){if(actual.length)throw Error('terminal edge');routes++;terminals[id]=(terminals[id]??0)+1;const outcome=String(s.flags['pulse-e5-resolution']);outcomes[outcome]=(outcomes[outcome]??0)+1;if(id!=='e5_24_'+s.flags['pulse-e5-ending'])throw Error('terminal flag mismatch');for(const prefix of ['e5_resolution_dawn_','e5_resolution_end_']){if(!path.has(prefix+outcome)||['destroy','contract','sacrifice'].some(x=>x!==outcome&&path.has(prefix+x)))throw Error('outcome leakage '+outcome);}const intent=s.flags['pulse-e5-resolution-intent'];if(path.has('e5_sacrifice_confirm')!==(intent==='sacrifice')||path.has('e5_sacrifice_action')!==(outcome==='sacrifice')||path.has('e5_destroy_action')!==(outcome==='destroy')||path.has('e5_contract_terms')!==(outcome==='contract'))throw Error('mechanism leakage '+outcome);return;}
  const choices=getAvailableChoices(scene,s);const expected=choices.length?choices.map(c=>state(c.nextSceneId,applyChoice(s,c))):[state(resolveNextScene(scene,s)!,s)];
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('actual/backend edge mismatch '+id);for(const n of actual){steps++;if(n.junhoScore!==7||n.riskScore!==-3||n.flags.legacy!=='opaque'||Object.entries(f).some(([k,v])=>n.flags[k]!==v))throw Error('inherited flag/score changed');walk(n.sceneId,n as StoryState,new Set(path).add(id));}
 };walk(ep.startSceneId,start,new Set());}
 expect(routes).toBe(196830);expect(seen.size).toBe(75);expect(terminals).toEqual({'e5_24_friends':65610,'e5_24_mara':65610,'e5_24_noel':65610});expect(outcomes).toEqual({destroy:78732,contract:78732,sacrifice:39366});console.log('E5 exact backend-engine',routes,'routes',steps,'edges');
},120000);
it('fail closed when relevant legacy ancestry is missing or unsupported and never allow E5 decision flags before the start',()=>{
 const s=origin(seeds[0]);const a=state(ep.startSceneId,s);
 for(const k of Object.keys(values)){const missing={...s.flags};delete missing[k];expect(validPulseE5Ancestry(missing)).toBe(false);expect(pulseE5Guard(prev({...s,flags:missing}),{...a,flags:missing})).toBeNull();const invalid={...s.flags,[k]:'unsupported'};expect(pulseE5Guard(prev({...s,flags:invalid}),{...a,flags:invalid})).toBeNull();}
 for(const f of ['pulse-e5-dawns','pulse-e5-double','pulse-e5-ending','pulse-e5-proof','pulse-e5-resolution','pulse-e5-resolution-intent']){const bad={...s.flags,[f]:'forged'};expect(pulseE5Guard(prev({...s,flags:bad}),{...a,flags:bad})).toBeNull();}
 expect(pulseE5Guard({...prev(s),sceneId:'e4_drawer'},a)).toBeNull();expect(pulseE5Guard({...prev(s),episodeId:'midnight-pulse-s1-e3',sceneId:'e3_end'},a)).toBeNull();expect(pulseE5Guard(prev(s),{...a,truthScore:12})).toBeNull();expect(pulseE5Guard(prev(s),{...a,sceneId:'e5_24_noel'})).toBeNull();
});
it('E5 gate default off, prior E4 required, exact readiness marker only',async()=>{
 expect(pulseE5Configured(()=>undefined)).toBe(false);expect(pulseE5Configured(k=>k==='LUMI_PULSE_E5_ENABLED'?'true':undefined)).toBe(true);
 expect(pulseE5Effective(true,true,false)).toBe(false);expect(pulseE5Effective(false,true,true)).toBe(false);expect(pulseE5Effective(true,false,true)).toBe(false);expect(pulseE5Effective(true,true,true)).toBe(true);
 expect(await pulseE5SchemaReady('https://synthetic.invalid','synthetic',async()=>new Response(JSON.stringify('lumi-pulse-e5-canonical-v1')))).toBe(true);
 expect(await pulseE5SchemaReady('https://synthetic.invalid','synthetic',async()=>new Response(JSON.stringify('lumi-pulse-e4-canonical-v1')))).toBe(false);
});

it('sacrifice is a separate informed choice and both nonpayment fallbacks remain explicit; personal outcome is separate',()=>{
 const resolution=getScene(ep,'e5_resolution_choice'),confirm=getScene(ep,'e5_sacrifice_confirm');
 expect(resolution.choices?.map(c=>c.id)).toEqual(['e5_resolution-destroy','e5_resolution-contract','e5_resolution-sacrifice']);
 const inquiry=resolution.choices!.find(c=>c.id==='e5_resolution-sacrifice')!;
 expect(inquiry.nextSceneId).toBe('e5_sacrifice_offer');expect(inquiry.effects?.some(e=>e.kind==='setFlag'&&e.flag==='pulse-e5-resolution')).toBe(false);
 expect(confirm.choices?.map(c=>[c.id,c.nextSceneId])).toEqual([['e5_sacrifice-confirm','e5_sacrifice_action'],['e5_sacrifice-fallback-destroy','e5_destroy_action'],['e5_sacrifice-fallback-contract','e5_contract_terms']]);
 expect(ep.scenes.flatMap(s=>(s.choices??[]).filter(c=>c.nextSceneId==='e5_sacrifice_action').map(c=>[s.id,c.id]))).toEqual([['e5_sacrifice_confirm','e5_sacrifice-confirm']]);
 expect(getScene(ep,'e5_sacrifice_offer').beats?.some(b=>b.text.includes('если нет — мы всё равно уйдём вместе'))).toBe(true);
 expect(confirm.beats?.some(b=>b.text.includes('Дверь по-прежнему открыта'))).toBe(true);
});
it('actual signed admin price GET reports registered five, preserves sale and exact existing price, no update',async()=>{
 const token='synthetic-pulse5-admin',now=1800000000;const params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:555777,first_name:'Synthetic'})});const check=[...params.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');params.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(token).digest()).update(check).digest('hex'));
 const rows=SEASON_PRICE_CATALOG.map(x=>({storyId:x.storyId,seasonId:x.seasonId,priceStars:149,version:3}));
 const response=await handleAdminPrices(new Request('https://synthetic.invalid/admin/prices',{headers:{'X-Telegram-Init-Data':params.toString()}}),{botToken:token,nowSeconds:now,authorize:async()=>true,store:{list:async()=>rows,readPrice:async()=>149,update:async()=>{throw Error('NOT_ALLOWED')}}});expect(response.status).toBe(200);const result=await response.json();expect(result.seasons.find((r:any)=>r.storyId==='midnight-pulse'&&r.seasonId==='season-1')).toEqual({storyId:'midnight-pulse',seasonId:'season-1',priceStars:149,version:3,publishedEpisodes:5,totalEpisodes:5,saleReady:true});expect(result.seasons.length).toBe(rows.length);
});

it('all 15 actual major/intent/personal endings permit exact canonical E5 history and lock alternative local choices',async()=>{
 const story=getStoryRuntime('midnight-pulse');const initial:StoryState={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};let origin=initial;const prefix:string[][]=[];
 for(const episode of story.episodes.slice(0,4)){const path=enumeratePaths(episode,origin)[0];expect(path.terminal).toBe(true);origin=path.state;prefix.push(path.sceneIds);}
 const paths=enumeratePaths(ep,origin);let count=0;
 for(const [intent,resolution] of [['destroy','destroy'],['contract','contract'],['sacrifice','sacrifice'],['sacrifice','destroy'],['sacrifice','contract']])for(const ending of ['friends','mara','noel']){
  const path=paths.find(p=>p.state.flags['pulse-e5-resolution']===resolution&&p.state.flags['pulse-e5-resolution-intent']===intent&&p.state.flags['pulse-e5-ending']===ending)!;expect(path).toBeTruthy();
  const canonical={episodeId:ep.id,sceneId:path.sceneIds.at(-1)!,storyState:path.state};const frozen=structuredClone(canonical);const rr=createRereadSession(story,canonical);expect(rr.limited).toBe(false);expect(rr.episodes.map(e=>e.id)).toEqual(story.episodes.map(e=>e.id));
  for(const [index,ids] of [...prefix,path.sceneIds].entries()){const e=story.episodes[index];for(const [i,id] of ids.entries()){const current=rr.machine.current();expect(current.episodeId).toBe(e.id);expect(current.sceneId).toBe(id);const scene=getScene(e,id);if(scene.kind==='terminal'){if(index<4)await rr.machine.nextEpisode();continue;}const choices=getAvailableChoices(scene,current.storyState);if(choices.length){const selected=choices.find(c=>c.id===rr.chosenChoiceId(current))!;expect(selected.nextSceneId).toBe(ids[i+1]);for(const c of choices.filter(c=>c!==selected))await expect(rr.machine.choose(c.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');await rr.machine.choose(selected.id);}else await rr.machine.advance();}}
  expect(rr.machine.current()).toEqual(canonical);expect(canonical).toEqual(frozen);count++;
 }
 expect(count).toBe(15);
},120000);
