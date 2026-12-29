import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {StarPaymentOrder} from '../../_shared/payments.ts';
import type {LumiRepository,Player} from '../../_shared/repository.ts';
import {initializeE2,verifyE1Snapshot,verifyE2Snapshot,transitionE2,terminalE2,type E1Snapshot,type E2Snapshot,type E2Progress,type E2Action} from '../../_shared/rosesSeason2E2/contract.ts';
import e1Graph from '../../_shared/rosesSeason2/contract.json' with {type:'json'};
import e2Graph from '../../_shared/rosesSeason2E2/contract.json' with {type:'json'};
export type RosesContinuationRecord=E2Snapshot&{preview:E1Snapshot;graphSha:string};
export type RosesContinuationStore={
 read(playerId:string):Promise<RosesContinuationRecord|null>;
 start(playerId:string,preview:E1Snapshot,origin:E2Progress,graphSha:string):Promise<RosesContinuationRecord|null>;
 commit(playerId:string,revision:number,current:E2Progress,next:E2Progress,graphSha:string):Promise<RosesContinuationRecord|null>;
};
export type RosesContinuationDependencies={
 enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'>;
 readPreview(playerId:string):Promise<unknown>;canAccess(player:Player):Promise<boolean>;store:RosesContinuationStore;
};
const digest=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([e1Graph.premiere,e2Graph.episode]))))).map(n=>n.toString(16).padStart(2,'0')).join('');
export async function rosesGraphDigest(){return digest();}
const reply=(body:unknown,status=200)=>{const response=jsonResponse(body,status);response.headers.set('Cache-Control','private, no-store');return response;};
export const verifiedRosesPremiere=(preview:unknown):preview is E1Snapshot=>verifyE1Snapshot(preview);
const rev=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647;
const exactly=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export async function handleRosesContinuation(request:Request,deps:RosesContinuationDependencies):Promise<Response>{
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:{kind:'start'}|({revision:number}&E2Action)|undefined;
 if(request.method==='POST')try{
  const v=await request.json();if(!v||typeof v!=='object'||Array.isArray(v))return reply({error:'INVALID_ACTION'},400);
  if(v.kind==='start'&&exactly(v,['kind']))action={kind:'start'};
  else if(v.kind==='advance'&&rev(v.revision)&&exactly(v,['kind','revision']))action={kind:'advance',revision:v.revision};
  else if(v.kind==='choose'&&rev(v.revision)&&exactly(v,['kind','revision','choiceId'])&&typeof v.choiceId==='string'&&/^br2e2_[a-z0-9_]{1,120}$/.test(v.choiceId))action={kind:'choose',choiceId:v.choiceId,revision:v.revision};
  if(!action)return reply({error:'INVALID_ACTION'},400);
 }catch{return reply({error:'INVALID_ACTION'},400);}
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId);
  const owned=await deps.canAccess(player);
  if(!owned)return action?reply({error:'SEASON_REQUIRED'},403):reply({status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'});
  const graphSha=await rosesGraphDigest();
  const valid=(r:RosesContinuationRecord)=>r.graphSha===graphSha&&verifyE2Snapshot(r.preview,{origin:r.origin,current:r.current,revision:r.revision});
  const ready=(r:RosesContinuationRecord)=>valid(r)?reply({status:'ready',episodePreviewFree:false,season2Owned:true,origin:r.origin,current:r.current,revision:r.revision,completed:terminalE2(r.preview.current,r.current)}):reply({error:'INVALID_S2_RECORD'},503);
  const existing=await deps.store.read(player.id);
  if(existing){
   if(!valid(existing))return reply({error:'INVALID_S2_RECORD'},503);
   if(!action||action.kind==='start')return ready(existing);
   if(action.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const transition:E2Action=action.kind==='choose'?{kind:'choose',choiceId:action.choiceId}:{kind:'advance'};
   const next=transitionE2(existing.preview.current,existing.current,transition);
   if(!next||!verifyE2Snapshot(existing.preview,{origin:existing.origin,current:next,revision:existing.revision+1}))return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current,next,graphSha);
   return saved?ready(saved):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
  }
  const preview=await deps.readPreview(player.id);
  if(!verifiedRosesPremiere(preview))return action?reply({error:'FIRST_EPISODE_REQUIRED'},409):reply({status:'blocked',episodePreviewFree:false,season2Owned:true,reason:'FIRST_EPISODE_REQUIRED'});
  if(!action)return reply({status:'eligible',episodePreviewFree:false,season2Owned:true});
  if(action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  const origin=initializeE2(preview.current);if(!origin)return reply({error:'INVALID_S2_RECORD'},503);
  const started=await deps.store.start(player.id,preview,origin,graphSha);
  return started?ready(started):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
 }catch{return reply({error:'SEASON2_UNAVAILABLE'},503);}
}
export function createRosesContinuationStore(url:string,key:string,fetcher:typeof fetch=fetch):RosesContinuationStore{
 const root=url.replace(/\/$/,'')+'/rest/v1/rpc/';
 async function rpc(name:string,body:Record<string,unknown>){const res=await fetcher(root+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});if(!res.ok)throw Error('ROSES_S2_STORE_UNAVAILABLE');const r=await res.json() as RosesContinuationRecord|null;if(r!==null&&(!r||!exactly(r as unknown as Record<string,unknown>,['origin','current','revision','preview','graphSha'])||typeof r.graphSha!=='string'||!verifyE2Snapshot(r.preview,{origin:r.origin,current:r.current,revision:r.revision})))throw Error('INVALID_S2_RECORD');return r;}
 return {
  read:id=>rpc('lumi_roses_s2_e2_read',{p_player_id:id}),
  start:(id,preview,origin,graphSha)=>rpc('lumi_roses_s2_e2_start',{p_player_id:id,p_preview:preview,p_origin:origin,p_graph_sha:graphSha}),
  commit:(id,revision,current,next,graphSha)=>rpc('lumi_roses_s2_e2_commit',{p_player_id:id,p_revision:revision,p_current:current,p_next:next,p_graph_sha:graphSha}),
 };
}

export function createRosesS2Preapproval(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(order:StarPaymentOrder,queryId:string,preview:E1Snapshot,ownerPrice:number):Promise<boolean>=>{
  if(order.productId!=='season:house-of-black-roses:season-2'||order.amount!==ownerPrice||!verifiedRosesPremiere(preview))return false;
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_roses_s2_e2_preapprove',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_payment_id:order.id,p_player_id:order.playerId,p_query_id:queryId,p_preview:preview,p_expected_price:ownerPrice})});
  if(!response.ok)throw Error('ROSES_S2E2_PREAPPROVAL_UNAVAILABLE');
  return (await response.json())===true;
 };
}
