import { handleBootstrap, type BootstrapRepository } from './routes/bootstrap.ts';

const BOT_TOKEN = '123456789:test_token_for_lumi';
const NOW = 1_800_000_000;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function keyArrayBuffer(key: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(key.byteLength);
  copy.set(key);
  return copy.buffer;
}

async function hmac(key: Uint8Array, value: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', keyArrayBuffer(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value)));
}

async function validInitData(): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(NOW - 30),
    user: JSON.stringify({ id: 555111, first_name: 'Лера' }),
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = await hmac(new TextEncoder().encode('WebAppData'), BOT_TOKEN);
  const signature = await hmac(secretKey, dataCheckString);
  params.set('hash', [...signature].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
  return params.toString();
}

Deno.test('bootstrap returns 401 for invalid initData and does not call repository', async () => {
  let calls = 0;
  const repository: BootstrapRepository = {
    async bootstrapPlayer() {
      calls += 1;
      throw new Error('must not be called');
    },
  };
  const request = new Request('https://example.test/bootstrap', {
    method: 'POST',
    headers: { 'X-Telegram-Init-Data': 'auth_date=1&hash=bad' },
  });

  const response = await handleBootstrap(request, { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 401, `expected 401, got ${response.status}`);
  assert(calls === 0, `repository called ${calls} times`);
});

Deno.test('bootstrap returns verified Telegram identity from repository', async () => {
  const repository: BootstrapRepository = {
    async bootstrapPlayer(user) {
      assert(user.id === 555111, 'repository received wrong Telegram id');
      return {
        playerId: 'player-1',
        telegramUserId: user.id,
        season1Owned: false,
        season1PriceStars: 149,
        episodeRewindPriceStars: 49,
        progress: null,
      };
    },
  };
  const request = new Request('https://example.test/bootstrap', {
    method: 'POST',
    headers: { 'X-Telegram-Init-Data': await validInitData() },
  });

  const response = await handleBootstrap(request, { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const payload = await response.json();
  assert(payload.telegramUserId === 555111, 'wrong telegramUserId');
  assert(payload.playerId === 'player-1', 'wrong playerId');
  assert(payload.season1Owned === false, 'wrong ownership');
  assert(payload.season1PriceStars === 149, 'wrong Stars price');
});

import { handleProgress, type ProgressRepository } from './routes/progress.ts';

function createProgressRepository(): ProgressRepository & { saves: number } {
  let current: import('../_shared/repository.ts').Progress | null = null;
  return {
    saves: 0,
    async getOrCreatePlayer(telegramUserId) {
      return { id: `player-${telegramUserId}`, telegramUserId, season1Owned: false, createdAt: '2026-10-02T00:00:00.000Z' };
    },
    async getProgress() { return current; },
    async saveProgress(playerId, input) {
      this.saves += 1;
      current = { playerId, ...input, updatedAt: '2026-10-02T00:00:00.000Z' };
      return current;
    },
    async saveEpisodeCheckpoint(playerId, input) {
      return { playerId, ...input, updatedAt: '2026-10-02T00:00:00.000Z' };
    },
  };
}

Deno.test('progress GET returns null when player has no saved progress', async () => {
  const repository = createProgressRepository();
  const request = new Request('https://example.test/progress?storyId=last-online&seasonId=season-1', {
    headers: { 'X-Telegram-Init-Data': await validInitData() },
  });
  const response = await handleProgress(request, { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const payload = await response.json();
  assert(payload.progress === null, 'expected null progress');
});

Deno.test('progress PUT saves verified player progress and GET returns it', async () => {
  const repository = createProgressRepository();
  const initData = await validInitData();
  const input = {
    storyId: 'last-online', seasonId: 'season-1', episodeId: 'ep1', sceneId: 'scene-2',
    junhoScore: 2, taeyunScore: 0, truthScore: 1, riskScore: 0, flags: { toldJunho: true },
  };
  const put = await handleProgress(new Request('https://example.test/progress', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData }, body: JSON.stringify(input),
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(put.status === 200, `expected PUT 200, got ${put.status}`);
  const putPayload = await put.json();
  assert(putPayload.progress.playerId === 'player-555111', 'handler did not derive player from verified Telegram id');

  const get = await handleProgress(new Request('https://example.test/progress?storyId=last-online&seasonId=season-1', {
    headers: { 'X-Telegram-Init-Data': initData },
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  const getPayload = await get.json();
  assert(getPayload.progress.sceneId === 'scene-2', 'GET did not return saved progress');
});

Deno.test('progress PUT keeps episode 1 free and blocks later episodes without season access', async () => {
  const repository = createProgressRepository();
  const initData = await validInitData();
  const dependencies = {
    botToken: BOT_TOKEN,
    nowSeconds: NOW,
    repository,
    async canAccessSeason() { return false; },
  };

  const firstEpisode = await handleProgress(new Request('https://example.test/progress', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({
      storyId: 'last-online', seasonId: 'season-1', episodeId: 'last-online-s1-e1', sceneId: 'ep1_arrival',
      junhoScore: 0, taeyunScore: 0, truthScore: 0, riskScore: 0, flags: {},
    }),
  }), dependencies);
  assert(firstEpisode.status === 200, `expected free episode PUT 200, got ${firstEpisode.status}`);

  const paidEpisode = await handleProgress(new Request('https://example.test/progress', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({
      storyId: 'last-online', seasonId: 'season-1', episodeId: 'last-online-s1-e2', sceneId: 'ep2_morning',
      junhoScore: 0, taeyunScore: 0, truthScore: 0, riskScore: 0, flags: {},
    }),
  }), dependencies);
  assert(paidEpisode.status === 403, `expected paid episode PUT 403, got ${paidEpisode.status}`);
  assert(repository.saves === 1, 'paid episode must not be saved without entitlement');
});

Deno.test('progress PUT rejects client-supplied player identity fields', async () => {
  const repository = createProgressRepository();
  const request = new Request('https://example.test/progress', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({
      playerId: 'attacker-player', telegramUserId: 999, season1Owned: true,
      storyId: 'last-online', seasonId: 'season-1', episodeId: 'ep1', sceneId: 'scene-2',
      junhoScore: 0, taeyunScore: 0, truthScore: 0, riskScore: 0, flags: {},
    }),
  });
  const response = await handleProgress(request, { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 400, `expected 400, got ${response.status}`);
  assert(repository.saves === 0, 'repository save was called for identity-tampering request');
});

Deno.test('progress rejects invalid Telegram initData before repository access', async () => {
  let calls = 0;
  const repository: ProgressRepository = {
    async getOrCreatePlayer() { calls += 1; throw new Error('must not be called'); },
    async getProgress() { calls += 1; return null; },
    async saveProgress() { calls += 1; throw new Error('must not be called'); },
    async saveEpisodeCheckpoint() { calls += 1; throw new Error('must not be called'); },
  };
  const response = await handleProgress(new Request('https://example.test/progress?storyId=last-online&seasonId=season-1', {
    headers: { 'X-Telegram-Init-Data': 'auth_date=1&hash=bad' },
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 401, `expected 401, got ${response.status}`);
  assert(calls === 0, `repository called ${calls} times`);
});

import { handleAnalytics, type AnalyticsRepository } from './routes/analytics.ts';

function createAnalyticsRepository(): AnalyticsRepository & { events: Array<Record<string, unknown>> } {
  const events: Array<Record<string, unknown>> = [];
  return {
    events,
    async getOrCreatePlayer(telegramUserId) {
      return { id: `player-${telegramUserId}`, telegramUserId, season1Owned: false, createdAt: '2026-10-02T00:00:00.000Z' };
    },
    async recordAnalytics(playerId, input) {
      events.push({ playerId, ...input });
    },
  };
}

Deno.test('analytics rejects invalid Telegram auth before repository access', async () => {
  let calls = 0;
  const repository: AnalyticsRepository = {
    async getOrCreatePlayer() { calls += 1; throw new Error('must not be called'); },
    async recordAnalytics() { calls += 1; },
  };
  const response = await handleAnalytics(new Request('https://example.test/analytics', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': 'auth_date=1&hash=bad' },
    body: JSON.stringify({ eventName: 'app_opened', metadata: {} }),
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 401, `expected 401, got ${response.status}`);
  assert(calls === 0, `repository called ${calls} times`);
});

Deno.test('analytics rejects unknown event and oversized metadata', async () => {
  const repository = createAnalyticsRepository();
  const initData = await validInitData();
  const unknown = await handleAnalytics(new Request('https://example.test/analytics', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({ eventName: 'made_up', metadata: {} }),
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(unknown.status === 400, `expected unknown event 400, got ${unknown.status}`);
  const oversized = await handleAnalytics(new Request('https://example.test/analytics', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({ eventName: 'scene_reached', metadata: { blob: 'x'.repeat(5000) } }),
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(oversized.status === 400, `expected oversized metadata 400, got ${oversized.status}`);
});

Deno.test('analytics derives player id from verified Telegram identity', async () => {
  const repository = createAnalyticsRepository();
  const response = await handleAnalytics(new Request('https://example.test/analytics', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ eventName: 'choice_selected', episodeId: 'ep1', sceneId: 'scene-1', metadata: { choiceId: 'hide' } }),
  }), { botToken: BOT_TOKEN, nowSeconds: NOW, repository });
  assert(response.status === 204, `expected 204, got ${response.status}`);
  assert(repository.events.length === 1, 'event not recorded');
  assert(repository.events[0]?.playerId === 'player-555111', 'player id was not derived server-side');
});


import { corsHeaders } from '../_shared/http.ts';

Deno.test('CORS allows progress PUT requests from the Mini App', () => {
  const methods = corsHeaders['Access-Control-Allow-Methods']
    .split(',')
    .map((method) => method.trim());
  assert(methods.includes('PUT'), 'CORS does not allow PUT progress saves');
});

import { handleReferralOffer, parseReferralStart, createReferralStore } from './routes/referral.ts';
Deno.test('referral parsing accepts only supported story and UUID in start_param', () => {
  const token='c82b1220-82a8-4fe9-9908-3d8712bc43e4';
  assert(parseReferralStart('start_param=ref_last-online_'+token)?.token===token,'valid');
  assert(parseReferralStart('start_param=ref_memory-for-two_'+token)===null,'pilot rejected');
  assert(parseReferralStart('start_param=ref_last-online_x')===null,'invalid UUID');
  assert(parseReferralStart('start_param=story_last-online')===null,'ordinary');
});
Deno.test('referral offer rejects unsigned users and validates the story', async () => {
  let calls=0;
  const deps={botToken:BOT_TOKEN,nowSeconds:NOW,offer:async(id:number,story:string)=>{calls++;assert(id===555111&&story==='last-online','server identity');return {status:'available' as const,remaining:9};}};
  const bad=await handleReferralOffer(new Request('https://example.test/referral/offer',{method:'POST',body:JSON.stringify({storyId:'last-online'})}),deps);
  assert(bad.status===401&&calls===0,'unauthorized');
  const headers={'X-Telegram-Init-Data':await validInitData(),'Content-Type':'application/json'};
  const invalid=await handleReferralOffer(new Request('https://example.test/referral/offer',{method:'POST',headers,body:JSON.stringify({storyId:'memory-for-two'})}),deps);
  assert(invalid.status===400&&calls===0,'unsupported story');
  const good=await handleReferralOffer(new Request('https://example.test/referral/offer',{method:'POST',headers,body:JSON.stringify({storyId:'last-online'})}),deps);
  assert(good.status===200&&(await good.json()).remaining===9,'valid offer');
});
Deno.test('signed referral binding precedes both bootstrap and analytics getOrCreatePlayer', async () => {
  const token='c82b1220-82a8-4fe9-9908-3d8712bc43e4';
  const params=new URLSearchParams({auth_date:String(NOW-30),user:JSON.stringify({id:555111}),start_param:'ref_last-online_'+token});
  const data=[...params.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
  params.set('hash',[...await hmac(await hmac(new TextEncoder().encode('WebAppData'),BOT_TOKEN),data)].map(b=>b.toString(16).padStart(2,'0')).join(''));
  const events:string[]=[];
  const bindReferral=async(id:number,ref:{token:string;storyId:string})=>{assert(id===555111&&ref.token===token&&ref.storyId==='last-online','signed referral only');events.push('bind');};
  const bootstrap=await handleBootstrap(new Request('https://example.test/bootstrap',{method:'POST',headers:{'X-Telegram-Init-Data':params.toString()}}),{botToken:BOT_TOKEN,nowSeconds:NOW,bindReferral,repository:{async bootstrapPlayer(user){events.push('player');return {playerId:'x',telegramUserId:user.id,season1Owned:false,season1PriceStars:149,episodeRewindPriceStars:49,progress:null};}}});
  assert(bootstrap.status===200&&events.join(',')==='bind,player','bootstrap binds first');
  events.length=0;
  const analytics=await handleAnalytics(new Request('https://example.test/analytics',{method:'POST',headers:{'X-Telegram-Init-Data':params.toString()},body:JSON.stringify({eventName:'app_opened'})}),{botToken:BOT_TOKEN,nowSeconds:NOW,bindReferral,repository:{async getOrCreatePlayer(id){events.push('player');return {id:'x',telegramUserId:id,season1Owned:false,createdAt:''};},async recordAnalytics(){events.push('event');}}});
  assert(analytics.status===204&&events.join(',')==='bind,player,event','analytics binds first');
});

Deno.test('priced pilot continuations require entitlement and preserved prior ending; later chapter still closed', async () => {
  for (const [story, start, end] of [
    ['memory-for-two', 'mem_ep2_01', 'mem_ep1_end'],
    ['midnight-pulse', 'e2_roof', 'reveal_end'],
  ] as const) {
    const repo = createProgressRepository();
    const initData = await validInitData();
    let paid=false;
    const dependencies = { botToken: BOT_TOKEN, nowSeconds: NOW, repository: repo, memoryE3Enabled:true, async canAccessSeason(){return paid;} };
    const common = {storyId:story,seasonId:'season-1',junhoScore:1,taeyunScore:2,truthScore:3,riskScore:0,flags:{choice:'preserved',number:1}};
    const put = (episodeId:string,sceneId:string,extra={}) => handleProgress(new Request('https://example.test/progress', {method:'PUT',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':initData},body:JSON.stringify({...common,episodeId,sceneId,...extra})}),dependencies);
    assert((await put(story+'-s1-e2',start)).status===409, 'cannot skip E1');
    assert((await put(story+'-s1-e1',end)).status===200,'existing free first chapter remains');
    assert((await put(story+'-s1-e2',start,{flags:{choice:'forged'}})).status===409,'cannot replace inherited flags');
    assert((await put(story+'-s1-e2','invented-scene')).status===400,'scene must exist');
    assert((await put(story+'-s1-e2',start)).status===403,'unpaid E2 must remain locked');
    paid=true;
    assert((await put(story+'-s1-e2',start)).status===200,'paid E2 starts');
    assert((await put(story+'-s1-e2',start)).status===200,'idempotent retry');
    const closed=await put(story+'-s1-e4','any');
    if(story==='midnight-pulse'){assert(closed.status===409,'canonical Pulse E4 staged gate is closed');assert((await closed.json()).error==='PULSE_E4_NOT_RELEASED','explicit gate refusal');}
    else {assert(closed.status===409,'canonical Memory E4 staged gate is closed');assert((await closed.json()).error==='MEMORY_E4_NOT_RELEASED','explicit gate refusal');}
    assert(repo.saves===3,'only valid writes recorded');
  }
});
Deno.test('only snapshotted pre-monetization E2 readers retain that chapter without owning the season',async()=>{
 const repo=createProgressRepository();const storyId='memory-for-two';
 const initial={storyId,seasonId:'season-1',episodeId:'memory-for-two-s1-e2',sceneId:'mem_ep2_02',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
 await repo.saveProgress('player-555111',initial);
 const init=await validInitData();let legacy=false;
 const deps={botToken:BOT_TOKEN,nowSeconds:NOW,repository:repo,memoryE3Enabled:true,canAccessSeason:async()=>false,hasLegacyPilotEpisodeAccess:async(playerId:string,story:string)=>playerId==='player-555111'&&story===storyId&&legacy};
 const put=(dto:typeof initial)=>handleProgress(new Request('https://example.test/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify(dto)}),deps);
 assert((await put({...initial,sceneId:'mem_ep2_03'})).status===403,'existing progress alone must not grant access');
 legacy=true;assert((await put({...initial,sceneId:'mem_ep2_03'})).status===200,'legacy chapter continues');
 assert((await put({...initial,episodeId:'memory-for-two-s1-e3',sceneId:'invented'})).status===400,'legacy does not open future chapter');
});
Deno.test('Memory E3 exact predecessor, entitlement, legacy-only E2 and checkpoint isolation',async()=>{
 const storyId='memory-for-two';const init=await validInitData();
 for(const access of ['paid','personal-free','legacy-only','unowned'] as const){
  const repo=createProgressRepository();const checkpoints:unknown[]=[];
  repo.saveEpisodeCheckpoint=async(playerId,input)=>{checkpoints.push(structuredClone(input));return {playerId,...input,updatedAt:""};};
  const owned=access==='paid'||access==='personal-free';
  const deps={botToken:BOT_TOKEN,nowSeconds:NOW,repository:repo,memoryE3Enabled:true,canAccessSeason:async()=>owned,hasLegacyPilotEpisodeAccess:async()=>access==='legacy-only'};
  const e2={storyId,seasonId:'season-1',episodeId:storyId+'-s1-e2',sceneId:'mem_ep2_02',junhoScore:4,taeyunScore:2,truthScore:3,riskScore:1,flags:{mem2_registry:'masked',mem_disclosure:'private'}};
  const e3={...e2,episodeId:storyId+'-s1-e3',sceneId:'mem_ep3_01'};
  const put=(dto:typeof e2)=>handleProgress(new Request('https://example.test/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify(dto)}),deps);
  assert((await put(e3)).status===409,access+' no direct entry');
  await repo.saveProgress('player-555111',e2);
  assert((await put(e3)).status===409,access+' E2 not complete');
  if(access==='legacy-only')assert((await put({...e2,sceneId:'mem_ep2_03'})).status===200,'legacy E2 preserved');
  if(access==='unowned')assert((await put({...e2,sceneId:'mem_ep2_03'})).status===403,'no unowned E2 mutation');
  await repo.saveProgress('player-555111',{...e2,sceneId:'mem_ep2_29'});
  const before=await repo.getProgress('player-555111',storyId,'season-1');
  for(const forged of [{...e3,sceneId:'mem_ep3_29'},{...e3,truthScore:99},{...e3,flags:{mem2_registry:'official',mem_disclosure:'private'}}])assert((await put(forged)).status===409,'no forged continuation');
  assert((await put({...e3,sceneId:'invented'})).status===400,'scene closed');
  const closedE4=await put({...e3,episodeId:storyId+'-s1-e4',sceneId:'mem_ep4_01'});assert(closedE4.status===409,'staged Memory E4 closed');assert((await closedE4.json()).error==='MEMORY_E4_NOT_RELEASED','explicit Memory E4 gate refusal');
  assert(JSON.stringify(await repo.getProgress('player-555111',storyId,'season-1'))===JSON.stringify(before),'failed requests preserve all state');
  assert((await put(e3)).status===(owned?200:403),access+' entitlement strictly enforced');
  assert(checkpoints.length===(owned?1:0),'only valid transition checkpoints');
  if(owned){
   assert(JSON.stringify(checkpoints[0])===JSON.stringify(e3),'exact inherited checkpoint payload');
   assert((await put({...e3,sceneId:'mem_ep3_02'})).status===200,'resume valid E3');
  }
 }
});

Deno.test('Memory E3 stage false is fail-closed, E2 remains writable; only explicit activation allows exact E3 entry',async()=>{
 const storyId='memory-for-two',init=await validInitData(),repo=createProgressRepository();
 const e2={storyId,seasonId:'season-1',episodeId:storyId+'-s1-e2',sceneId:'mem_ep2_29',junhoScore:4,taeyunScore:2,truthScore:3,riskScore:1,flags:{mem2_registry:'masked'}};
 const e3={...e2,episodeId:storyId+'-s1-e3',sceneId:'mem_ep3_01'};
 await repo.saveProgress('player-555111',e2);
 const deps={botToken:BOT_TOKEN,nowSeconds:NOW,repository:repo,canAccessSeason:async()=>true};
 const put=(dto:typeof e2,memoryE3Enabled?:boolean)=>handleProgress(new Request('https://example.test/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify(dto)}),{...deps,memoryE3Enabled});
 for(const stage of [undefined,false]){const before=repo.saves;const r=await put(e3,stage);assert(r.status===409,'stage blocks E3 before activation');assert((await r.json()).error==='MEMORY_E3_NOT_RELEASED','explicit closed-stage error');assert(repo.saves===before,'stage writes no progress');}
 assert((await put(e2,false)).status===200,'E2 remains available with stage false');
 assert((await put(e3,true)).status===200,'only approved exact continuation after activation');
});

Deno.test('Pulse E3 stage separately closes its first write without affecting active Memory E3 or legacy E2',async()=>{
 const init=await validInitData(),repo=createProgressRepository();const checkpoints:unknown[]=[];
 repo.saveEpisodeCheckpoint=async(playerId,input)=>{checkpoints.push(structuredClone(input));return {playerId,...input,updatedAt:''};};
 const pulseE2={storyId:'midnight-pulse',seasonId:'season-1',episodeId:'midnight-pulse-s1-e2',sceneId:'e2_end',junhoScore:1,taeyunScore:2,truthScore:3,riskScore:4,flags:{choice:'preserved'}};
 const pulseE3={...pulseE2,episodeId:'midnight-pulse-s1-e3',sceneId:'e3_cashier'};
 const memE2={...pulseE2,storyId:'memory-for-two',episodeId:'memory-for-two-s1-e2',sceneId:'mem_ep2_29'};
 const memE3={...memE2,episodeId:'memory-for-two-s1-e3',sceneId:'mem_ep3_01'};
 const deps={botToken:BOT_TOKEN,nowSeconds:NOW,repository:repo,memoryE3Enabled:true,canAccessSeason:async()=>true};
 const put=(dto:typeof pulseE2,pulseE3Enabled?:boolean)=>handleProgress(new Request('https://example.test/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify(dto)}),{...deps,pulseE3Enabled});
 await repo.saveProgress('player-555111',pulseE2);
 for(const stage of [undefined,false]){const before=repo.saves;const r=await put(pulseE3,stage);assert(r.status===409,'Pulse stage blocks new write');assert((await r.json()).error==='PULSE_E3_NOT_RELEASED','explicit closed-stage error');assert(repo.saves===before,'stage writes no progress');assert(checkpoints.length===0,'stage creates no checkpoint');}
 assert((await put(pulseE2,false)).status===200,'Pulse E2 remains writable');
 await repo.saveProgress('player-555111',memE2);
 assert((await put(memE3,false)).status===200,'active Memory E3 remains writable while Pulse stage false');
 await repo.saveProgress('player-555111',pulseE2);
 assert((await put({...pulseE3,truthScore:99},true)).status===409,'forged inherited state still closed');
 assert((await put({...pulseE3,storyId:'memory-for-two'},true)).status===409,'cross-story alias is rejected');
 assert((await put(pulseE3,true)).status===200,'explicit stage open allows exact Pulse continuation');
});
