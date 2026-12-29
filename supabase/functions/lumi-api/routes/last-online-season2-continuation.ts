import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {StarPaymentOrder} from '../../_shared/payments.ts';
import type {LumiRepository,Player} from '../../_shared/repository.ts';
import {transitionS2,type S2Progress} from '../../_shared/season2/contract.ts';
import {createS2E2Origin,verifyE2Record,transitionS2E2,terminalS2E2,type S2E2Progress,type ContinuationAction} from '../../_shared/lastOnlineS2E2/contract.ts';
import e1Graph from '../../_shared/season2/contract.json' with {type:'json'};
import e2Graph from '../../_shared/lastOnlineS2E2/contract.json' with {type:'json'};
export type PreviewSnapshot={origin:S2Progress;current:S2Progress;revision:number};
export type LastOnlineContinuationRecord={origin:S2E2Progress;current:S2E2Progress;revision:number;preview:PreviewSnapshot;graphSha:string};
export type LastOnlineContinuationStore={
 read(playerId:string):Promise<LastOnlineContinuationRecord|null>;
 start(playerId:string,preview:PreviewSnapshot,origin:S2E2Progress,graphSha:string):Promise<LastOnlineContinuationRecord|null>;
 commit(playerId:string,revision:number,current:S2E2Progress,next:S2E2Progress,graphSha:string):Promise<LastOnlineContinuationRecord|null>;
};
export type LastOnlineContinuationDependencies={
 enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'>;
 readPreview(playerId:string):Promise<unknown>;canAccess(player:Player):Promise<boolean>;store:LastOnlineContinuationStore;
};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const isRecord=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647;
const same=(a:S2Progress|S2E2Progress,b:S2Progress|S2E2Progress)=>a.storyId===b.storyId&&a.seasonId===b.seasonId&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&a.junhoScore===b.junhoScore&&a.taeyunScore===b.taeyunScore&&a.truthScore===b.truthScore&&a.riskScore===b.riskScore&&Object.keys(a.flags).length===Object.keys(b.flags).length&&Object.entries(a.flags).every(([k,v])=>Object.hasOwn(b.flags,k)&&b.flags[k]===v);
type GraphScene={id:string;kind:string;choices?:{id:string;effects?:{kind:string;flag?:string;value?:unknown}[]}[]};
const e1Scenes=new Map((e1Graph.premiere.scenes as GraphScene[]).map(s=>[s.id,s]));
const e2Scenes=new Map((e2Graph.scenes as GraphScene[]).map(s=>[s.id,s]));
function pathAtRevision<P extends S2Progress|S2E2Progress>(origin:P,target:P,rev:number,scenes:Map<string,GraphScene>,transition:(p:P,a:ContinuationAction)=>P|null):boolean{
 if(rev>=scenes.size)return false;
 let visited=0;
 function walk(current:P,depth:number,seen:Set<string>):boolean{
  if(++visited>20000||depth>rev||seen.has(current.sceneId)||Object.entries(current.flags).some(([k,v])=>target.flags[k]!==v))return false;
  if(current.sceneId===target.sceneId)return depth===rev&&same(current,target);
  const scene=scenes.get(current.sceneId);if(!scene||scene.kind==='terminal')return false;
  const path=new Set(seen).add(current.sceneId);
  const actions:ContinuationAction[]=scene.choices?.length?scene.choices.filter(c=>!(c.effects??[]).some(e=>e.kind==='setFlag'&&target.flags[e.flag!]!==e.value)).map(c=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];
  return actions.some(a=>{const next=transition(current,a);return next!==null&&walk(next,depth+1,path);});
 }
 return walk(origin,0,new Set());
}
export function verifiedLastOnlinePremiere(v:unknown):v is PreviewSnapshot{
 if(!isRecord(v)||!exact(v,['origin','current','revision'])||!revision(v.revision)||!createS2E2Origin(v.origin,v.current))return false;
 return pathAtRevision(v.origin as S2Progress,v.current as S2Progress,v.revision,e1Scenes,transitionS2);
}
export function verifyLastOnlineContinuationRecord(v:unknown):v is LastOnlineContinuationRecord{
 if(!isRecord(v)||!exact(v,['origin','current','revision','preview','graphSha'])||!revision(v.revision)||typeof v.graphSha!=='string'||!verifiedLastOnlinePremiere(v.preview)||!verifyE2Record(v.origin,v.current))return false;
 const origin=createS2E2Origin(v.preview.origin,v.preview.current)!;
 if(!same(origin,v.origin as S2E2Progress))return false;
 return pathAtRevision(origin,v.current as S2E2Progress,v.revision,e2Scenes,(p,a)=>transitionS2E2(origin,p,a));
}
export async function lastOnlineGraphDigest(){
 const bytes=new TextEncoder().encode(JSON.stringify([e1Graph.premiere,e2Graph]));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash)).map(n=>n.toString(16).padStart(2,'0')).join('');
}
const reply=(body:unknown,status=200)=>{const response=jsonResponse(body,status);response.headers.set('Cache-Control','private, no-store');return response;};
export async function handleLastOnlineContinuation(request:Request,deps:LastOnlineContinuationDependencies):Promise<Response>{
 if(!deps.enabled)return reply({error:'NOT_FOUND'},404);
 if(request.method!=='GET'&&request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let telegramId:number;try{telegramId=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}catch{return reply({error:'UNAUTHORIZED'},401);}
 let action:{kind:'start'}|({revision:number}&ContinuationAction)|undefined;
 if(request.method==='POST')try{
  const value=await request.json();if(!isRecord(value))return reply({error:'INVALID_ACTION'},400);
  if(value.kind==='start'&&exact(value,['kind']))action={kind:'start'};
  else if(value.kind==='advance'&&revision(value.revision)&&exact(value,['kind','revision']))action={kind:'advance',revision:value.revision};
  else if(value.kind==='choose'&&revision(value.revision)&&exact(value,['kind','revision','choiceId'])&&typeof value.choiceId==='string'&&/^s2e2_[a-z0-9_]{1,120}$/.test(value.choiceId))action={kind:'choose',choiceId:value.choiceId,revision:value.revision};
  if(!action)return reply({error:'INVALID_ACTION'},400);
 }catch{return reply({error:'INVALID_ACTION'},400);}
 try{
  const player=await deps.repository.getOrCreatePlayer(telegramId);
  if(!await deps.canAccess(player))return action?reply({error:'SEASON_REQUIRED'},403):reply({status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'});
  const graphSha=await lastOnlineGraphDigest();
  const valid=(record:LastOnlineContinuationRecord)=>record.graphSha===graphSha&&verifyLastOnlineContinuationRecord(record);
  const ready=(record:LastOnlineContinuationRecord)=>valid(record)?reply({status:'ready',episodePreviewFree:false,season2Owned:true,origin:record.origin,current:record.current,revision:record.revision,completed:terminalS2E2(record.origin,record.current)}):reply({error:'INVALID_S2_RECORD'},503);
  const existing=await deps.store.read(player.id);
  if(existing){
   if(!valid(existing))return reply({error:'INVALID_S2_RECORD'},503);
   if(!action||action.kind==='start')return ready(existing);
   if(action.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const transition:ContinuationAction=action.kind==='choose'?{kind:'choose',choiceId:action.choiceId}:{kind:'advance'};
   const next=transitionS2E2(existing.origin,existing.current,transition);
   if(!next||!verifyLastOnlineContinuationRecord({...existing,current:next,revision:existing.revision+1}))return reply({error:'INVALID_TRANSITION'},400);
   const saved=await deps.store.commit(player.id,existing.revision,existing.current,next,graphSha);
   return saved?ready(saved):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
  }
  const preview=await deps.readPreview(player.id);
  if(!verifiedLastOnlinePremiere(preview))return action?reply({error:'FIRST_EPISODE_REQUIRED'},409):reply({status:'blocked',episodePreviewFree:false,season2Owned:true,reason:'FIRST_EPISODE_REQUIRED'});
  if(!action)return reply({status:'eligible',episodePreviewFree:false,season2Owned:true});
  if(action.kind!=='start')return reply({error:'START_REQUIRED'},409);
  const origin=createS2E2Origin(preview.origin,preview.current);if(!origin)return reply({error:'INVALID_S2_RECORD'},503);
  const started=await deps.store.start(player.id,preview,origin,graphSha);
  return started?ready(started):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
 }catch{return reply({error:'SEASON2_UNAVAILABLE'},503);}
}
export function createLastOnlineContinuationStore(url:string,key:string,fetcher:typeof fetch=fetch):LastOnlineContinuationStore{
 const root=url.replace(/\/$/,'')+'/rest/v1/rpc/';
 async function rpc(name:string,body:Record<string,unknown>){
  const res=await fetcher(root+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});
  if(!res.ok)throw Error('LAST_ONLINE_S2E2_STORE_UNAVAILABLE');
  const r=await res.json();if(r===null)return null;if(!verifyLastOnlineContinuationRecord(r))throw Error('INVALID_S2_RECORD');return r;
 }
 return {
  read:id=>rpc('lumi_last_online_s2_e2_read',{p_player_id:id}),
  start:(id,preview,origin,graphSha)=>rpc('lumi_last_online_s2_e2_start',{p_player_id:id,p_preview:preview,p_origin:origin,p_graph_sha:graphSha}),
  commit:(id,revision,current,next,graphSha)=>rpc('lumi_last_online_s2_e2_commit',{p_player_id:id,p_revision:revision,p_current:current,p_next:next,p_graph_sha:graphSha}),
 };
}

export function createLastOnlineS2Preapproval(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(order:StarPaymentOrder,queryId:string,preview:PreviewSnapshot,ownerPrice:number):Promise<boolean>=>{
  if(order.productId!=='season:last-online:season-2'||order.amount!==ownerPrice||!verifiedLastOnlinePremiere(preview))return false;
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_last_online_s2_e2_preapprove',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_payment_id:order.id,p_player_id:order.playerId,p_query_id:queryId,p_preview:preview,p_expected_price:ownerPrice})});
  if(!response.ok)throw Error('LAST_ONLINE_S2E2_PREAPPROVAL_UNAVAILABLE');
  return (await response.json())===true;
 };
}
