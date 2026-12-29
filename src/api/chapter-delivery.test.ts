import {describe,it,expect,vi} from 'vitest';
import {handleChapterDispatch,verifyReleasedChapter,sendChapterTelegramMessage,chapterNoticeText,createChapterDispatchStore,type ChapterDispatchStore,type ApprovedChapterRelease} from '../../supabase/functions/lumi-api/routes/chapter-dispatch';
const release:ApprovedChapterRelease={chapterId:'memory-for-two-s1-e2',storyId:'memory-for-two',releaseSha:'a'.repeat(40),assetPath:'assets/index-Abc.js',assetSha256:'b'.repeat(64),releasedAt:'2000-01-01T00:00:00Z',approved:true,approvedAt:'2000-01-01T00:00:00Z',maxNotices:20};
const operator='test-secret-'.repeat(4);
const request=(body:unknown,token=operator,method='POST')=>new Request('https://example.test/internal/chapter-dispatch',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
function mockStore():ChapterDispatchStore{
 let claimed=0;
 return {
  getRelease:vi.fn(async()=>release),
  claim:vi.fn(async()=>++claimed<=8?'claim-'+claimed:null),
  begin:vi.fn(async(id)=>id==='claim-2'?null:{telegramUserId:123,language:'ru' as const}),
  finish:vi.fn(async()=>undefined),
  status:vi.fn(async()=>({remainingCapacity:17,claimedTotal:3,eligibleWaiting:5,needsReview:1}))
 };
}
describe('non-public chapter dispatcher',()=>{
 it('fails closed without explicit activation, operator secret, release approval or public verification',async()=>{
  const store=mockStore(), send=vi.fn(async()=>({outcome:'sent' as const})),verify=vi.fn(async()=>true);
  const deps={enabled:true,operatorSecret:operator,store,send,verify};
  expect((await handleChapterDispatch(request({chapterId:release.chapterId},'reader-initdata'),deps)).status).toBe(401);
  expect((await handleChapterDispatch(request({chapterId:release.chapterId}),{...deps,enabled:false})).status).toBe(404);
  expect((await handleChapterDispatch(request({chapterId:release.chapterId}),{...deps,operatorSecret:'weak'})).status).toBe(404);
  expect((await handleChapterDispatch(request({chapterId:release.chapterId,limit:6}),deps)).status).toBe(400);
  expect((await handleChapterDispatch(request({chapterId:release.chapterId},operator,'GET'),deps)).status).toBe(405);
  expect(store.getRelease).not.toHaveBeenCalled();
  expect((await handleChapterDispatch(request({chapterId:release.chapterId}),{...deps,verify:async()=>false})).status).toBe(409);
  expect((await handleChapterDispatch(request({chapterId:release.chapterId}),{...deps,store:{...store,getRelease:async()=>({...release,approved:false})}})).status).toBe(409);
  expect(store.claim).not.toHaveBeenCalled();expect(send).not.toHaveBeenCalled();
 });
 it('defaults to dry-run and reports eligible waiting and remaining capacity without a claim',async()=>{
   const store=mockStore(), send=vi.fn(async()=>({outcome:'sent' as const}));
   const res=await handleChapterDispatch(request({chapterId:release.chapterId}),{enabled:true,operatorSecret:operator,store,send,verify:async()=>true});
   expect(await res.json()).toMatchObject({dryRun:true,claimed:0,eligibleWaiting:5,remainingCapacity:17});
   expect(store.claim).not.toHaveBeenCalled();expect(send).not.toHaveBeenCalled();
 });
 it('checks consent again before send and caps work; an uncertain result is recorded and stops the batch',async()=>{
  const store=mockStore();const send=vi.fn().mockResolvedValueOnce({outcome:'sent'}).mockResolvedValueOnce({outcome:'uncertain',reason:'transport'});
  const deps={enabled:true,operatorSecret:operator,store,send,verify:async()=>true};
  const response=await handleChapterDispatch(request({chapterId:release.chapterId,limit:5,dryRun:false}),deps);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({claimed:3,sent:1,cancelled:1,uncertain:1,remainingCapacity:17,claimedTotal:3,eligibleWaiting:5,needsReview:1});
  expect(send).toHaveBeenCalledTimes(2);
  expect(store.finish).toHaveBeenCalledWith('claim-1','sent',undefined);
  expect(store.finish).toHaveBeenCalledWith('claim-3','uncertain','transport');
  expect(store.claim).toHaveBeenCalledTimes(3);
 });
 it('never retries a send when the finish record cannot be persisted',async()=>{
  const store=mockStore();store.finish=vi.fn(async()=>{throw Error('db down')});
  const send=vi.fn(async()=>({outcome:'sent' as const}));
  expect((await handleChapterDispatch(request({chapterId:release.chapterId,limit:5,dryRun:false}),{enabled:true,operatorSecret:operator,store,send,verify:async()=>true})).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(1);expect(store.claim).toHaveBeenCalledTimes(1);
 });
 it('classifies genuine Telegram rejection vs uncertainty without real requests',async()=>{
   const rejected=await sendChapterTelegramMessage('fake',123,'test',async()=>new Response(JSON.stringify({ok:false,error_code:403}),{status:403}));
   expect(rejected).toEqual({outcome:'failed',reason:'telegram_403'});
   const unknown=await sendChapterTelegramMessage('fake',123,'test',async()=>{throw Error('network')});
   expect(unknown.outcome).toBe('uncertain');
   const gateway=await sendChapterTelegramMessage('fake',123,'test',async()=>new Response(JSON.stringify({ok:false,error_code:502}),{status:502}));
   expect(gateway.outcome).toBe('uncertain');
   const success=await sendChapterTelegramMessage('fake',123,'test',async()=>new Response(JSON.stringify({ok:true,result:{message_id:1}}),{status:200}));
   expect(success).toEqual({outcome:'sent'});
 });
 it('localizes a single spoiler-free chapter notice and uses only the canonical story link',()=>{
   for(const [language,title] of [['ru','Память на двоих'],['en','A Memory for Two'],['ko','두 사람의 기억'],['de','Erinnerung für zwei']] as const){
     const text=chapterNoticeText(release,language);
     expect(text).toContain(title);expect(text).toContain('https://t.me/lumi_history_bot?startapp=story_memory-for-two');
     expect(text).not.toContain('123');
   }
 });
 it('service REST adapter scopes the release and passes exact immutable proof to claim RPC',async()=>{
   const responses=[new Response(JSON.stringify([{chapter_id:release.chapterId,story_id:release.storyId,release_sha:release.releaseSha,asset_path:release.assetPath,asset_sha256:release.assetSha256,released_at:release.releasedAt,approved:true,approved_at:release.approvedAt,max_notices:20}])),new Response(JSON.stringify('claim-1')),new Response(JSON.stringify({telegram_user_id:123,language:'ko'})),new Response('true'),new Response(JSON.stringify({remaining_capacity:0,claimed_total:20,eligible_waiting:4,needs_review:1}))];
   const fetcher=vi.fn(async(_url:string,_init?:RequestInit)=>responses.shift()!);
   const adapter=createChapterDispatchStore('https://db.test','synthetic-secret',fetcher as any);
   expect(await adapter.getRelease(release.chapterId)).toEqual(release);
   expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('chapter_id')).toBe('eq.'+release.chapterId);
   expect(await adapter.claim(release)).toBe('claim-1');
   expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({p_chapter_id:release.chapterId,p_release_sha:release.releaseSha,p_asset_sha256:release.assetSha256});
   expect(await adapter.begin('claim-1')).toEqual({telegramUserId:123,language:'ko'});
   await adapter.finish('claim-1','uncertain','transport');
   expect(await adapter.status(release.chapterId)).toMatchObject({remainingCapacity:0,eligibleWaiting:4});
 });
 it('verifies fixed public origin, actual index references and exact JS hash; mismatches fail closed',async()=>{
   const artifact='const episode='+JSON.stringify(release.chapterId)+';';
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(artifact));
   const assetSha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   const published={...release,assetSha256};
   const fetcher=vi.fn(async(url:string)=>new Response(url.includes('/assets/')?artifact:'<script type="module" src="/lumi-stories/assets/index-Abc.js"></script>'));
   expect(await verifyReleasedChapter(published,fetcher as any)).toBe(true);
   expect(fetcher.mock.calls.every(([url])=>new URL(url).origin==='https://zuev1ilya11-afk.github.io')).toBe(true);
   expect(await verifyReleasedChapter({...published,assetSha256:'0'.repeat(64)},fetcher as any)).toBe(false);
   expect(await verifyReleasedChapter({...published,assetPath:'https://other.invalid/js'},fetcher as any)).toBe(false);
 });
});
