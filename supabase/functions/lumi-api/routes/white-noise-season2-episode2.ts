import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';
import type {LumiRepository,Player} from '../../_shared/repository.ts';
import {GRAPH_SHA,initializeE2,verifyFrozenE1,verifySnapshot,transition,terminal,record,exactly,revision,samePrevious,type E2Action,type E2Progress,type Snapshot,type FrozenE1} from '../../_shared/whiteNoiseS2E2/contract.ts';
export type E2Record=Snapshot&{previous:FrozenE1;graphSha:string};
export type E2Store={read(id:string):Promise<E2Record|null>;start(id:string,previous:FrozenE1,origin:E2Progress):Promise<E2Record|null>;commit(id:string,revision:number,current:E2Progress,next:E2Progress):Promise<E2Record|null>};
export type E2Deps={enabled:boolean;botToken:string;nowSeconds:number;repository:Pick<LumiRepository,'getOrCreatePlayer'>;readPrevious(id:string):Promise<unknown>;canAccessS1(player:Player):Promise<boolean>;canAccessPremiere(player:Player):Promise<boolean>;store:E2Store};
const reply=(body:unknown,status=200)=>{const res=jsonResponse(body,status);res.headers.set('Cache-Control','private, no-store');return res;};
const blocked=(reason:'PREVIOUS_REQUIRED'|'ACCESS_REQUIRED')=>reply({status:'blocked',reason});
function valid(v:unknown):v is E2Record{return record(v)&&exactly(v,['previous','graphSha','origin','current','revision'])&&v.graphSha===GRAPH_SHA&&verifySnapshot(v.previous,{origin:v.origin,current:v.current,revision:v.revision});}
const ready=(v:E2Record)=>reply({status:'ready',origin:v.origin,current:v.current,revision:v.revision,completed:terminal(v.current)});
export async function handleWnS2E2(req:Request,d:E2Deps):Promise<Response>{
 if(!d.enabled)return reply({error:'NOT_FOUND'},404);
 if(req.method!=='GET'&&req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let id:number;try{id=(await verifyTelegramInitData(req.headers.get('X-Telegram-Init-Data')??'',d.botToken,d.nowSeconds)).id;}catch{return reply({error:'UNAUTHORIZED'},401);}
 let a:{kind:'start'}|({revision:number}&E2Action)|undefined;
 if(req.method==='POST')try{
  const v=await req.json();if(!record(v))return reply({error:'INVALID_ACTION'},400);
  if(v.kind==='start'&&exactly(v,['kind']))a={kind:'start'};
  else if(v.kind==='advance'&&revision(v.revision)&&exactly(v,['kind','revision']))a={kind:'advance',revision:v.revision};
  else if(v.kind==='choose'&&revision(v.revision)&&exactly(v,['kind','revision','choiceId'])&&typeof v.choiceId==='string'&&/^wn_s2e2_q[45]_[a-z]{1,32}$/.test(v.choiceId))a={kind:'choose',revision:v.revision,choiceId:v.choiceId};
  if(!a)return reply({error:'INVALID_ACTION'},400);
 }catch{return reply({error:'INVALID_ACTION'},400);}
 try{
  const player=await d.repository.getOrCreatePlayer(id);
  if(!await d.canAccessS1(player)||!await d.canAccessPremiere(player))return a?reply({error:'ACCESS_REQUIRED'},403):blocked('ACCESS_REQUIRED');
  const previous=await d.readPrevious(player.id);
  if(!verifyFrozenE1(previous))return a?reply({error:'PREVIOUS_REQUIRED'},409):blocked('PREVIOUS_REQUIRED');
  const existing=await d.store.read(player.id);
  if(existing){
   if(!valid(existing)||!samePrevious(existing.previous,previous))return reply({error:'WN_S2E2_ANCESTRY_INVALID'},503);
   if(!a||a.kind==='start')return ready(existing);
   if(a.revision!==existing.revision)return reply({error:'STALE_PROGRESS'},409);
   const next=transition(existing.previous,{origin:existing.origin,current:existing.current,revision:existing.revision},a.kind==='choose'?{kind:'choose',choiceId:a.choiceId}:{kind:'advance'});
   if(!next)return reply({error:'INVALID_TRANSITION'},400);
   const saved=await d.store.commit(player.id,existing.revision,existing.current,next);
   return saved&&valid(saved)&&samePrevious(saved.previous,previous)?ready(saved):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
  }
  if(!a)return reply({status:'eligible'});
  if(a.kind!=='start')return reply({error:'START_REQUIRED'},409);
  const origin=initializeE2(previous)!;const started=await d.store.start(player.id,previous,origin);
  return started&&valid(started)&&samePrevious(started.previous,previous)?ready(started):reply({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
 }catch{return reply({error:'WN_S2E2_UNAVAILABLE'},503);}
}
export async function wnS2E2SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{try{const r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_s2_e2_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return r.ok&&await r.json()==='lumi-wn-s2-e2-v1';}catch{return false;}}
export function createWnS2E2Store(url:string,key:string,fetcher:typeof fetch=fetch):E2Store{
 const root=url.replace(/\/$/,'')+'/rest/v1/rpc/';async function rpc(name:string,body:Record<string,unknown>){const res=await fetcher(root+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});if(!res.ok)throw Error('WN_S2E2_STORE_UNAVAILABLE');const r=await res.json();if(r!==null&&!valid(r))throw Error('WN_S2E2_ANCESTRY_INVALID');return r as E2Record|null;}
 return {read:id=>rpc('lumi_wn_s2_e2_read',{p_player_id:id}),start:(id,previous,origin)=>rpc('lumi_wn_s2_e2_start',{p_player_id:id,p_previous:previous,p_origin:origin,p_graph_sha:GRAPH_SHA}),commit:(id,revision,current,next)=>rpc('lumi_wn_s2_e2_commit',{p_player_id:id,p_revision:revision,p_current:current,p_next:next,p_graph_sha:GRAPH_SHA})};
}
