// @vitest-environment node
import {it,expect,describe} from 'vitest';
import {transitionRosesS2,terminalRosesS2,type RosesS2Progress} from '../../supabase/functions/_shared/rosesSeason2/contract';
import {verifyE1Snapshot,verifyE2Snapshot,initializeE2,transitionE2,type E1Snapshot} from '../../supabase/functions/_shared/rosesSeason2E2/contract';
import {handleRosesContinuation,verifiedRosesPremiere,rosesGraphDigest,type RosesContinuationRecord,type RosesContinuationStore} from '../../supabase/functions/lumi-api/routes/roses-season2-continuation';
import {configuredRosesE2,rosesE2SchemaReady} from '../../supabase/functions/lumi-api/roses-continuation-release';
import {seasonEntitlement,seasonProductId,seasonAccess} from '../../supabase/functions/lumi-api/routes/payments';
import {saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import rawE1 from '../content/house-of-black-roses/season-2/episode-1.json';
import rawE2 from '../content/house-of-black-roses/season-2/episode-2.json';
import type {Player} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
const BOT='123456:synthetic',NOW=1800000000,STORY='house-of-black-roses',SEASON='season-2' as const;
const player:Player={id:'p',telegramUserId:42,season1Owned:true,createdAt:''};
function prior(route:'adrian'|'lucian'|'self'|'house'):E1Snapshot{
 const origin:RosesS2Progress={storyId:STORY,seasonId:SEASON,episodeId:'house-of-black-roses-s2-e1',sceneId:rawE1.startSceneId,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:route}};
 let current=origin,revision=0;
 while(!terminalRosesS2(current)){const scene=rawE1.scenes.find(s=>s.id===current.sceneId)!;const actions=scene.choices?.length?scene.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}];const p=actions.map(a=>transitionRosesS2(current,a)).find(Boolean);if(!p)throw Error('fixture');current=p;revision++;}
 return{origin,current,revision};
}
async function initData(user=42){
 const p=new URLSearchParams({auth_date:String(NOW-1),user:JSON.stringify({id:user})});
 const data=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 const h=async(key:Uint8Array,msg:string)=>new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await h(new TextEncoder().encode('WebAppData'),BOT);p.set('hash',Array.from(await h(secret,data)).map(n=>n.toString(16).padStart(2,'0')).join(''));return p.toString();
}
it('stage defaults false and exact separate readiness; no S1/free/referral entitlement',async()=>{
 expect(configuredRosesE2(()=>undefined)).toBe(false);expect(configuredRosesE2(k=>k==='LUMI_ROSES_S2_CONTINUATION_ENABLED'?'true':undefined)).toBe(true);
 expect(await rosesE2SchemaReady('https://test','test',async input=>{expect(String(input)).toMatch(/lumi_roses_s2_e2_readiness$/);return new Response(JSON.stringify('lumi-roses-s2-e2-v1'));})).toBe(true);
 expect(await rosesE2SchemaReady('https://test','test',async()=>new Response(JSON.stringify('lumi-wn-paid-continuation-v2')))).toBe(false);
 const store={hasPaidProduct:async()=>false} as unknown as StarPaymentStore;
 expect(await seasonEntitlement(player,STORY,SEASON,{store,seasonFree:true,hasReferralReward:async()=>true})).toEqual({owned:false,free:false});
 expect(await seasonEntitlement({...player,freeAccess:true},STORY,SEASON,{store})).toEqual({owned:true,free:true});
 expect(await seasonAccess(player,STORY,SEASON,{store,seasonPriceStars:149,readSeasonPrice:async()=>199,rosesS2E2Enabled:false})).toEqual({season1Owned:false,season1PriceStars:0,seasonSaleAvailable:false});
 expect(await seasonAccess(player,STORY,SEASON,{store,seasonPriceStars:149,rosesS2E2Enabled:true})).toEqual({season1Owned:false,season1PriceStars:0,seasonSaleAvailable:false});
 expect(saleReady(STORY,SEASON)).toBe(true);expect(seasonProductId(STORY,SEASON)).toBe('season:house-of-black-roses:season-2');
});
describe('signed paid Roses S2 E2',()=>{
 for(const [ending,stay,flag] of [['adrian',true,'adrian'],['adrian',false,'alone'],['lucian',true,'lucian'],['lucian',false,'alone'],['self',true,undefined],['house',true,undefined]] as const)it(ending+' '+(stay?'stay':'decline')+' preserves exact frozen E1/CAS and free canonical replay',async()=>{
  const preview=prior(ending),graphSha=await rosesGraphDigest();expect(verifiedRosesPremiere(preview)).toBe(true);expect(verifyE1Snapshot({...preview,revision:preview.revision+1})).toBe(false);
  let row:RosesContinuationRecord|null=null,owned=false,complete=false,writes=0;
  const store:RosesContinuationStore={read:async()=>row,start:async(_id,p,o,sha)=>{if(row)return row;writes++;return row={preview:p,origin:o,current:o,revision:0,graphSha:sha};},commit:async(_id,rev,cur,next,sha)=>{if(!row||row.revision!==rev||JSON.stringify(row.current)!==JSON.stringify(cur)||row.graphSha!==sha||!owned)return null;writes++;return row={...row,current:next,revision:rev+1};}};
  const deps={enabled:true,botToken:BOT,nowSeconds:NOW,repository:{getOrCreatePlayer:async(id:number)=>{expect(id).toBe(42);return player;}},readPreview:async()=>complete?preview:null,canAccess:async()=>owned,store};
  const headers={'X-Telegram-Init-Data':await initData()};const req=(body?:unknown)=>new Request('https://test/roses-season2-continuation',body===undefined?{headers}:{method:'POST',headers,body:JSON.stringify(body)});
  expect((await handleRosesContinuation(req(),{...deps,enabled:false})).status).toBe(404);expect((await handleRosesContinuation(new Request('https://test/roses-season2-continuation'),deps)).status).toBe(401);
  expect((await(await handleRosesContinuation(req(),deps)).json()).reason).toBe('SEASON_REQUIRED');expect((await handleRosesContinuation(req({kind:'start'}),deps)).status).toBe(403);
  owned=true;expect((await(await handleRosesContinuation(req(),deps)).json()).reason).toBe('FIRST_EPISODE_REQUIRED');complete=true;
  expect((await(await handleRosesContinuation(req(),deps)).json()).status).toBe('eligible');
  let started=await(await handleRosesContinuation(req({kind:'start'}),deps)).json();expect(started.revision).toBe(0);
  expect((await(await handleRosesContinuation(req({kind:'start'}),deps)).json()).revision).toBe(0);expect(writes).toBe(1);
  expect((await handleRosesContinuation(req({kind:'advance',revision:999}),deps)).status).toBe(409);expect((await handleRosesContinuation(req({kind:'advance',revision:0,current:{}}),deps)).status).toBe(400);
  const initial=started.origin;
  while(!started.completed){const scene=rawE2.scenes.find(s=>s.id===started.current.sceneId)!;let actions=scene.choices?.length?scene.choices.map(c=>({kind:'choose',choiceId:c.id})):[{kind:'advance'}];if(scene.id.endsWith('_room')&&!stay)actions=actions.reverse();const action=actions.find(a=>transitionE2(preview.current,started.current,a));expect(action).toBeTruthy();started=await(await handleRosesContinuation(req({...action,revision:started.revision}),deps)).json();expect(started.status).toBe('ready');}
  expect(started.current.sceneId).toBe('br2e2_end');expect(started.current.flags.br2e2_night).toBe(flag);expect(started.origin).toEqual(initial);expect(started.origin).toEqual(initializeE2(preview.current));
  const saved=row as unknown as RosesContinuationRecord;expect(verifyE2Snapshot(saved.preview,{origin:saved.origin,current:saved.current,revision:saved.revision})).toBe(true);expect((await handleRosesContinuation(req({kind:'advance',revision:started.revision}),deps)).status).toBe(400);
  owned=false;expect((await(await handleRosesContinuation(req(),deps)).json()).reason).toBe('SEASON_REQUIRED');owned=true;expect((await(await handleRosesContinuation(req(),deps)).json()).current).toEqual(started.current);expect(saved.preview).toEqual(preview);expect(saved.graphSha).toBe(graphSha);
 });
});
