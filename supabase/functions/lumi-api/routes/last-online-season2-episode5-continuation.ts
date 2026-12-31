import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {LumiRepository,Player} from '../../_shared/repository.ts';
import {GRAPH_SHA,initializeE5,verifyFrozenE4,verifyE5Snapshot,transitionE5,terminalE5,record,exactly,type FrozenE4,type E5Snapshot,type E5Progress,type E5Action} from '../../_shared/lastOnlineS2E5/contract.ts';
export type LastOnlineE5Record=E5Snapshot&{previous:FrozenE4;graphSha:string};
export type LastOnlineE5Store={
 read(playerId:string):Promise<LastOnlineE5Record|null>;
 start(playerId:string,previous:FrozenE4,origin:E5Progress,graphSha:string):Promise<LastOnlineE5Record|null>;
 commit(playerId:string,revision:number,current:E5Progress,next:E5Progress,graphSha:string):Promise<LastOnlineE5Record|null>;
};
export type LastOnlineE5Deps={
 enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'>;
 readPrevious(playerId:string):Promise<unknown>;canAccess(player:Player):Promise<boolean>;store:LastOnlineE5Store;
};
const reply=(body:unknown,status=200)=>{const response=jsonResponse(body,status);response.headers.set('Cache-Control','private, no-store');return response;};
const rev=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647;
function valid(v:unknown):v is LastOnlineE5Record{
 return record(v)&&exactly(v,['origin','current','revision','previous','graphSha'])&&v.graphSha===GRAPH_SHA&&verifyE5Snapshot(v.previous,{origin:v.origin,current:v.current,revision:v.revision});
}
export async function handleLastOnlineE5(request:Request,deps:LastOnlineE5Deps):Promise<Response>{
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:{kind:'start'}|({revision:number}&E5Action)|undefined;
 if(request.method==='POST')try{
  const v=await request.json();if(!record(v))return reply({error:'INVALID_ACTION'},400);
  if(v.kind==='start'&&exactly(v,['kind']))action={kind:'start'};
  else if(v.kind==='advance'&&rev(v.revision)&&exactly(v,['kind','revision']))action={kind:'advance',revision:v.revision};
  else if(v.kind==='choose'&&rev(v.revision)&&exactly(v,['kind','revision','choiceId'])&&typeof v.choiceId==='string'&&/^s2e5_[a-z0-9_]{1,120}$/.test(v.choiceId))action={kind:'choose',choiceId:v.choiceId,revision:v.revision};
  if(!action)return reply({error:'INVALID_ACTION'},400);
 }catch{return reply({error:'INVALID_ACTION'},400);}
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId);
  if(!await deps.canAccess(player))return action?reply({error:'SEASON_REQUIRED'},403):reply({status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'});
  const ready=(r:LastOnlineE5Record)=>valid(r)?reply({status:'ready',episodePreviewFree:false,season2Owned:true,origin:r.origin,current:r.current,revision:r.revision,completed:terminalE5(r.previous,r.current)}):reply({error:'INVALID_S2_E5_RECORD'},503);
  const existing=await deps.store.read(player.id);
  if(existing){
   if(!valid(existing))return reply({error:'INVALID_S2_E5_RECORD'},503);
   if(!action||action.kind==='start')return ready(existing);
   if(action.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const transition:E5Action=action.kind==='choose'?{kind:'choose',choiceId:action.choiceId}:{kind:'advance'};
   const next=transitionE5(existing.previous,existing.current,transition);
   if(!next||!verifyE5Snapshot(existing.previous,{origin:existing.origin,current:next,revision:existing.revision+1}))return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current,next,GRAPH_SHA);
   return saved?ready(saved):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
  }
  const previous=await deps.readPrevious(player.id);
  if(!verifyFrozenE4(previous))return action?reply({error:'FOURTH_EPISODE_REQUIRED'},409):reply({status:'blocked',episodePreviewFree:false,season2Owned:true,reason:'FOURTH_EPISODE_REQUIRED'});
  if(!action)return reply({status:'eligible',episodePreviewFree:false,season2Owned:true});
  if(action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  const origin=initializeE5(previous);if(!origin)return reply({error:'INVALID_S2_E5_RECORD'},503);
  const started=await deps.store.start(player.id,previous,origin,GRAPH_SHA);
  return started?ready(started):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
 }catch{return reply({error:'SEASON2_UNAVAILABLE'},503);}
}
export function createLastOnlineE5Store(url:string,key:string,fetcher:typeof fetch=fetch):LastOnlineE5Store{
 const root=url.replace(/\/$/,'')+'/rest/v1/rpc/';
 async function rpc(name:string,body:Record<string,unknown>){
  const res=await fetcher(root+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});
  if(!res.ok)throw Error('LAST_ONLINE_S2_E5_STORE_UNAVAILABLE');
  const r=await res.json();if(r!==null&&!valid(r))throw Error('INVALID_S2_E5_RECORD');return r as LastOnlineE5Record|null;
 }
 return {
  read:id=>rpc('lumi_last_online_s2_e5_read',{p_player_id:id}),
  start:(id,previous,origin,graphSha)=>rpc('lumi_last_online_s2_e5_start',{p_player_id:id,p_previous:previous,p_origin:origin,p_graph_sha:graphSha}),
  commit:(id,revision,current,next,graphSha)=>rpc('lumi_last_online_s2_e5_commit',{p_player_id:id,p_revision:revision,p_current:current,p_next:next,p_graph_sha:graphSha}),
 };
}
