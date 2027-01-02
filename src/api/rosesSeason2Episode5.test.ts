import {afterEach,describe,expect,it,vi} from 'vitest';
import {ROSES_E5_ID,episode5MatchesPredecessor,rosesSeason2Episode5Request} from './rosesSeason2Episode5';
import type {ProgressDto} from './types';
const origin:ProgressDto={storyId:'house-of-black-roses',seasonId:'season-2',episodeId:ROSES_E5_ID,sceneId:'br2e5_start',junhoScore:0,taeyunScore:2,truthScore:3,riskScore:1,flags:{br2e1_s1_final:'lucian',br2e1_evidence:'photo'}};
const ready={status:'ready',episodePreviewFree:false,season2Owned:true,origin,current:origin,revision:0,completed:false};
function useReply(value:unknown,status=200){const fetcher=vi.fn(async()=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}}));vi.stubGlobal('fetch',fetcher);vi.stubEnv('VITE_LUMI_API_URL','https://synthetic.invalid/');return fetcher;}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe('Roses paid continuation HTTP contract',()=>{
 it('uses only signed scoped continuation GET/POST actions and no state payload',async()=>{
  const f=useReply(ready);await rosesSeason2Episode5Request('signed');
  await rosesSeason2Episode5Request('signed',{kind:'start'});await rosesSeason2Episode5Request('signed',{kind:'advance',revision:4});await rosesSeason2Episode5Request('signed',{kind:'choose',choiceId:'br2e5_adrian_continue',revision:5});
  const calls=f.mock.calls as unknown as [string,RequestInit][];
  expect(calls.map(([url,opts])=>[url,opts.method,opts.cache,opts.headers,opts.body])).toEqual([
   ['https://synthetic.invalid/roses-season2-episode5-continuation','GET','no-store',{'X-Telegram-Init-Data':'signed'},undefined],
   ['https://synthetic.invalid/roses-season2-episode5-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"start"}'],
   ['https://synthetic.invalid/roses-season2-episode5-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"advance","revision":4}'],
   ['https://synthetic.invalid/roses-season2-episode5-continuation','POST','no-store',{'X-Telegram-Init-Data':'signed','Content-Type':'application/json'},'{"kind":"choose","choiceId":"br2e5_adrian_continue","revision":5}']]);
 });
 it('fails closed without signed data or on foreign choice/revision/client-supplied state',async()=>{
  const f=useReply(ready);await expect(rosesSeason2Episode5Request('')).rejects.toThrow();
  for(const a of [{kind:'choose',choiceId:'br2e1_adrian_kiss',revision:0},{kind:'advance',revision:-1},{kind:'start',flags:{pretend:true}}] as const)await expect(rosesSeason2Episode5Request('signed',a as any)).rejects.toThrow();expect(f).not.toHaveBeenCalled();
 });
 it('rejects forged entitlement, malformed reason/state and cross-episode origin',async()=>{
  for(const v of [{...ready,season2Owned:false},{status:'eligible',episodePreviewFree:false,season2Owned:false},{status:'blocked',episodePreviewFree:false,season2Owned:true,reason:'SEASON_REQUIRED'},{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'invented'},{...ready,origin:{...origin,episodeId:'house-of-black-roses-s2-e1'}},{...ready,current:{...origin,flags:{...origin.flags,br2e1_s1_final:'self'}}},{...ready,revision:1.2},{...ready,current:{...origin,junhoScore:NaN}},{...ready,current:{...origin,truthScore:origin.truthScore+1}},{...ready,current:{...origin,flags:{...origin.flags,br2e5_unknown:'x'}}},{...ready,current:{...origin,flags:{...origin.flags,br2e5_relationship_end:'forged'}}},{...ready,origin:{...origin,flags:{...origin.flags,br2e5_resolution:'release'}},current:{...origin,flags:{...origin.flags,br2e5_resolution:'release'}}}]){useReply(v);await expect(rosesSeason2Episode5Request('signed')).rejects.toThrow();}
  useReply({status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'});expect((await rosesSeason2Episode5Request('signed')).status).toBe('blocked');
 });
 it('accepts exact power terminal and rejects cross-route or forced relationship flags',async()=>{const current={...origin,sceneId:'br2e5_end_power',flags:{...origin.flags,br2e5_resolution:'power',br2e5_witness_plan:'inside'}};useReply({...ready,current,revision:25,completed:true});expect((await rosesSeason2Episode5Request('signed')).status).toBe('ready');for(const wrong of [{...current,sceneId:'br2e5_end'},{...current,flags:{...current.flags,br2e5_relationship_end:'adrian'}},{...current,flags:{...current.flags,br2e5_resolution:'seal'}}]){useReply({...ready,current:wrong,revision:25,completed:true});await expect(rosesSeason2Episode5Request('signed')).rejects.toThrow();}});
 it('accepts origin only when inherited flags/scores exactly equal frozen E4 finale',()=>{
  const frozen={...origin,episodeId:'house-of-black-roses-s2-e4',sceneId:'br2e4_end'};expect(episode5MatchesPredecessor(origin,frozen)).toBe(true);expect(episode5MatchesPredecessor(origin,{...frozen,sceneId:'br2e4_start'})).toBe(false);
  for(const changed of [{...origin,riskScore:9},{...origin,flags:{...origin.flags,foo:true}},{...origin,flags:{br2e1_s1_final:'lucian'}},{...origin,flags:{...origin.flags,br2e1_evidence:'fake'}}])expect(episode5MatchesPredecessor(changed,frozen)).toBe(false);
 });
 it('propagates stale or unpaid HTTP error and never retries action on its own',async()=>{
  for(const status of [403,409,400,404]){const f=useReply({error:'test'},status);await expect(rosesSeason2Episode5Request('signed',{kind:'advance',revision:0})).rejects.toMatchObject({status});expect(f).toHaveBeenCalledOnce();}
 });
});
