// Story-scoped signed route. The operator flag stays disabled until rollout validation.
import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {LumiRepository,Progress} from '../../_shared/repository.ts';
import {STORY,verifyRosesFinale,transitionRosesS2,validRosesRecord,terminalRosesS2,type RosesS2Progress} from '../../_shared/rosesSeason2/contract.ts';
export type RosesS2Record={origin:RosesS2Progress;current:RosesS2Progress;revision:number};
export interface RosesSeason2Store{get(playerId:string):Promise<RosesS2Record|null>;start(playerId:string,source:Progress,origin:RosesS2Progress):Promise<RosesS2Record|null>;commit(playerId:string,revision:number,sceneId:string,next:RosesS2Progress):Promise<RosesS2Record|null>}
type Dependencies={enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'|'getProgress'>;store:RosesSeason2Store};
const reply=(body:unknown,status=200)=>{const response=jsonResponse(body,status);response.headers.set('Cache-Control','private, no-store');return response;};
const ready=(record:RosesS2Record)=>reply({status:'ready',episodePreviewFree:true,season2Owned:false,...record,completed:terminalRosesS2(record.current)});
const blocked=()=>reply({status:'blocked',episodePreviewFree:true,season2Owned:false});
export async function handleRosesSeason2(request:Request,deps:Dependencies):Promise<Response>{
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:{kind:'start'}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number}|undefined;
 if(request.method==='POST')try{
  const body=await request.json();if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'INVALID_ACTION'},400);
  const fields=Object.keys(body);
  if(body.kind==='start'&&fields.length===1)action={kind:'start'};
  else if(body.kind==='advance'&&fields.length===2&&Number.isSafeInteger(body.revision)&&body.revision>=0)action={kind:'advance',revision:body.revision};
  else if(body.kind==='choose'&&fields.length===3&&Number.isSafeInteger(body.revision)&&body.revision>=0&&typeof body.choiceId==='string'&&/^br2e1_[a-z0-9_]+$/.test(body.choiceId))action={kind:'choose',choiceId:body.choiceId,revision:body.revision};
  if(!action)return reply({error:'INVALID_ACTION'},400);
 }catch{return reply({error:'INVALID_ACTION'},400);}
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId),existing=await deps.store.get(player.id);
  if(existing){if(!validRosesRecord(existing.origin)||!validRosesRecord(existing.current)||existing.origin.flags.br2e1_s1_final!==existing.current.flags.br2e1_s1_final)return reply({error:'INVALID_S2_RECORD'},503);
   if(!action||action.kind==='start')return ready(existing);
   if(action.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const candidate=transitionRosesS2(existing.current,action);if(!candidate)return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current.sceneId,candidate);return saved?ready(saved):reply({error:'STALE_PROGRESS'},409);
  }
  if(action&&action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  if(await deps.repository.getProgress(player.id,STORY,'season-2'))return blocked();
  const source=await deps.repository.getProgress(player.id,STORY,'season-1'),verified=verifyRosesFinale(source);
  if(!verified)return action?reply({error:'S1_FINALE_UNVERIFIED'},409):blocked();
  if(!action)return reply({status:'eligible',episodePreviewFree:true,season2Owned:false});
  const first=await deps.store.start(player.id,source!,verified.origin);return first?ready(first):reply({error:'STALE_PROGRESS'},409);
 }catch{return reply({error:'SEASON2_UNAVAILABLE'},503);}
}
function record(v:unknown):RosesS2Record|null{if(v===null)return null;const p=v as RosesS2Record;if(!p||!validRosesRecord(p.origin)||!validRosesRecord(p.current)||p.origin.flags.br2e1_s1_final!==p.current.flags.br2e1_s1_final||!Number.isSafeInteger(p.revision)||p.revision<0)throw Error('INVALID_S2_RECORD');return p;}
export function createRosesSeason2Store(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):RosesSeason2Store{
 const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/';async function rpc(name:string,body:Record<string,unknown>){const res=await fetcher(root+name,{method:'POST',headers:{apikey:secretKey,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});if(!res.ok)throw Error('ROSES_S2_STORE_UNAVAILABLE');return record(await res.json());}
 return {get:id=>rpc('lumi_roses_s2_read',{p_player_id:id}),start:(id,source,origin)=>rpc('lumi_roses_s2_start',{p_player_id:id,p_source:source,p_origin:origin}),commit:(id,rev,scene,next)=>rpc('lumi_roses_s2_commit',{p_player_id:id,p_revision:rev,p_scene:scene,p_next:next})};
}
