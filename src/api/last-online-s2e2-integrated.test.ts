// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import {getPaymentStatus,createSeasonInvoice} from './client';
import {lastOnlineSeason2ContinuationRequest,continuationMatchesPremiere} from './lastOnlineSeason2Continuation';
import {handleLastOnlineContinuation,type LastOnlineContinuationRecord,type LastOnlineContinuationStore} from '../../supabase/functions/lumi-api/routes/last-online-season2-continuation';
import {handlePaymentStatus,handleCreateSeasonInvoice,type PaymentDependencies} from '../../supabase/functions/lumi-api/routes/payments';
import {verifyFinale,transitionS2,terminalS2} from '../../supabase/functions/_shared/season2/contract';
import {terminalS2E2} from '../../supabase/functions/_shared/lastOnlineS2E2/contract';
import e1Graph from '../../supabase/functions/_shared/season2/contract.json';
import e2Graph from '../../supabase/functions/_shared/lastOnlineS2E2/contract.json';
import fixture from '../test/fixtures/s1-ending-fixtures.json';
import type {Progress,Player} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
const BOT='123456:synthetic-integration',NOW=1800000000;
async function signed(){
 const p=new URLSearchParams({auth_date:String(NOW-1),user:JSON.stringify({id:42})});
 const data=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 const h=async(key:Uint8Array,msg:string)=>new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await h(new TextEncoder().encode('WebAppData'),BOT);p.set('hash',Array.from(await h(secret,data)).map(n=>n.toString(16).padStart(2,'0')).join(''));return p.toString();
}
function completedPreview(){
 const prior:Progress={playerId:'test',storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_taeyun',...structuredClone(fixture.taeyun.state),updatedAt:'test'};
 const verified=verifyFinale(prior);if(verified.status!=='eligible')throw Error('BAD_TEST_FIXTURE');
 const origin=verified.origin;let current=origin,revision=0;
 while(!terminalS2(current)){
  const s=e1Graph.premiere.scenes.find(s=>s.id===current.sceneId)!;
  const actions=s.choices?.length?s.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}];
  const next=actions.map(a=>transitionS2(current,a)).find(Boolean);if(!next)throw Error('BAD_E1_PATH');current=next;revision++;
 }
 return {origin,current,revision};
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('real frontend client talks to real signed route and payment handler; staged off, paid, stale, terminal and reload',async()=>{
 const preview=completedPreview(),player:Player={id:'p',telegramUserId:42,season1Owned:true,createdAt:''},token=await signed();
 let enabled=false,owned=false,price:number|null=199,invoiceCount=0,writeCount=0,row:LastOnlineContinuationRecord|null=null;
 const paymentStore={
  hasPaidProduct:async(_id:string,product:string)=>owned&&product==='season:last-online:season-2',
  createOrder:async(id:string,product:string,amount:number)=>{expect([id,product,amount]).toEqual(['p','season:last-online:season-2',199]);return {invoicePayload:'qa-synthetic'};}
 } as unknown as StarPaymentStore;
 const repository:PaymentDependencies['repository']={
  getOrCreatePlayer:async id=>{expect(id).toBe(42);return player;},
  getProgress:async()=>null,getEpisodeCheckpoint:async()=>null,
  saveProgress:async()=>{throw Error('GENERIC_PROGRESS_MUST_NOT_WRITE');},
 };
 const payment=():PaymentDependencies=>({botToken:BOT,nowSeconds:NOW,seasonPriceStars:149,rewindPriceStars:49,seasonFree:true,hasReferralReward:async()=>true,readSeasonPrice:async()=>price,lastOnlineS2E2Enabled:enabled,hasCompletedLastOnlineS2Preview:async()=>true,repository,store:paymentStore,telegram:{ensureWebhook:async()=>{},createInvoiceLink:async()=>{invoiceCount++;return 'https://t.me/$synthetic';}}});
 const store:LastOnlineContinuationStore={read:async()=>row,start:async(_id,p,o,sha)=>{if(row)return row;writeCount++;return row={preview:p,origin:o,current:o,revision:0,graphSha:sha};},commit:async(_id,rev,cur,next,sha)=>{if(!row||row.revision!==rev||row.graphSha!==sha||JSON.stringify(row.current)!==JSON.stringify(cur)||!owned)return null;writeCount++;return row={...row,current:next,revision:rev+1};}};
 vi.stubEnv('VITE_LUMI_API_URL','https://synthetic.invalid');
 vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
  const req=new Request(input,init),path=new URL(req.url).pathname;
  if(path==='/payments/status')return handlePaymentStatus(req,payment());
  if(path==='/payments/invoice')return handleCreateSeasonInvoice(req,payment());
  if(path==='/last-online-season2-continuation')return handleLastOnlineContinuation(req,{enabled,botToken:BOT,nowSeconds:NOW,repository,readPreview:async()=>preview,canAccess:async()=>owned,store});
  throw Error('UNEXPECTED_HTTP_ROUTE');
 });
 const off=await getPaymentStatus(token,'last-online','season-2');
 expect(off.continuationAvailable).toBe(false);expect(off.season1Owned).toBe(false);
 await expect(lastOnlineSeason2ContinuationRequest(token)).rejects.toMatchObject({status:404});
 await expect(createSeasonInvoice(token,'last-online','season-2')).rejects.toMatchObject({status:409});
 expect(invoiceCount).toBe(0);
 enabled=true;price=null;expect((await getPaymentStatus(token,'last-online','season-2')).seasonSaleAvailable).toBe(false);
 price=199;expect((await getPaymentStatus(token,'last-online','season-2'))).toMatchObject({continuationAvailable:true,season1Owned:false,seasonSaleAvailable:true,priceStars:199});
 expect((await lastOnlineSeason2ContinuationRequest(token))).toMatchObject({status:'blocked',reason:'SEASON_REQUIRED'});
 expect(await createSeasonInvoice(token,'last-online','season-2')).toMatchObject({priceStars:199,invoiceUrl:'https://t.me/$synthetic'});
 expect(invoiceCount).toBe(1);expect(writeCount).toBe(0);
 owned=true;expect((await lastOnlineSeason2ContinuationRequest(token))).toMatchObject({status:'eligible'});
 let result=await lastOnlineSeason2ContinuationRequest(token,{kind:'start'});
 if(result.status!=='ready')throw Error('START_FAILED');
 expect(continuationMatchesPremiere(result.origin,preview.current)).toBe(true);
 await expect(lastOnlineSeason2ContinuationRequest(token,{kind:'advance',revision:999})).rejects.toMatchObject({status:409});
 let ready=result;
 while(!ready.completed){
  const scene=e2Graph.scenes.find(s=>s.id===ready.current.sceneId)!;const action=scene.choices?.length?{kind:'choose' as const,choiceId:scene.choices[0].id,revision:ready.revision}:{kind:'advance' as const,revision:ready.revision};
  const next=await lastOnlineSeason2ContinuationRequest(token,action);
  if(next.status!=='ready')throw Error('ADVANCE_FAILED');expect(next.revision).toBe(ready.revision+1);ready=next;
 }
 expect(terminalS2E2(ready.origin,ready.current)).toBe(true);expect(ready.current.sceneId).toBe('s2e2_31_taeyun');
 const priorWrites=writeCount;expect(await lastOnlineSeason2ContinuationRequest(token)).toEqual(ready);expect(writeCount).toBe(priorWrites);
 enabled=false;expect((await getPaymentStatus(token,'last-online','season-2'))).toMatchObject({continuationAvailable:false,season1Owned:true});
 await expect(lastOnlineSeason2ContinuationRequest(token)).rejects.toMatchObject({status:404});
 expect(writeCount).toBe(priorWrites);
});
