import {describe,it,expect,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {verifyFinale,transitionS2,terminalS2,type Ending} from '../../supabase/functions/_shared/season2/contract';
import {handleSeason2,type Season2Store,type S2Record} from '../../supabase/functions/lumi-api/routes/season2';
import {handleProgress} from '../../supabase/functions/lumi-api/routes/progress';
import fixtures from '../test/fixtures/s1-ending-fixtures.json';
import raw from '../content/last-online/season-2/episode-1.json';
import {episodes as s1} from '../story/episodes';
import contract from '../../supabase/functions/_shared/season2/contract.json';
import type {Progress,Player} from '../../supabase/functions/_shared/repository';
const token='synthetic:bot',now=1800000000;
const player=(id:number):Player=>({id:'player-'+id,telegramUserId:id,season1Owned:true,createdAt:'2026-01-01T00:00:00Z'});
export const finale=(ending:Ending,id=1):Progress=>({playerId:player(id).id,storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending,...structuredClone(fixtures[ending].state),updatedAt:'2026-12-01T00:00:00Z'});
async function signed(id:number){
 const params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id})});
 const sign=async(key:Uint8Array,msg:string)=>new Uint8Array(await webcrypto.subtle.sign('HMAC',await webcrypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await sign(new TextEncoder().encode('WebAppData'),token);
 params.set('hash',Array.from(await sign(secret,Array.from(params).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')),b=>b.toString(16).padStart(2,'0')).join(''));return params.toString();
}
function projection(e:any){
 const scenes=e.scenes.map((s:any)=>{
  const item:Record<string,unknown>={id:s.id,kind:s.kind};
  if(s.choices!==undefined)item.choices=s.choices.map((c:any)=>Object.fromEntries(Object.entries(c).filter(([a,b])=>a!=='text'&&b!==undefined)));
  if(s.transitions!==undefined)item.transitions=s.transitions;
  if(s.nextSceneId!==undefined)item.nextSceneId=s.nextSceneId;
  return JSON.parse(JSON.stringify(item));
 });
 return {id:e.id,startSceneId:e.startSceneId,scenes};
}
describe('S2 server contract',()=>{
 it('exact executable graph matches S1 and approved S2 source, no S2 score/old-flag modifications',()=>{
  expect(projection(raw)).toEqual(contract.premiere);
  expect(s1.map(projection)).toEqual(contract.season1);
  const oldFlags=new Set(contract.season1.flatMap(ep=>ep.scenes.flatMap((s:any)=>s.choices?.flatMap((c:any)=>c.effects?.map((e:any)=>e.flag)??[])??[])));
  for(const s of contract.premiere.scenes)for(const c of (s as any).choices??[])for(const e of c.effects??[]){expect(e.kind).toBe('setFlag');expect(oldFlags.has(e.flag)).toBe(false);}
 });
 for(const ending of ['junho','taeyun','self'] as const)it('proves stored reachable canonical S1 and completes S2 '+ending,()=>{
  const source=finale(ending),verified=verifyFinale(source);
  expect(verified.status).toBe('eligible');if(verified.status!=='eligible')return;
  let p=verified.origin;let turns=0;
  while(!terminalS2(p)&&turns++<100){
   const scene=raw.scenes.find(s=>s.id===p.sceneId)!;
   const candidate=scene.choices?.map(c=>transitionS2(p,{kind:'choose',choiceId:c.id})).find(Boolean)??transitionS2(p,{kind:'advance'});
   expect(candidate).not.toBeNull();p=candidate!;
  }
  expect(terminalS2(p)).toBe(true);
  for(const key of Object.keys(verified.origin.flags))expect(p.flags[key]).toBe(verified.origin.flags[key]);
  expect(source.seasonId).toBe('season-1');
 });
 it('forgery/unreachable/missing mismatch is blocked; exact legacy confirmation required',()=>{
  const original=finale('self'),legacy=structuredClone(original);delete legacy.flags.ep5_ending;
  expect(verifyFinale(legacy)).toEqual({status:'confirm',ending:'self'});
  expect(verifyFinale(legacy,'junho').status).toBe('blocked');
  expect(verifyFinale(legacy,'self').status).toBe('eligible');
  expect(legacy.flags.ep5_ending).toBeUndefined();
  expect(verifyFinale({...original,flags:{...original.flags,ep5_ending:'junho'}}).status).toBe('blocked');
  expect(verifyFinale({...original,truthScore:original.truthScore+99}).status).toBe('blocked');
  expect(verifyFinale({...original,sceneId:'ep5_future_choice'}).status).toBe('blocked');
  const corrupt=structuredClone(original);delete corrupt.flags.ep5_release;expect(verifyFinale(corrupt).status).toBe('blocked');
 });
 it('signed route isolates accounts, immutable origin, stale revision, no arbitrary state or direct chapter skip',async()=>{
  const legacy=finale('taeyun',3);delete legacy.flags.ep5_ending;
  const sources=new Map([[1,finale('self',1)],[2,finale('junho',2)],[3,legacy]]);
  const storage=new Map<string,S2Record>();let reads=0;
  const store:Season2Store={async get(id){return storage.get(id)??null},async start(id,_source,origin){const rec=storage.get(id)??{origin,current:origin,revision:0};storage.set(id,rec);return rec},async commit(id,revision,scene,next){const old=storage.get(id);if(!old||old.revision!==revision||old.current.sceneId!==scene)return null;const item={origin:old.origin,current:next,revision:revision+1};storage.set(id,item);return item;}};
  const repository={async getOrCreatePlayer(id:number){return player(id)},async getProgress(id:string,_story:string,season:string){reads++;return season==='season-1'?sources.get(Number(id.split('-')[1]))??null:null}};
  const deps={enabled:true,botToken:token,nowSeconds:now,repository,store};
  async function req(id:number,body?:unknown,enabled=true,forged=false){
   return handleSeason2(new Request('https://test/season2-premiere',{method:body?'POST':'GET',headers:{'X-Telegram-Init-Data':forged?'bad':await signed(id),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{...deps,enabled});
  }
  expect((await req(1,undefined,false)).status).toBe(404);
  expect((await req(1,undefined,true,true)).status).toBe(401);expect(reads).toBe(0);
  expect((await req(1,{kind:'start',flags:{ep5_ending:'junho'}})).status).toBe(400);
  expect((await req(1,{kind:'advance',revision:0})).status).toBe(409);
  expect((await(await req(1)).json()).status).toBe('eligible');
  const first=await(await req(1,{kind:'start'})).json();expect(first.origin.flags.ep5_ending).toBe('self');
  expect(first.season2Owned).toBe(false);expect(first.episodePreviewFree).toBe(true);
  expect((await(await req(1,{kind:'start'})).json()).revision).toBe(0);
  expect((await req(1,{kind:'choose',choiceId:'s2e1_fake',revision:0})).status).toBe(400);
  const next=await(await req(1,{kind:'advance',revision:0})).json();expect(next.revision).toBe(1);
  expect((await req(1,{kind:'advance',revision:0})).status).toBe(409);
  expect((await(await req(2)).json()).status).toBe('eligible');
  expect((await(await req(2,{kind:'start'})).json()).origin.flags.ep5_ending).toBe('junho');
  sources.set(1,finale('taeyun',1));expect((await(await req(1)).json()).origin.flags.ep5_ending).toBe('self');
  expect(storage.size).toBe(2);
  expect((await(await req(3)).json())).toMatchObject({status:'confirm',ending:'taeyun'});
  expect((await(await req(3,{kind:'start'})).json())).toMatchObject({status:'confirm',ending:'taeyun'});
  expect((await req(3,{kind:'start',legacyEnding:'self'})).status).toBe(409);
  expect((await(await req(3,{kind:'start',legacyEnding:'taeyun'})).json()).origin.flags.ep5_ending).toBe('taeyun');
  expect(legacy.flags.ep5_ending).toBeUndefined();
 });
 it('generic S1 progress endpoint rejects S2 GET and arbitrary S2 PUT',async()=>{
  const saveProgress=vi.fn(),repo={getOrCreatePlayer:async()=>player(1),getProgress:vi.fn(),saveProgress,saveEpisodeCheckpoint:vi.fn()} as any;
  const deps={botToken:token,nowSeconds:now,repository:repo};
  const headers={'X-Telegram-Init-Data':await signed(1),'Content-Type':'application/json'};
  const get=await handleProgress(new Request('https://test/progress?storyId=last-online&seasonId=season-2',{headers}),deps);
  expect(get.status).toBe(400);
  const payload={storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e1',sceneId:'s2e1_01',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  for(const seasonId of ['season-2','season-1']){
   const put=await handleProgress(new Request('https://test/progress',{method:'PUT',headers,body:JSON.stringify({...payload,seasonId})}),deps);
   expect(put.status).toBe(400);
  }
  expect(saveProgress).not.toHaveBeenCalled();expect(repo.getProgress).not.toHaveBeenCalled();
 });
});
