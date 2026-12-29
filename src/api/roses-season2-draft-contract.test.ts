// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {getStoryRuntime} from '../story/stories';
import {parseEpisode,type StoryState} from '../story/schema';
import {getScene,applyChoice,getAvailableChoices,resolveNextScene} from '../story/engine';
import raw from '../content/house-of-black-roses/season-2/episode-1.json';
import {verifyRosesFinale,transitionRosesS2,terminalRosesS2,validRosesRecord,type Ending} from '../../supabase/functions/_shared/rosesSeason2/contract';
import contract from '../../supabase/functions/_shared/rosesSeason2/contract.json';
import type {Progress} from '../../supabase/functions/_shared/repository';
const episodes=getStoryRuntime('house-of-black-roses').episodes, ep=parseEpisode(raw);
const endings=['adrian','lucian','self','house'] as const;
function generate(ending:Ending):Progress{
 for(let seed=1;seed<2000;seed++){
  let r=seed, state:StoryState={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  const random=(n:number)=>{r=(r*1664525+1013904223)>>>0;return r%n};let id='';
  for(const episode of episodes){id=episode.startSceneId;let steps=0;while(getScene(episode,id).kind!=='terminal'&&steps++<300){
   const s=getScene(episode,id), choices=getAvailableChoices(s,state);
   if(choices.length){const c=(s.id==='gothic_ep5_final_choice'?choices.find(c=>c.id==='gothic_final_'+ending):undefined)??choices[random(choices.length)];state=applyChoice(state,c);id=c.nextSceneId;}
   else{id=resolveNextScene(s,state)!;}
  }}
  if(id==='gothic_ep5_end_'+ending)return {playerId:'mock',storyId:'house-of-black-roses',seasonId:'season-1',episodeId:'house-of-black-roses-s1-e5',sceneId:id,...state,updatedAt:'2026-12-29T00:00:00Z'};
 }
 throw Error('Canonical path not found: '+ending);
}
function project(e:any){return {id:e.id,startSceneId:e.startSceneId,scenes:e.scenes.map((s:any)=>JSON.parse(JSON.stringify({id:s.id,kind:s.kind,choices:s.choices?.map(({text,...c}:any)=>c),transitions:s.transitions,nextSceneId:s.nextSceneId})))}}
describe('Black Roses S2 server proof',()=>{
 it('canonical projection matches all S1 graphs and new draft source',()=>{expect(episodes.map(project)).toEqual(contract.season1);expect(project(raw)).toEqual(contract.premiere)});
 for(const ending of endings)it('proves '+ending+' and validates every actual action',()=>{
  const source=generate(ending),v=verifyRosesFinale(source);expect(v?.origin.flags.br2e1_s1_final).toBe(ending);expect(v?.origin.junhoScore).toBe(0);expect(v?.origin.taeyunScore).toBe(0);
  let p=v!.origin, turns=0;assertValid();
  function assertValid(){expect(validRosesRecord(p)).toBe(true)}
  while(!terminalRosesS2(p)&&turns++<100){const s=getScene(ep,p.sceneId);const options=getAvailableChoices(s,p);const next=options.length?transitionRosesS2(p,{kind:'choose',choiceId:options[0].id}):transitionRosesS2(p,{kind:'advance'});expect(next).not.toBeNull();p=next!;assertValid();expect(p.flags.br2e1_s1_final).toBe(ending)}
  expect(terminalRosesS2(p)).toBe(true);expect(transitionRosesS2(p,{kind:'advance'})).toBeNull();expect(source.seasonId).toBe('season-1');
 });
 it('rejects forged, unsupported and ambiguous legacy finale; never guesses route',()=>{
  const p=generate('adrian');const bad={...p,flags:{...p.flags,gothic_ending:'lucian'}};expect(verifyRosesFinale(bad)).toBeNull();expect(verifyRosesFinale({...p,truthScore:9999})).toBeNull();
  const legacy=structuredClone(p);delete legacy.flags.gothic_ending;expect(verifyRosesFinale(legacy)).toBeNull();expect(verifyRosesFinale({...p,sceneId:'gothic_ep5_final_choice'})).toBeNull();expect(verifyRosesFinale({...p,storyId:'last-online'})).toBeNull();
 });
 it('refuses fabricated scene, forbidden choice and inconsistent origin route',()=>{
  const p=verifyRosesFinale(generate('self'))!.origin;
  expect(transitionRosesS2(p,{kind:'choose',choiceId:'br2e1_adrian_kiss'})).toBeNull();expect(validRosesRecord({...p,flags:{...p.flags,br2e1_s1_final:'fake'}})).toBe(false);expect(validRosesRecord({...p,sceneId:'bogus'})).toBe(false);
 });
});

import {webcrypto} from 'node:crypto';
import {handleRosesSeason2,type RosesSeason2Store,type RosesS2Record} from '../../supabase/functions/lumi-api/routes/roses-season2-draft';
import type {Player} from '../../supabase/functions/_shared/repository';
const time=1800000000, token='synthetic:roses-bot';
async function signed(id:number){
 const params=new URLSearchParams({auth_date:String(time),user:JSON.stringify({id})});const sign=async(key:Uint8Array,msg:string)=>new Uint8Array(await webcrypto.subtle.sign('HMAC',await webcrypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await sign(new TextEncoder().encode('WebAppData'),token);
 params.set('hash',Array.from(await sign(secret,Array.from(params).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')),b=>b.toString(16).padStart(2,'0')).join(''));return params.toString();
}
it('signed story-specific route isolates readers, guards immutable origin and revision, fails closed',async()=>{
 const sources=new Map<number,Progress>([[1,{...generate('adrian'),playerId:'p1'}],[2,{...generate('lucian'),playerId:'p2'}],[3,{...generate('self'),playerId:'p3'}]]);
 delete sources.get(3)!.flags.gothic_ending;
 const storage=new Map<string,RosesS2Record>();let reads=0;
 const store:RosesSeason2Store={async get(id){return storage.get(id)??null},async start(id,_source,origin){const rec=storage.get(id)??{origin,current:origin,revision:0};storage.set(id,rec);return rec},async commit(id,rev,scene,next){const o=storage.get(id);if(!o||o.revision!==rev||o.current.sceneId!==scene)return null;const n={origin:o.origin,current:next,revision:rev+1};storage.set(id,n);return n}};
 const repository={async getOrCreatePlayer(id:number):Promise<Player>{return{id:'p'+id,telegramUserId:id,season1Owned:true,createdAt:''}},async getProgress(id:string,story:string,season:string){reads++;expect(story).toBe('house-of-black-roses');return season==='season-1'?sources.get(Number(id.slice(1)))??null:null}};
 const deps={enabled:true,botToken:token,nowSeconds:time,repository,store};
 async function req(id:number,body?:unknown,enabled=true,forged=false){return handleRosesSeason2(new Request('https://test/roses-season2-premiere',{method:body?'POST':'GET',headers:{'X-Telegram-Init-Data':forged?'bad':await signed(id),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{...deps,enabled});}
 expect((await req(1,undefined,false)).status).toBe(404);expect((await req(1,undefined,true,true)).status).toBe(401);expect(reads).toBe(0);
 expect((await req(1,{kind:'start',ending:'lucian'})).status).toBe(400);expect((await req(1,{kind:'advance',revision:0})).status).toBe(409);
 expect((await(await req(1)).json()).status).toBe('eligible');const first=await(await req(1,{kind:'start'})).json();expect(first.origin.flags.br2e1_s1_final).toBe('adrian');expect(first.season2Owned).toBe(false);
 expect((await(await req(1,{kind:'start'})).json()).revision).toBe(0);expect((await req(1,{kind:'choose',choiceId:'br2e1_lucian_kiss',revision:0})).status).toBe(400);
 expect((await(await req(1,{kind:'advance',revision:0})).json()).current.sceneId).toBe('br2e1_intro_adrian');expect((await req(1,{kind:'advance',revision:0})).status).toBe(409);
 expect((await(await req(2,{kind:'start'})).json()).origin.flags.br2e1_s1_final).toBe('lucian');sources.set(1,{...generate('house'),playerId:'p1'});expect((await(await req(1)).json()).origin.flags.br2e1_s1_final).toBe('adrian');
 expect((await(await req(3)).json()).status).toBe('blocked');expect((await req(3,{kind:'start'})).status).toBe(409);expect(storage.size).toBe(2);
});

import {createRereadSession} from '../progress/reread';
import {progressFromDto} from '../progress/model';
it('both romance routes can reread their exact choices locally; alternatives remain locked',async()=>{
 for(const ending of ['adrian','lucian'] as const){
  const origin=verifyRosesFinale(generate(ending))!.origin;
  let p=origin;const decisions=new Map<string,string>();
  while(!terminalRosesS2(p)){
   const scene=getScene(ep,p.sceneId),choices=getAvailableChoices(scene,p);
   const pick=choices.find(c=>c.id.endsWith('_kiss'))??choices.find(c=>c.id.endsWith(ending))??choices[0];
   if(pick)decisions.set(p.sceneId,pick.id);
   p=transitionRosesS2(p,pick?{kind:'choose',choiceId:pick.id}:{kind:'advance'})!;
  }
  expect([...decisions.values()]).toContain('br2e1_'+ending+'_kiss');
  const canonical=progressFromDto(p,ep),start=progressFromDto(origin,ep),before=structuredClone(canonical);
  const session=createRereadSession({id:'house-of-black-roses',seasonId:'season-2',firstEpisode:ep,episodes:[ep],free:true},canonical,start);
  expect(session.limited).toBe(false);
  let progress=session.machine.current();
  while(getScene(ep,progress.sceneId).kind!=='terminal'){
   const scene=getScene(ep,progress.sceneId),chosen=decisions.get(progress.sceneId);
   if(chosen){
    expect(session.chosenChoiceId(progress)).toBe(chosen);
    for(const c of getAvailableChoices(scene,progress.storyState).filter(c=>c.id!==chosen))await expect(session.machine.choose(c.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');
    progress=await session.machine.choose(chosen);
   }else progress=await session.machine.advance();
  }
  expect(progress.storyState).toEqual(canonical.storyState);
  expect(canonical).toEqual(before);
 }
});

import {createRosesSeason2Store} from '../../supabase/functions/lumi-api/routes/roses-season2-draft';
it('PostgREST store uses only the signed service scoped RPC and validates responses',async()=>{
 const source=generate('adrian'),origin=verifyRosesFinale(source)!.origin;
 const calls:Request[]=[];
 const store=createRosesSeason2Store('https://db.example.test/','synthetic-test-secret',async(input,init)=>{
  const req=new Request(input,init);calls.push(req);
  return new Response(JSON.stringify({origin,current:origin,revision:0}),{status:200});
 });
 expect(await store.get('mock')).toEqual({origin,current:origin,revision:0});
 await store.start('mock',source,origin);
 await store.commit('mock',0,origin.sceneId,origin);
 expect(calls.map(c=>new URL(c.url).pathname)).toEqual(['/rest/v1/rpc/lumi_roses_s2_read','/rest/v1/rpc/lumi_roses_s2_start','/rest/v1/rpc/lumi_roses_s2_commit']);
 for(const req of calls){expect(req.method).toBe('POST');expect(req.headers.get('apikey')).toBe('synthetic-test-secret');}
 expect(await calls[0].json()).toEqual({p_player_id:'mock'});
 expect(await calls[1].json()).toEqual({p_player_id:'mock',p_source:source,p_origin:origin});
 expect(await calls[2].json()).toEqual({p_player_id:'mock',p_revision:0,p_scene:origin.sceneId,p_next:origin});
 const broken=createRosesSeason2Store('https://db.example.test','synthetic-test-secret',async()=>new Response(JSON.stringify({origin,current:{...origin,flags:{br2e1_s1_final:'lucian'}},revision:0}),{status:200}));
 await expect(broken.get('mock')).rejects.toThrow('INVALID_S2_RECORD');
});
