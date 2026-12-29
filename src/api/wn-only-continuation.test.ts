// @vitest-environment node
import {expect,it} from 'vitest';
import {configuredContinuations,continuationSchemaReady,effectiveContinuations,memoryE3ReleaseEnabled,pulseE3ReleaseEnabled} from '../../supabase/functions/lumi-api/continuation-release';
import {saleReady,SEASON_PRICE_CATALOG} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import {WN_E1,WN_E2,validWnE2,verifiedWnE1Terminal,whiteNoiseE2Guard} from '../../supabase/functions/_shared/whiteNoise/contract';
import {seasonEntitlement,seasonPurchaseEligible,seasonAccess,seasonProductId} from '../../supabase/functions/lumi-api/routes/payments';
import {createWhiteNoiseE2Commit} from '../../supabase/functions/lumi-api/routes/progress';
import {summarizeAnalytics} from '../../supabase/functions/lumi-api/routes/admin-analytics';
import {isRewindEpisodeId} from '../../supabase/functions/lumi-api/rewind-targets';
import type {Progress,Player} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
const first:Progress={playerId:'p',storyId:'white-noise',seasonId:'season-1',episodeId:WN_E1,sceneId:'wn_end',flags:{wn_c1:'A',wn_c2:'A',wn_c3:'A',wn_c4:'A',wn_c5:'A'},junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,updatedAt:'2026-12-29T00:00:00Z'};
const next:Progress={...first,episodeId:WN_E2,sceneId:'wn2_morning'};
it('preserves the live WN default while still requiring exact migration readiness, not Roses',async()=>{
 expect(configuredContinuations(()=>undefined)).toEqual({whiteNoiseS1E2:true});
 expect(configuredContinuations(key=>key==='LUMI_ROSES_S2_CONTINUATION_ENABLED'?'true':undefined)).toEqual({whiteNoiseS1E2:true});
 const explicit=configuredContinuations(()=> 'true');
 expect(effectiveContinuations(explicit,false)).toEqual({whiteNoiseS1E2:false});
 expect(effectiveContinuations(explicit,true)).toEqual({whiteNoiseS1E2:true});
 expect(configuredContinuations(()=> 'false')).toEqual({whiteNoiseS1E2:false});
 expect(await continuationSchemaReady('https://example.test','test',async input=>{expect(String(input)).toMatch(/lumi_wn_continuation_readiness$/);return new Response(JSON.stringify('lumi-wn-paid-continuation-v2'));})).toBe(true);
 for(const wrong of ['lumi-wn-paid-continuation-v1','lumi-two-paid-continuations-v2',null])expect(await continuationSchemaReady('https://example.test','test',async()=>new Response(JSON.stringify(wrong)))).toBe(false);
});
it('preserves WN paid continuation and 7 planned chapters; Roses E2 product registered but separate gate, no generic rewind',()=>{
 expect(SEASON_PRICE_CATALOG.find(x=>x.storyId==='white-noise')).toEqual({storyId:'white-noise',seasonId:'season-1',publishedEpisodes:3,totalEpisodes:7});
 expect(SEASON_PRICE_CATALOG.find(x=>x.storyId==='house-of-black-roses'&&x.seasonId==='season-2')).toEqual({storyId:'house-of-black-roses',seasonId:'season-2',publishedEpisodes:2,totalEpisodes:5});
 expect(saleReady('white-noise','season-1')).toBe(true);
 expect(saleReady('house-of-black-roses','season-2')).toBe(true);
 expect(saleReady('last-online','season-2')).toBe(false);
 expect(seasonProductId('house-of-black-roses','season-2')).toBe('season:house-of-black-roses:season-2');
 expect(seasonProductId('white-noise','season-2')).toBe(null);
 expect(isRewindEpisodeId('white-noise-s1-e2')).toBe(false);
 expect(isRewindEpisodeId('white-noise-s1-e1')).toBe(true);
});
it('preserves verified WN inheritance and rejects skip/rewrites',()=>{
 expect(verifiedWnE1Terminal(first)).toBe(true);
 expect(validWnE2(next)).toBe(true);
 expect(whiteNoiseE2Guard(first,next)).toBe('next');
 expect(whiteNoiseE2Guard(next,next)).toBe('same');
 expect(whiteNoiseE2Guard(first,{...next,flags:{...next.flags,wn_c1:'B'}})).toBe(null);
 expect(whiteNoiseE2Guard(next,{...next,sceneId:'wn2_pool_final'})).toBe(null);
 expect(whiteNoiseE2Guard(next,first)).toBe(null);
 expect(seasonPurchaseEligible('white-noise','season-1',first)).toBe(true);
 expect(seasonPurchaseEligible('white-noise','season-1',next)).toBe(true);
 expect(seasonPurchaseEligible('white-noise','season-1',{...first,sceneId:'wn_birthday'})).toBe(false);
 expect(seasonPurchaseEligible('house-of-black-roses','season-2',first)).toBe(false);
});
const player:Player={id:'p',telegramUserId:42,season1Owned:true,createdAt:''};
const store={hasPaidProduct:async()=>false} as unknown as StarPaymentStore;
it('keeps WN entitlement exact, price unset, disabled ownership preserved',async()=>{
 expect(await seasonEntitlement(player,'white-noise','season-1',{store,hasReferralReward:async()=>true})).toEqual({owned:false,free:false});
 expect(await seasonEntitlement({...player,freeAccess:true},'white-noise','season-1',{store})).toEqual({owned:true,free:true});
 expect(await seasonAccess(player,'white-noise','season-1',{store,seasonPriceStars:199,readSeasonPrice:async()=>199,whiteNoiseE2Enabled:false})).toEqual({season1Owned:false,season1PriceStars:0,seasonSaleAvailable:false});
 expect(await seasonAccess(player,'white-noise','season-1',{store,seasonPriceStars:199,readSeasonPrice:async()=>null,whiteNoiseE2Enabled:true})).toEqual({season1Owned:false,season1PriceStars:0,seasonSaleAvailable:false});
});
it('recognizes recoverable WN E1 payment conflict',async()=>{
 const rpc=createWhiteNoiseE2Commit('https://example.test','test',async()=>new Response(JSON.stringify({message:'WHITE_NOISE_E1_REWIND_PENDING'}),{status:400}));
 await expect(rpc('p',first,next)).rejects.toThrow('WHITE_NOISE_E1_REWIND_PENDING');
});
it('WN and Roses E2 analytics see starts/finishes without first chapter conversion',()=>{
 const now='2026-12-29T01:00:00Z';
 const report=summarizeAnalytics({players:[{id:'p',created_at:now}],events:[{player_id:'p',event_name:'episode_finished',episode_id:'white-noise-s1-e2',timestamp:now},{player_id:'p',event_name:'episode_finished',episode_id:'house-of-black-roses-s2-e2',timestamp:now}],payments:[],testIds:new Set(),now});
 expect(report.episodes.find(e=>e.episodeId==='white-noise-s1-e2')).toMatchObject({started:1,finished:1});
 expect(report.episodes.find(e=>e.episodeId==='house-of-black-roses-s2-e2')).toMatchObject({started:1,finished:1});
 expect(report.total.startedFirst).toBe(0);
});

it('preserves active Pulse and Memory E3 and WN E2 while E3 stages independently',()=>{
 expect(memoryE3ReleaseEnabled(()=>undefined)).toBe(true);
 expect(pulseE3ReleaseEnabled(()=>undefined)).toBe(true);
 expect(pulseE3ReleaseEnabled(key=>key==='LUMI_PULSE_E3_ENABLED'?'true':undefined)).toBe(true);
 expect(pulseE3ReleaseEnabled(key=>key==='LUMI_MEMORY_E3_ENABLED'?'true':undefined)).toBe(true);
 expect(memoryE3ReleaseEnabled(key=>key==='LUMI_PULSE_E3_ENABLED'?'false':undefined)).toBe(true);
 expect(memoryE3ReleaseEnabled(key=>key==='LUMI_MEMORY_E3_ENABLED'?'true':undefined)).toBe(true);
 expect(memoryE3ReleaseEnabled(()=> 'false')).toBe(false);
 expect(configuredContinuations(key=>key==='LUMI_MEMORY_E3_ENABLED'?'false':undefined)).toEqual({whiteNoiseS1E2:true});
});
