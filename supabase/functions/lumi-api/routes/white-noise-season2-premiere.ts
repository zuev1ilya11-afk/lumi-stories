import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {LumiRepository,Progress,Player} from '../../_shared/repository.ts';
import {verifyFinale,transitionS2,validS2Pair,terminalS2,type Action,type S2Progress} from '../../_shared/whiteNoiseS2/contract.ts';
export type WnS2Record={origin:S2Progress;current:S2Progress;revision:number};
export interface WnSeason2Store{
 get(id:string):Promise<WnS2Record|null>;
 start(id:string,source:Progress,origin:S2Progress):Promise<WnS2Record|null>;
 commit(id:string,revision:number,sceneId:string,next:S2Progress):Promise<WnS2Record|null>
}
export type WnS2Dependencies={enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'|'getProgress'>;store:WnSeason2Store;canAccessS1(player:Player):Promise<boolean>;canAccessPremiere(player:Player):Promise<boolean>};
const reply=(body:unknown,status=200)=>{const res=jsonResponse(body,status);res.headers.set('Cache-Control','private, no-store');return res;};
const blocked=(reason:'FINALE_REQUIRED'|'ACCESS_REQUIRED')=>reply({status:'blocked',reason});
function parseAction(body:unknown):Action|null{
 if(!body||typeof body!=='object'||Array.isArray(body))return null;
 const b=body as Record<string,unknown>,n=Object.keys(b).length;
 if(b.kind==='start'&&n===1)return {kind:'start'};
 if(typeof b.revision!=='number'||!Number.isSafeInteger(b.revision)||b.revision<0)return null;
 if(b.kind==='advance'&&n===2)return {kind:'advance',revision:b.revision};
 return b.kind==='choose'&&n===3&&typeof b.choiceId==='string'&&/^wn_s2e1_[a-z0-9_]+$/.test(b.choiceId)?{kind:'choose',revision:b.revision,choiceId:b.choiceId}:null
}
function checked(v:WnS2Record):WnS2Record{
 if(!v||!Number.isSafeInteger(v.revision)||v.revision<0||!validS2Pair(v.origin,v.current))throw Error('WN_S2_RECORD_INVALID');
 return v
}
const ready=(rec:WnS2Record)=>reply({status:'ready',...checked(rec),completed:terminalS2(rec.current)});
export async function handleWnSeason2(request:Request,deps:WnS2Dependencies):Promise<Response>{
 // Auth, entitlement and release switches are server-controlled; the route
 // deliberately has no payment flow, preview prices, or legacy bypass.
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;
 try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}
 catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:Action|null=null;
 if(request.method==='POST'){
  try{action=parseAction(await request.json());}catch{}
  if(!action)return reply({error:'INVALID_ACTION'},400)
 }
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId);
  if(!await deps.canAccessS1(player)||!await deps.canAccessPremiere(player))return action?reply({error:'ACCESS_REQUIRED'},403):blocked('ACCESS_REQUIRED');
  const existing=await deps.store.get(player.id);
  if(existing){
   checked(existing);
   if(!action||action.kind==='start')return ready(existing);
   if(existing.revision!==action.revision)return reply({error:'STALE_PROGRESS'},409);
   const next=transitionS2(existing.current,action);
   if(!next)return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current.sceneId,next);
   return saved?ready(saved):reply({error:'STALE_PROGRESS'},409)
  }
  if(action&&action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  if(await deps.repository.getProgress(player.id,'white-noise','season-2'))return blocked('FINALE_REQUIRED');
  const source=await deps.repository.getProgress(player.id,'white-noise','season-1'),verified=verifyFinale(source);
  if(verified.status==='blocked')return action?reply({error:'S1_FINALE_UNVERIFIED'},409):blocked('FINALE_REQUIRED');
  if(!action)return reply({status:'eligible'});
  const started=await deps.store.start(player.id,source!,verified.origin);
  return started?ready(started):reply({error:'STALE_PROGRESS'},409)
 }catch{return reply({error:'WN_S2_UNAVAILABLE'},503)}
}
export function createWnSeason2Store(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):WnSeason2Store{
 const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/';
 async function rpc(name:string,body:Record<string,unknown>){
   const res=await fetcher(root+name,{method:'POST',headers:{apikey:secretKey,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});
   if(!res.ok)throw Error('WN_S2_STORE_UNAVAILABLE');
   const raw=await res.json() as WnS2Record|null;return raw===null?null:checked(raw);
 }
 return {get:id=>rpc('lumi_wn_s2_read',{p_player_id:id}),start:(id,source,origin)=>rpc('lumi_wn_s2_start',{p_player_id:id,p_source:source,p_origin:origin}),commit:(id,revision,sceneId,next)=>rpc('lumi_wn_s2_commit',{p_player_id:id,p_revision:revision,p_scene:sceneId,p_next:next})};
}
