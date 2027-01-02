// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {verifyFinale,transitionS2,type S2Progress} from '../../supabase/functions/_shared/season2/contract';
import {createS2E2Origin,transitionS2E2,terminalS2E2} from '../../supabase/functions/_shared/lastOnlineS2E2/contract';
import {handleLastOnlineContinuation,verifiedLastOnlinePremiere,verifyLastOnlineContinuationRecord,lastOnlineGraphDigest,type PreviewSnapshot,type LastOnlineContinuationRecord,type LastOnlineContinuationStore} from '../../supabase/functions/lumi-api/routes/last-online-season2-continuation';
import {configuredLastOnlineContinuation,lastOnlineContinuationSchemaReady,effectiveLastOnlineContinuation} from '../../supabase/functions/lumi-api/last-online-continuation-release';
import {seasonEntitlement,seasonProductId,seasonAccess} from '../../supabase/functions/lumi-api/routes/payments';
import {saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import rawE1 from '../content/last-online/season-2/episode-1.json';
import rawE2 from '../content/last-online/season-2/episode-2.json';
import fixtures from '../test/fixtures/s1-ending-fixtures.json';
import {parseEpisode} from '../story/schema';
import {enumeratePaths} from '../story/validator';
import type {Progress,Player} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
const BOT='123456:synthetic',NOW=1800000000;
const e1=parseEpisode(rawE1),e2=parseEpisode(rawE2);
const endings=['junho','taeyun','self'] as const;
function prior(ending:typeof endings[number],index=0):PreviewSnapshot{
 const s1:Progress={playerId:'test',storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending,...structuredClone(fixtures[ending].state),updatedAt:'test'};
 const r=verifyFinale(s1);if(r.status!=='eligible')throw Error('BAD_TEST_FIXTURE');
 const path=enumeratePaths(e1,r.origin)[index];
 return {origin:r.origin,current:{...path.state,storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e1',sceneId:path.sceneIds.at(-1)!},revision:path.sceneIds.length-1};
}
async function initData(user=42){
 const p=new URLSearchParams({auth_date:String(NOW-1),user:JSON.stringify({id:user})});
 const data=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 const h=async(key:Uint8Array,msg:string)=>new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await h(new TextEncoder().encode('WebAppData'),BOT);p.set('hash',Array.from(await h(secret,data)).map(n=>n.toString(16).padStart(2,'0')).join(''));return p.toString();
}
const player:Player={id:'p',telegramUserId:42,season1Owned:true,createdAt:''};
it('exact E1 revision proof accepts all 243 existing canonical endings and rejects altered rev, incomplete, forged ancestry',()=>{
 for(const ending of endings)for(let i=0;i<81;i++){
  const p=prior(ending,i);expect(verifiedLastOnlinePremiere(p)).toBe(true);expect(verifiedLastOnlinePremiere({...p,revision:p.revision+1})).toBe(false);
 }
 expect(verifiedLastOnlinePremiere({...prior('self'),current:prior('junho').current})).toBe(false);
});
it('independent staged readiness and scoped entitlement; no prior WN/Roses effects',async()=>{
 expect(configuredLastOnlineContinuation(()=>undefined)).toBe(false);
 expect(configuredLastOnlineContinuation(k=>k==='LUMI_WHITE_NOISE_E2_ENABLED'?'true':undefined)).toBe(false);
 expect(effectiveLastOnlineContinuation(true,false)).toBe(false);expect(effectiveLastOnlineContinuation(true,true)).toBe(true);
 expect(await lastOnlineContinuationSchemaReady('https://test','test',async()=>new Response(JSON.stringify('lumi-last-online-s2-e2-v1')))).toBe(true);
 expect(await lastOnlineContinuationSchemaReady('https://test','test',async()=>new Response(JSON.stringify('lumi-wn-paid-continuation-v2')))).toBe(false);
 const store={hasPaidProduct:async()=>false} as unknown as StarPaymentStore;
 expect(await seasonEntitlement(player,'last-online','season-2',{store,seasonFree:true,hasReferralReward:async()=>true})).toEqual({owned:false,free:false});
 expect(await seasonEntitlement({...player,freeAccess:true},'last-online','season-2',{store})).toEqual({owned:true,free:true});
 expect(await seasonAccess(player,'last-online','season-2',{store,seasonPriceStars:149,readSeasonPrice:async()=>199,lastOnlineS2E2Enabled:false})).toEqual({season1Owned:false,season1PriceStars:0,seasonSaleAvailable:false});
 expect(saleReady('house-of-black-roses','season-2')).toBe(true);expect(seasonProductId('house-of-black-roses','season-2')).toBe('season:house-of-black-roses:season-2');
});
describe('signed paid Last Online S2E2 route',()=>{
 for(const ending of endings)it('preserves immutable '+ending+' E1 ancestry and exact CAS/replay route',async()=>{
  const preview=prior(ending),graphSha=await lastOnlineGraphDigest();let row:LastOnlineContinuationRecord|null=null,owned=false,complete=false,writes=0;
  const store:LastOnlineContinuationStore={read:async()=>row,start:async(_id,p,o,sha)=>{if(row)return row;writes++;return row={preview:p,origin:o,current:o,revision:0,graphSha:sha};},commit:async(_id,rev,cur,next,sha)=>{if(!row||row.revision!==rev||row.current!==cur&&JSON.stringify(row.current)!==JSON.stringify(cur)||row.graphSha!==sha||!owned)return null;writes++;return row={...row,current:next,revision:rev+1};}};
  const deps={enabled:true,botToken:BOT,nowSeconds:NOW,repository:{getOrCreatePlayer:async(id:number)=>{expect(id).toBe(42);return player;}},readPreview:async()=>complete?preview:null,canAccess:async()=>owned,store};
  const headers={'X-Telegram-Init-Data':await initData()};
  const req=(body?:unknown)=>new Request('https://test/last-online-season2-continuation',body===undefined?{headers}:{method:'POST',headers,body:JSON.stringify(body)});
  expect((await handleLastOnlineContinuation(req(),{...deps,enabled:false})).status).toBe(404);
  expect((await handleLastOnlineContinuation(new Request('https://test/last-online-season2-continuation'),deps)).status).toBe(401);
  expect((await (await handleLastOnlineContinuation(req(),deps)).json()).reason).toBe('SEASON_REQUIRED');
  expect((await handleLastOnlineContinuation(req({kind:'start'}),deps)).status).toBe(403);
  owned=true;expect((await (await handleLastOnlineContinuation(req(),deps)).json()).reason).toBe('FIRST_EPISODE_REQUIRED');complete=true;
  expect((await (await handleLastOnlineContinuation(req(),deps)).json()).status).toBe('eligible');
  let started=await (await handleLastOnlineContinuation(req({kind:'start'}),deps)).json();expect(started.revision).toBe(0);
  expect((await (await handleLastOnlineContinuation(req({kind:'start'}),deps)).json()).revision).toBe(0);expect(writes).toBe(1);
  expect((await handleLastOnlineContinuation(req({kind:'advance',revision:999}),deps)).status).toBe(409);
  expect((await handleLastOnlineContinuation(req({kind:'advance',revision:0,current:{}}),deps)).status).toBe(400);
  const initial=started.origin;
  while(!started.completed){
   const scene=e2.scenes.find(s=>s.id===started.current.sceneId)!;
   const action=scene.choices?.length?{kind:'choose',choiceId:scene.choices[0].id}:{kind:'advance'};
   started=await (await handleLastOnlineContinuation(req({...action,revision:started.revision}),deps)).json();
   expect(started.status).toBe('ready');
  }
  expect(started.current.sceneId).toBe('s2e2_31_'+ending);expect(started.origin).toEqual(initial);
  expect(verifyLastOnlineContinuationRecord(row)).toBe(true);expect(verifyLastOnlineContinuationRecord({...row!,revision:row!.revision+1})).toBe(false);
  expect((await handleLastOnlineContinuation(req({kind:'advance',revision:started.revision}),deps)).status).toBe(400);
  owned=false;expect((await (await handleLastOnlineContinuation(req(),deps)).json()).reason).toBe('SEASON_REQUIRED');owned=true;
  expect((await (await handleLastOnlineContinuation(req(),deps)).json()).current).toEqual(started.current);
  expect(row!.preview).toEqual(preview);expect(row!.graphSha).toBe(graphSha);
 });
});
