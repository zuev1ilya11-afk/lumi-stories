import {constantTimeTextEqual,sendTelegramMessage} from '../../_shared/telegram-bot.ts';
import type {NoticeLanguage} from './chapter-subscriptions.ts';

export const MAX_BATCH=5;
export const MAX_RELEASE=20;
const chapterPattern=/^(last-online|house-of-black-roses|memory-for-two|midnight-pulse|white-noise)-s[1-9]\d*-e[1-9]\d*$/;
const assetPattern=/^assets\/index-[A-Za-z0-9_-]+\.js$/;
const gitShaPattern=/^[0-9a-f]{40}$/;
const digestPattern=/^[0-9a-f]{64}$/;
export type ApprovedChapterRelease={
 chapterId:string;
 storyId:string;
 releaseSha:string;
 assetPath:string;
 assetSha256:string;
 releasedAt:string;
 approved:boolean;
 approvedAt:string;
 maxNotices:number;
};
export type Outcome='sent'|'failed'|'uncertain';
export type DeliveryResult={outcome:Outcome;reason?:string};
export type Recipient={telegramUserId:number;language:NoticeLanguage};
export interface ChapterDispatchStore{
 getRelease(chapterId:string):Promise<ApprovedChapterRelease|null>;
 claim(release:ApprovedChapterRelease):Promise<string|null>;
 begin(claimId:string):Promise<Recipient|null>;
 finish(claimId:string,outcome:Outcome,reason?:string):Promise<void>;
 status(chapterId:string):Promise<{remainingCapacity:number;claimedTotal:number;eligibleWaiting:number;needsReview:number}>;
}
type DispatchDeps={
 enabled:boolean;operatorSecret?:string;store:ChapterDispatchStore;
 verify:(release:ApprovedChapterRelease)=>Promise<boolean>;
 send:(telegramId:number,text:string)=>Promise<DeliveryResult>;
};
function response(payload:unknown,status=200){
 // No browser CORS and no identifiers are returned from the operator-only route.
 return new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
}
function isValidApprovedRelease(release:ApprovedChapterRelease,requestedId:string){
 const match=chapterPattern.exec(release.chapterId);
 const released=Date.parse(release.releasedAt),approved=Date.parse(release.approvedAt);
 return release.approved===true && release.chapterId===requestedId && match?.[1]===release.storyId &&
  gitShaPattern.test(release.releaseSha) && assetPattern.test(release.assetPath) && digestPattern.test(release.assetSha256) &&
  Number.isFinite(released)&&released<=Date.now()&&Number.isFinite(approved)&&approved<=Date.now()&&
  Number.isInteger(release.maxNotices)&&release.maxNotices>=1&&release.maxNotices<=MAX_RELEASE;
}
const TITLES:Record<string,Record<NoticeLanguage,string>>={
 'last-online':{ru:'Последний онлайн',en:'Last Seen',ko:'마지막 접속',de:'Zuletzt online'},
 'house-of-black-roses':{ru:'Дом чёрных роз',en:'House of Black Roses',ko:'검은 장미의 저택',de:'Haus der schwarzen Rosen'},
 'memory-for-two':{ru:'Память на двоих',en:'A Memory for Two',ko:'두 사람의 기억',de:'Erinnerung für zwei'},
 'midnight-pulse':{ru:'Пульс полуночи',en:'Midnight Pulse',ko:'자정의 맥박',de:'Mitternachtspuls'},
 'white-noise':{ru:'Белый шум',en:'White Noise',ko:'백색 소음',de:'Weißes Rauschen'},
};
export function chapterNoticeText(release:ApprovedChapterRelease,language:NoticeLanguage){
 const title=TITLES[release.storyId][language];
 const match=release.chapterId.match(/-s(\d+)-e(\d+)$/)!;
 const season=Number(match[1]),episode=Number(match[2]);
 const link='https://t.me/lumi_history_bot?startapp=story_'+release.storyId;
 const text={ru:`Вышел эпизод ${episode} сезона ${season} истории «${title}»!`,en:`Episode ${episode} of season ${season} of “${title}” is out!`,ko:`“${title}” 시즌 ${season}, 에피소드 ${episode} 공개!`,de:`Episode ${episode} der Staffel ${season} von „${title}“ ist erschienen!`}[language];
 const cancel={ru:'Отключить уведомления можно на странице истории.',en:'Turn off notifications on the story page.',ko:'이야기 페이지에서 알림을 끌 수 있어요.',de:'Benachrichtigungen lassen sich auf der Geschichtsseite ausschalten.'}[language];
 return text+'\n'+link+'\n\n'+cancel;
}
export async function handleChapterDispatch(request:Request,deps:DispatchDeps):Promise<Response>{
 // Must be both explicitly enabled and protected with an independent, long secret.
 if(!deps.enabled||!deps.operatorSecret||deps.operatorSecret.length<32)return response({error:'NOT_FOUND'},404);
 if(request.method!=='POST')return response({error:'METHOD_NOT_ALLOWED'},405);
 if(!constantTimeTextEqual(request.headers.get('Authorization')??'','Bearer '+deps.operatorSecret))return response({error:'UNAUTHORIZED'},401);
 let chapterId:string,limit:number,dryRun:boolean;
 try{
  const body=await request.json();
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='chapterId'&&k!=='limit'&&k!=='dryRun')||typeof body.chapterId!=='string'||!chapterPattern.test(body.chapterId))return response({error:'INVALID_RELEASE'},400);
  chapterId=body.chapterId;limit=body.limit??1;dryRun=body.dryRun??true;
  if(typeof dryRun!=='boolean')return response({error:'INVALID_DRY_RUN'},400);
  if(!Number.isInteger(limit)||limit<1||limit>MAX_BATCH)return response({error:'INVALID_BATCH'},400);
 }catch{return response({error:'INVALID_RELEASE'},400);}
 const counts={claimed:0,sent:0,failed:0,uncertain:0,cancelled:0};
 try{
  const release=await deps.store.getRelease(chapterId);
  if(!release||!isValidApprovedRelease(release,chapterId)||!(await deps.verify(release)))return response({error:'RELEASE_NOT_VERIFIED'},409);
  if(dryRun)return response({dryRun:true,...counts,...await deps.store.status(chapterId)});
  for(let i=0;i<limit;i++){
   // Database claim records a permanent unique reader/chapter reservation before any send.
   const claimId=await deps.store.claim(release);
   if(!claimId)break;
   counts.claimed++;
   // Fresh transactional consent + approval recheck directly before a single send attempt.
   const recipient=await deps.store.begin(claimId);
   if(!recipient){counts.cancelled++;continue;}
   let result:DeliveryResult;
   try{result=await deps.send(recipient.telegramUserId,chapterNoticeText(release,recipient.language));}
   catch{result={outcome:'uncertain',reason:'transport'};}
   counts[result.outcome]++;
   // If this write fails, the outbox stays 'sending' (nonretryable); stop the batch.
   await deps.store.finish(claimId,result.outcome,result.reason);
   // A definite Telegram rejection may be a rate limit; do not loop through other readers.
   if(result.outcome!=='sent')break;
  }
  return response({dryRun:false,...counts,...await deps.store.status(chapterId)});
 }catch{return response({...counts,error:'DISPATCH_STOPPED'},503);}
}
async function boundedBody(res:Response,max:number):Promise<Uint8Array>{
 if(!res.ok||!res.body)throw Error('PUBLIC_UNAVAILABLE');
 const declared=Number(res.headers.get('content-length')??0);
 if(declared>max)throw Error('PUBLIC_RESPONSE_TOO_LARGE');
 const reader=res.body.getReader(), chunks:Uint8Array[]=[];let total=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max)throw Error('PUBLIC_RESPONSE_TOO_LARGE');chunks.push(value);}
 }finally{await reader.cancel().catch(()=>undefined);}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 return bytes;
}
export async function verifyReleasedChapter(release:ApprovedChapterRelease,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  if(!isValidApprovedRelease(release,release.chapterId))return false;
  const root='https://zuev1ilya11-afk.github.io/lumi-stories/';
  const query='?release='+release.releaseSha;
  const options:RequestInit={cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12_000)};
  const html=new TextDecoder().decode(await boundedBody(await fetcher(root+query,options),256_000));
  const sources=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
  if(!sources.some(src=>new URL(src,root).href===root+release.assetPath))return false;
  const bytes=await boundedBody(await fetcher(root+release.assetPath+query,{...options,signal:AbortSignal.timeout(12_000)}),16_000_000);
  const digest=await crypto.subtle.digest('SHA-256',new Uint8Array(bytes).buffer);
  const sha=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  return sha===release.assetSha256&&new TextDecoder().decode(bytes).includes(JSON.stringify(release.chapterId));
 }catch{return false;}
}
export async function sendChapterTelegramMessage(botToken:string,telegramId:number,text:string,fetcher:typeof fetch=fetch):Promise<DeliveryResult>{
 let definitiveReason:string|undefined;
 try{
  await sendTelegramMessage(botToken,telegramId,text,async(input,init)=>{
   const res=await fetcher(input,{...init,redirect:'error',signal:AbortSignal.timeout(12_000)});
   // Only a valid explicit Telegram 4xx rejection is known not to have delivered.
   if([400,401,403,404,429].includes(res.status)){
    try{
     const body=await res.clone().json();
     if(body?.ok===false&&body.error_code===res.status)definitiveReason='telegram_'+res.status;
    }catch{/* malformed response remains uncertain */}
   }
   return res;
  });
  return {outcome:'sent'};
 }catch{return definitiveReason?{outcome:'failed',reason:definitiveReason}:{outcome:'uncertain',reason:'transport_or_response'};}
}
export function createChapterDispatchStore(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):ChapterDispatchStore{
 const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/';
 const headers={apikey:secretKey,'Content-Type':'application/json'};
 async function rpc(name:string,body:Record<string,unknown>){
  const res=await fetcher(root+'rpc/'+name,{method:'POST',headers,body:JSON.stringify(body)});
  if(!res.ok)throw Error('DISPATCH_STORE_FAILED');
  return res.json();
 }
 return {
  async getRelease(chapterId){
   const params=new URLSearchParams({select:'chapter_id,story_id,release_sha,asset_path,asset_sha256,released_at,approved,approved_at,max_notices',chapter_id:'eq.'+chapterId,limit:'1'});
   const res=await fetcher(root+'lumi_chapter_releases?'+params,{headers,cache:'no-store'});
   if(!res.ok)throw Error('DISPATCH_STORE_FAILED');
   const rows=await res.json();if(!Array.isArray(rows)||rows.length>1)throw Error('DISPATCH_STORE_FAILED');
   if(!rows.length)return null;
   const r=rows[0];return {chapterId:r.chapter_id,storyId:r.story_id,releaseSha:r.release_sha,assetPath:r.asset_path,assetSha256:r.asset_sha256,releasedAt:r.released_at,approved:r.approved,approvedAt:r.approved_at,maxNotices:r.max_notices};
  },
  async claim(release){
   const value=await rpc('lumi_claim_chapter_notice',{p_chapter_id:release.chapterId,p_release_sha:release.releaseSha,p_asset_sha256:release.assetSha256});
   if(value!==null&&typeof value!=='string')throw Error('DISPATCH_STORE_FAILED');
   return value;
  },
  async begin(claimId){
   const value=await rpc('lumi_begin_chapter_notice',{p_claim_id:claimId});
   if(value===null)return null;
   if(!Number.isSafeInteger(value.telegram_user_id)||value.telegram_user_id<=0||!['ru','en','ko','de'].includes(value.language))throw Error('DISPATCH_STORE_FAILED');
   return {telegramUserId:value.telegram_user_id,language:value.language};
  },
  async status(chapterId){
   const value=await rpc('lumi_chapter_dispatch_status',{p_chapter_id:chapterId});
   const fields=['remaining_capacity','claimed_total','eligible_waiting','needs_review'];
   if(!value||fields.some(k=>!Number.isSafeInteger(value[k])||value[k]<0))throw Error('DISPATCH_STORE_FAILED');
   return {remainingCapacity:value.remaining_capacity,claimedTotal:value.claimed_total,eligibleWaiting:value.eligible_waiting,needsReview:value.needs_review};
  },
  async finish(claimId,outcome,reason){
   const value=await rpc('lumi_finish_chapter_notice',{p_claim_id:claimId,p_outcome:outcome,p_reason:reason??null});
   if(value!==true)throw Error('DISPATCH_STORE_FAILED');
  }
 };
}
