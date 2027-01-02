import {afterEach,describe,expect,it,vi} from 'vitest';
import {LAST_ONLINE_E2_ID,continuationMatchesPremiere,lastOnlineSeason2ContinuationRequest} from './lastOnlineSeason2Continuation';
import type {ProgressDto} from './types';
const origin:ProgressDto={storyId:'last-online',seasonId:'season-2',episodeId:LAST_ONLINE_E2_ID,sceneId:'s2e2_01',junhoScore:0,taeyunScore:2,truthScore:3,riskScore:1,flags:{ep5_ending:'taeyun',s2e1_evidence:'photo'}};
const ready={status:'ready',episodePreviewFree:false,season2Owned:true,origin,current:origin,revision:0,completed:false};
function useReply(value:unknown,status=200){const fetcher=vi.fn(async()=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}}));vi.stubGlobal('fetch',fetcher);vi.stubEnv('VITE_LUMI_API_URL','https://synthetic.invalid/');return fetcher;}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe('Last Online paid continuation HTTP contract',()=>{
 it('uses only signed scoped continuation GET/POST actions and no state payload',async()=>{
  const f=useReply(ready);await lastOnlineSeason2ContinuationRequest('signed');
  await lastOnlineSeason2ContinuationRequest('signed',{kind:'start'});await lastOnlineSeason2ContinuationRequest('signed',{kind:'advance',revision:4});await lastOnlineSeason2ContinuationRequest('signed',{kind:'choose',choiceId:'s2e2_proof_verified',revision:5});
  const calls=f.mock.calls as unknown as [string,RequestInit][];
  expect(calls.map(([url,opts])=>[url,opts.method,opts.cache,opts.headers,opts.body])).toEqual([
   ['https://synthetic.invalid/last-online-season2-continuation','GET','no-store',{'X-Telegram-Init-Data':'signed'},undefined],
   ['https://synthetic.invalid/last-online-season2-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"start"}'],
   ['https://synthetic.invalid/last-online-season2-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"advance","revision":4}'],
   ['https://synthetic.invalid/last-online-season2-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"choose","choiceId":"s2e2_proof_verified","revision":5}']]);
 });
 it('fails closed without signed data or on foreign choice/revision/client-supplied state',async()=>{
  const f=useReply(ready);await expect(lastOnlineSeason2ContinuationRequest('')).rejects.toThrow();
  for(const a of [{kind:'choose',choiceId:'s2e1_evidence_clip',revision:0},{kind:'advance',revision:-1},{kind:'start',flags:{pretend:true}}] as const)await expect(lastOnlineSeason2ContinuationRequest('signed',a as any)).rejects.toThrow();expect(f).not.toHaveBeenCalled();
 });
 it('rejects forged entitlement, malformed reason/state and cross-episode origin',async()=>{
  for(const v of [{...ready,season2Owned:false},{status:'eligible',episodePreviewFree:false,season2Owned:false},{status:'blocked',episodePreviewFree:false,season2Owned:true,reason:'SEASON_REQUIRED'},{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'invented'},{...ready,origin:{...origin,episodeId:'last-online-s2-e1'}},{...ready,current:{...origin,flags:{...origin.flags,ep5_ending:'self'}}},{...ready,current:{...origin,truthScore:origin.truthScore+1}},{...ready,revision:1.2},{...ready,current:{...origin,junhoScore:NaN}}]){useReply(v);await expect(lastOnlineSeason2ContinuationRequest('signed')).rejects.toThrow();}
  useReply({status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'});expect((await lastOnlineSeason2ContinuationRequest('signed')).status).toBe('blocked');
 });
 it('accepts origin only when inherited flags/scores exactly equal frozen E1 finale',()=>{
  const frozen={...origin,episodeId:'last-online-s2-e1',sceneId:'s2e1_32'};expect(continuationMatchesPremiere(origin,frozen)).toBe(true);expect(continuationMatchesPremiere(origin,{...frozen,sceneId:'s2e1_01'})).toBe(false);
  for(const changed of [{...origin,riskScore:9},{...origin,flags:{...origin.flags,foo:true}},{...origin,flags:{ep5_ending:'taeyun'}},{...origin,flags:{...origin.flags,s2e1_evidence:'fake'}}])expect(continuationMatchesPremiere(changed,frozen)).toBe(false);
 });
 it('propagates stale or unpaid HTTP error and never retries action on its own',async()=>{
  for(const status of [403,409,400]){const f=useReply({error:'test'},status);await expect(lastOnlineSeason2ContinuationRequest('signed',{kind:'advance',revision:0})).rejects.toMatchObject({status});expect(f).toHaveBeenCalledOnce();}
 });
});
