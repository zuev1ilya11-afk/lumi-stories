// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {createHash,createHmac} from 'node:crypto';
import fs from 'node:fs';
import {verifyFinale,transitionS2,terminalS2,type S2Progress} from '../../supabase/functions/_shared/whiteNoiseS2/contract';
import {verifyFrozenE1,initializeE2,verifySnapshot,transition,terminal,GRAPH_SHA,type FrozenE1} from '../../supabase/functions/_shared/whiteNoiseS2E2/contract';
import {handleWnS2E2,createWnS2E2Store,wnS2E2SchemaReady,type E2Record,type E2Deps,type E2Store} from '../../supabase/functions/lumi-api/routes/white-noise-season2-episode2';
import {seasonEntitlement,seasonProductId} from '../../supabase/functions/lumi-api/routes/payments';
import {saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import type {Player,Progress} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
import s1 from '../../supabase/functions/_shared/whiteNoise/contract.json';
import e1 from '../../supabase/functions/_shared/whiteNoiseS2/contract.json';
import e2 from '../../supabase/functions/_shared/whiteNoiseS2E2/contract.json';
import {signed,fixture,previous,harness} from './wnE2Fixture';
const NOW=1800000000;
it('binds exact graph and isolated migration to approved source, no product or price creation',()=>{
 const source=fs.readFileSync('src/content/white-noise/season-2/episode-2.json');expect(createHash('sha256').update(source).digest('hex')).toBe(e2.sourceSha);
 expect(createHash('sha256').update(JSON.stringify(e2.episode)).digest('hex')).toBe(GRAPH_SHA);
 const raw=JSON.parse(source.toString());const projection={id:raw.id,startSceneId:raw.startSceneId,requiredSceneIds:raw.requiredSceneIds,scenes:raw.scenes.map((s:any)=>Object.fromEntries(['id','kind','nextSceneId','transitions','choices'].filter(k=>Object.hasOwn(s,k)).map(k=>[k,k==='choices'?s.choices.map(({text,...c}:any)=>c):s[k]])))};expect(projection).toEqual(e2.episode);
 const sql=fs.readFileSync('supabase/migrations/20270102150000_lumi_wn_s2_e2.sql','utf8');expect(JSON.parse(sql.split('$graph$')[1])).toEqual(e2.episode.scenes);expect(sql).toContain(GRAPH_SHA);expect(sql).not.toMatch(/(?:alter|update|insert into|delete from) public\.(?:players|progress|star_payments|season_prices)\b/i);
 expect(seasonProductId('white-noise','season-2')).toBeNull();expect(saleReady('white-noise','season-2')).toBe(false);
});
it('off by default, invalid auth, no source, no paid entitlement, forged payload and stale action fail closed',async()=>{
 const h=harness(null);expect((await h.call(undefined,42,{...h.deps,enabled:false})).status).toBe(404);
 expect((await h.call(undefined,42,h.deps,'forged')).status).toBe(401);expect((await h.call(undefined,42,h.deps,signed(42,NOW-86401))).status).toBe(401);
 h.access(false);expect((await h.call()).data).toEqual({status:'blocked',reason:'ACCESS_REQUIRED'});expect((await h.call({kind:'start'})).status).toBe(403);
 h.access(true);h.premiere(false);expect((await h.call()).data.reason).toBe('ACCESS_REQUIRED');h.premiere(true);expect((await h.call()).data.reason).toBe('PREVIOUS_REQUIRED');expect((await h.call({kind:'start'})).status).toBe(409);
 h.setSource(previous());expect((await h.call()).data).toEqual({status:'eligible'});expect(h.writes).toBe(0);expect((await h.call({kind:'advance',revision:0})).status).toBe(409);
 for(const a of [{kind:'start',playerId:'player-42'},{kind:'advance',revision:-1},{kind:'advance',revision:0,flags:{}},{kind:'choose',revision:0,choiceId:'wn_s2e1_choice1_1'},{kind:'rewind',revision:0}])expect((await h.call(a)).status).toBe(400);
 expect(h.writes).toBe(0);h.assertOther();
});
it('rejects forged prior snapshot, bogus revision, missing choices, uncompleted prior',async()=>{
 const p=previous(),h=harness(p);for(const q of [{...p,revision:p.revision+1},{...p,current:p.origin},{...p,current:{...p.current,flags:{...p.current.flags,wn_s2_contact1:'bogus'}}},{...p,current:{...p.current,flags:{...p.current.flags,wn_s2_friend2:'review'}}}]){expect(verifyFrozenE1(q)).toBe(false);h.setSource(q);expect((await h.call()).data.reason).toBe('PREVIOUS_REQUIRED');}expect(h.writes).toBe(0);
});
for(const [seed,picks,q4,q5] of [[0,[0,0,0],0,0],[1,[1,1,1],1,1],[2,[2,2,0],2,2]] as const)it(`signed complete route ${seed}: resume, CAS, no other writes, preserved previous and final`,async()=>{
 const p=previous(seed,[...picks]),h=harness(p);expect(verifyFrozenE1(p)).toBe(true);const init=initializeE2(p)!;const first=await h.call({kind:'start'});expect(first.status).toBe(200);expect(first.data.origin).toEqual(init);expect(first.data.current.flags).toEqual(p.current.flags);expect(h.writes).toBe(1);
 expect((await h.call({kind:'start'})).data).toEqual(first.data);expect(h.writes).toBe(1);expect((await h.call(undefined,43)).data.reason).toBe('PREVIOUS_REQUIRED');
 let cur=first.data;const seen=new Set<string>();while(!cur.completed){expect(!seen.has(cur.current.sceneId)).toBe(true);seen.add(cur.current.sceneId);const s=e2.episode.scenes.find(s=>s.id===cur.current.sceneId)!;const c=s.choices?.[s.id==='wn_s2e2_q4'?q4:q5];const action=c?{kind:'choose',choiceId:c.id,revision:cur.revision}:{kind:'advance',revision:cur.revision};
  if(c){expect((await h.call({kind:'advance',revision:cur.revision})).status).toBe(400);}
  const [a,b]=await Promise.all([h.call(action),h.call(action)]);expect([a.status,b.status].sort()).toEqual([200,409]);cur=(a.status===200?a:b).data;expect((await h.call()).data).toEqual(cur);expect(cur.origin).toEqual(init);
 }
 expect(cur.current.sceneId).toBe('wn_s2e2_end');expect(cur.current.flags.wn_s2_record2).toBe(['written','off','decline'][q4]);expect(cur.current.flags.wn_s2_friend2).toBe(['review','space','honest'][q5]);expect(Object.fromEntries(Object.keys(p.current.flags).map(k=>[k,cur.current.flags[k]]))).toEqual(p.current.flags);expect(h.writes).toBe(cur.revision+1);
 expect((await h.call({kind:'advance',revision:cur.revision})).status).toBe(400);h.access(false);expect((await h.call()).data.reason).toBe('ACCESS_REQUIRED');h.access(true);expect((await h.call()).data).toEqual(cur);
 const edited={...p,revision:p.revision+1};h.setSource(edited);expect((await h.call()).data.reason).toBe('PREVIOUS_REQUIRED');h.setSource(p);expect((await h.call()).data).toEqual(cur);h.assertOther();
 const stored=h.rows.get('player-42')!;expect(verifySnapshot(p,{origin:stored.origin,current:stored.current,revision:stored.revision})).toBe(true);expect(verifySnapshot(p,{origin:stored.origin,current:stored.current,revision:stored.revision-1})).toBe(false);
});
it('rechecks entitlement at commit and forbids alien state, skip and forged graph hash',async()=>{
 const p=previous(),h=harness(p);const st=(await h.call({kind:'start'})).data;
 const altered={...h.rows.get('player-42')!,graphSha:'wrong'};h.rows.set('player-42',altered);expect((await h.call()).status).toBe(503);h.rows.set('player-42',{...altered,graphSha:GRAPH_SHA});
 expect(verifySnapshot(p,{origin:st.origin,current:{...st.current,sceneId:'wn_s2e2_end'},revision:1})).toBe(false);
 const original=h.deps.store.commit;h.deps.store.commit=async(...a)=>{h.access(false);return original(...a)};expect((await h.call({kind:'advance',revision:0})).status).toBe(409);expect(h.writes).toBe(1);h.assertOther();
});
it('strict actual entitlement policy remains unchanged, legacy flags unrelated to WN do not grant rights',async()=>{
 const player:Player={id:'p',telegramUserId:42,season1Owned:true,createdAt:''};const none={hasPaidProduct:async()=>false} as unknown as StarPaymentStore;
 expect(await seasonEntitlement(player,'white-noise','season-1',{store:none,seasonFree:false,hasReferralReward:async()=>true})).toEqual({owned:false,free:false});
 expect(await seasonEntitlement({...player,freeAccess:true},'white-noise','season-1',{store:none,seasonFree:false})).toEqual({owned:true,free:true});
 const paid={hasPaidProduct:async(_id:string,product:string)=>product==='season:white-noise:season-1'} as unknown as StarPaymentStore;
 expect(await seasonEntitlement(player,'white-noise','season-1',{store:paid,seasonFree:false})).toMatchObject({owned:true});
 expect(await seasonEntitlement(player,'memory-for-two','season-1',{store:paid,seasonFree:false})).toMatchObject({owned:false});
});
it('RPC readiness and request shapes are scoped to new service-only store',async()=>{
 const calls:any[]=[];const mock=vi.fn(async (url:any,opts:any)=>{calls.push([String(url),JSON.parse(opts.body)]);return new Response(JSON.stringify(String(url).endsWith('readiness')?'lumi-wn-s2-e2-v1':null));});
 expect(await wnS2E2SchemaReady('https://synthetic.invalid','fake',mock as any)).toBe(true);expect(await wnS2E2SchemaReady('https://synthetic.invalid','fake',async()=>new Response('"wrong"'))).toBe(false);
 const store=createWnS2E2Store('https://synthetic.invalid','fake',mock as any),p=previous(),o=initializeE2(p)!;await store.read('p');await store.start('p',p,o);await store.commit('p',0,o,o);expect(calls.map(x=>x[0].split('/').pop())).toEqual(['lumi_wn_s2_e2_readiness','lumi_wn_s2_e2_read','lumi_wn_s2_e2_start','lumi_wn_s2_e2_commit']);expect(calls[3][1].p_current).toEqual(o);
});
