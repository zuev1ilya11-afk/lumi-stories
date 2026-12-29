// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {summarizeAnalytics,handleAdminAnalytics,isAnalyticsAdmin,fetchAnalyticsReport} from '../../supabase/functions/lumi-api/routes/admin-analytics';

const NOW='2026-12-28T19:00:00Z',token='test_lumi_token',seconds=Date.parse(NOW)/1000;
const a='owner00000000001',b='reader0000000002',c='reader0000000003';
const players=[a,b,c].map(id=>({id,created_at:'2026-12-28T00:00:00Z'}));
const chapter=['last-online-s1-e1','house-of-black-roses-s1-e1','memory-for-two-s1-e1'];
const event=(player_id:string,event_name:string,episode_id:string|null,timestamp=NOW)=>({player_id,event_name,episode_id,timestamp});
const events=[
 ...chapter.flatMap(e=>[event(a,'episode_started',e),event(a,'episode_finished',e)]),
 event(b,'app_opened',null),event(b,'app_opened',null),
 event(b,'episode_started',chapter[0],'2026-12-27T20:00:00Z'),event(b,'episode_started',chapter[0]),
 event(b,'episode_finished',chapter[0]),event(b,'episode_finished',chapter[0]),
 event(c,'app_opened',null),
 event(c,'episode_finished',chapter[1]), // a dropped start event must not inflate completion rate above 100%
 event(c,'purchase_clicked',chapter[1]),
];
const payment=(player_id:string,amount:number)=>({player_id,amount,paid_at:NOW});
const report=()=>summarizeAnalytics({players,events,payments:[payment(a,149),payment(b,49)],testIds:new Set([a]),now:NOW});
async function signed(id:number){
 const params=new URLSearchParams({auth_date:String(seconds-30),user:JSON.stringify({id})});
 const sign=async(key:Uint8Array,data:string)=>new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(data)));
 const key=await sign(new TextEncoder().encode('WebAppData'),token);
 const hash=await sign(key,[...params.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n'));
 params.set('hash',[...hash].map(x=>x.toString(16).padStart(2,'0')).join(''));return params.toString();
}
describe('privacy-preserving owner reader analytics',()=>{
 it('excludes confirmed owner, deduplicates reads and opens, counts paid Stars only',()=>{
  const r=report();expect(r.registered).toBe(2);expect(r.excludedTests).toBe(1);expect(r.total).toEqual({opened:2,startedFirst:2,finishedFirst:2,payingReaders:1,purchases:1,stars:49});
  expect(r.episodes[0]).toMatchObject({started:1,finished:1,todayStarted:1,todayFinished:1});
  expect(r.episodes.find(e=>e.episodeId===chapter[1])).toMatchObject({started:1,finished:1});
  expect(r.episodes.find(e=>e.episodeId===chapter[2])).toMatchObject({started:0,finished:0});
  expect(r.readers).toHaveLength(2);expect(JSON.stringify(r)).not.toContain(a);
 });
 it('counts exact Moscow midnight as today and retains previous-day starts',()=>{
  const r=summarizeAnalytics({players,events:[event(b,'episode_started',chapter[0],'2026-12-27T20:59:00Z'),event(b,'episode_finished',chapter[0],'2026-12-27T21:00:00+00:00')],payments:[],testIds:new Set([a]),now:NOW});
  expect(r.episodes[0]).toMatchObject({started:1,finished:1,todayStarted:1,todayFinished:1});expect(r.today.finishedFirst).toBe(1);
 });
 it('fails closed if the server allowlist is missing, mismatched or empty; matches exact verified ID',async()=>{
  const mocked=(rows:unknown,status=200)=>vi.fn(async()=>Response.json(rows,{status})) as unknown as typeof fetch;
  expect(await isAnalyticsAdmin('https://db.example','key',123,mocked([],404))).toBe(false);
  expect(await isAnalyticsAdmin('https://db.example','key',123,mocked([]))).toBe(false);
  expect(await isAnalyticsAdmin('https://db.example','key',123,mocked([{telegram_user_id:456}]))).toBe(false);
  expect(await isAnalyticsAdmin('https://db.example','key',123,mocked([{telegram_user_id:123}]))).toBe(true);
 });
 it('requires valid signed Telegram owner identity before reading any data',async()=>{
  const readReport=vi.fn(async()=>report());const deps={botToken:token,nowSeconds:seconds,authorize:async(id:number)=>id===123,readReport};
  const req=(data:string)=>new Request('https://example.test/admin/analytics',{headers:{'X-Telegram-Init-Data':data}});
  expect((await handleAdminAnalytics(req('bad'),deps)).status).toBe(401);
  expect((await handleAdminAnalytics(req(await signed(456)),deps)).status).toBe(403);
  expect((await handleAdminAnalytics(req(await signed(123)),{...deps,authorize:async()=>false})).status).toBe(403);
  expect(readReport).not.toHaveBeenCalled();
  const response=await handleAdminAnalytics(req(await signed(123)),deps);expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('no-store');expect(readReport).toHaveBeenCalledOnce();
 });
 it('reports database failure without leaking errors or private data',async()=>{
  const response=await handleAdminAnalytics(new Request('https://example.test/admin/analytics',{headers:{'X-Telegram-Init-Data':await signed(123)}}),{botToken:token,nowSeconds:seconds,authorize:async(id:number)=>id===123,readReport:async()=>{throw new Error('confidential');}});
  expect(response.status).toBe(503);expect(await response.json()).toEqual({error:'ANALYTICS_UNAVAILABLE'});
 });
 it('reads only minimal necessary fields and paid rows, no writes',async()=>{
  const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const u=new URL(String(input));const table=u.pathname.split('/').at(-1);const q=u.searchParams;
   expect(init?.method??'GET').toBe('GET');
   if(table==='lumi_analytics_admins'){expect(q.get('exclude_from_metrics')).toBe('eq.true');return Response.json([{telegram_user_id:123}]);}
   expect(q.get('select')).not.toContain('telegram_user_id');
   expect(q.get('select')).not.toContain('metadata');
   if(table==='star_payments'){expect(q.get('status')).toBe('eq.paid');return Response.json([payment(b,49)]);}
   if(table==='analytics_events')return Response.json(events);
   if(q.has('telegram_user_id'))return Response.json([{id:a}]);
   return Response.json(players);
  }) as unknown as typeof fetch;
  const r=await fetchAnalyticsReport('https://db.example','server-secret',NOW,fetcher);
  expect(r.total.finishedFirst).toBe(2);expect(r.excludedTests).toBe(1);
 });
});

describe('first-opening cohorts, exact Moscow retention days',()=>{
 const now='2026-12-28T19:00:00Z'; // 22:00 December 28 in Moscow, the current day is unfinished
 const ids=['owner','d1hit','d7hit','d1miss','d7miss','immature','d1only','returnToday','oldFirst','noOpen','futureOpen'];
 const users=ids.map(id=>({id,created_at:'2026-12-01T00:00:00Z'}));
 const open=(id:string,timestamp:string)=>event(id,'app_opened',null,timestamp);
 const summarize=(rows:ReturnType<typeof event>[])=>summarizeAnalytics({players:users,events:rows,payments:[],testIds:new Set(['owner']),now});
 it('deduplicates multiple opens, excludes owner, and uses first recorded opening not registration',()=>{
  const result=summarize([
   open('owner','2026-12-01T00:00:00Z'),open('owner','2026-12-02T00:00:00Z'),
   open('d1hit','2026-12-24T05:00:00Z'),open('d1hit','2026-12-24T17:00:00Z'),open('d1hit','2026-12-25T01:00:00Z'),open('d1hit','2026-12-25T02:00:00Z'),
   event('noOpen','episode_started',chapter[0],'2026-12-01T00:00:00Z'),
  ]);
  expect(result.retention).toEqual({d1:{eligible:1,returned:1,rate:100},d7:{eligible:0,returned:0,rate:null}});
 });
 it('uses exact Moscow dates at 21:00Z boundary and exact target day, irrespective of open order',()=>{
  const result=summarize([
   open('d1hit','2026-12-25T21:00:00Z'),open('d1hit','2026-12-25T20:59:59Z'),
   open('d1miss','2026-12-23T21:00:00Z'),open('d1miss','2026-12-23T20:59:59Z'), // hit; first date Dec23
   open('oldFirst','2026-12-25T21:00:00Z'),open('oldFirst','2026-12-24T00:00:00Z'), // first Dec24; Dec26 isn't D1
   open('d7hit','2026-12-19T21:00:00Z'),open('d7hit','2026-12-26T21:00:00Z'), // Dec20 to Dec27
   open('d7miss','2026-12-18T21:00:00Z'),open('d7miss','2026-12-24T21:00:00Z'), // Dec19 to Dec25, D6
  ]);
  expect(result.retention).toEqual({d1:{eligible:5,returned:2,rate:40},d7:{eligible:2,returned:1,rate:50}});
 });
 it('only includes cohorts whose entire D1 or D7 Moscow calendar day has elapsed',()=>{
  const result=summarize([
   open('immature','2026-12-27T00:00:00Z'),open('immature','2026-12-28T00:00:00Z'),
   open('d1only','2026-12-26T00:00:00Z'), // Dec27 D1 complete
   open('returnToday','2026-12-21T00:00:00Z'),open('returnToday','2026-12-28T00:00:00Z'), // D7 isn't complete despite early return
   open('futureOpen','2026-12-29T00:00:00Z'),
  ]);
  expect(result.retention).toEqual({d1:{eligible:2,returned:0,rate:0},d7:{eligible:0,returned:0,rate:null}});
 });
 it('uses null rather than zero percent for empty eligible cohorts',()=>{
  expect(summarize([]).retention).toEqual({d1:{eligible:0,returned:0,rate:null},d7:{eligible:0,returned:0,rate:null}});
 });
});
