import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {LumiRepository,Progress} from '../../_shared/repository.ts';
import {verifyFinale,transitionS2,validS2Record,terminalS2,type Ending,type S2Progress} from '../../_shared/season2/contract.ts';
export type S2Record={origin:S2Progress;current:S2Progress;revision:number};
export interface Season2Store{
 get(playerId:string):Promise<S2Record|null>;
 start(playerId:string,source:Progress,origin:S2Progress):Promise<S2Record|null>;
 commit(playerId:string,revision:number,sceneId:string,next:S2Progress):Promise<S2Record|null>;
}
type Dependencies={enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'|'getProgress'>;store:Season2Store};
const reply=(body:unknown,status=200)=>{const res=jsonResponse(body,status);res.headers.set('Cache-Control','private, no-store');return res;};
const ready=(record:S2Record)=>reply({status:'ready',episodePreviewFree:true,season2Owned:false,...record,completed:terminalS2(record.current)});
const unavailable=()=>reply({status:'blocked',episodePreviewFree:true,season2Owned:false});
export async function handleSeason2(request:Request,deps:Dependencies):Promise<Response>{
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;
 try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}
 catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:{kind:'start';legacyEnding?:Ending}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number}|undefined;
 if(request.method==='POST'){
  try{
   const body=await request.json();
   if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'INVALID_ACTION'},400);
   const fields=Object.keys(body);
   if(body.kind==='start'&&fields.every(k=>k==='kind'||k==='legacyEnding')&&(!Object.hasOwn(body,'legacyEnding')||['junho','taeyun','self'].includes(body.legacyEnding)))action={kind:'start',legacyEnding:body.legacyEnding};
   else if(body.kind==='advance'&&fields.length===2&&Number.isSafeInteger(body.revision)&&body.revision>=0)action={kind:'advance',revision:body.revision};
   else if(body.kind==='choose'&&fields.length===3&&Number.isSafeInteger(body.revision)&&body.revision>=0&&typeof body.choiceId==='string'&&/^s2e1_[a-z0-9_]+$/.test(body.choiceId))action={kind:'choose',choiceId:body.choiceId,revision:body.revision};
   if(!action)return reply({error:'INVALID_ACTION'},400);
  }catch{return reply({error:'INVALID_ACTION'},400);}
 }
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId);
  const existing=await deps.store.get(player.id);
  if(existing){
   if(!action||action.kind==='start')return ready(existing); // idempotent and immutable origin
   if(action.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const candidate=transitionS2(existing.current,action);
   if(!candidate)return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current.sceneId,candidate);
   return saved?ready(saved):reply({error:'STALE_PROGRESS'},409);
  }
  if(action&&action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  // Any pre-release arbitrary S2 row from the old generic endpoint is untouched and not trusted.
  if(await deps.repository.getProgress(player.id,'last-online','season-2'))return unavailable();
  const source=await deps.repository.getProgress(player.id,'last-online','season-1');
  const verified=verifyFinale(source,action?.legacyEnding);
  if(verified.status==='blocked')return action?reply({error:'S1_FINALE_UNVERIFIED'},409):unavailable();
  if(verified.status==='confirm')return reply({status:'confirm',ending:verified.ending,episodePreviewFree:true,season2Owned:false});
  if(!action)return reply({status:'eligible',episodePreviewFree:true,season2Owned:false});
  const started=await deps.store.start(player.id,source!,verified.origin);
  return started?ready(started):reply({error:'STALE_PROGRESS'},409);
 }catch{return reply({error:'SEASON2_UNAVAILABLE'},503);}
}
function record(value:unknown):S2Record|null{
 if(value===null)return null;
 const v=value as S2Record;
 if(!v||!validS2Record(v.origin)||!validS2Record(v.current)||!Number.isSafeInteger(v.revision)||v.revision<0)throw Error('INVALID_S2_RECORD');
 return v;
}
export function createSeason2Store(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):Season2Store{
 const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/';
 async function rpc(name:string,body:Record<string,unknown>){
   const res=await fetcher(root+name,{method:'POST',headers:{apikey:secretKey,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});
   if(!res.ok)throw Error('S2_STORE_UNAVAILABLE');
   return record(await res.json());
 }
 return {
  get:playerId=>rpc('lumi_s2_read',{p_player_id:playerId}),
  start:(playerId,source,origin)=>rpc('lumi_s2_start',{p_player_id:playerId,p_source:source,p_origin:origin}),
  commit:(playerId,revision,sceneId,next)=>rpc('lumi_s2_commit',{p_player_id:playerId,p_revision:revision,p_scene:sceneId,p_next:next})
 };
}
