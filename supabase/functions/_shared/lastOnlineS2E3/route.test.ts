import {test} from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';import {priorTerminals} from './fixtures.ts';
import {initializeE3,GRAPH_SHA,transitionE3} from './contract.ts';
import {handleLastOnlineE3,type LastOnlineE3Record,type LastOnlineE3Store} from '../../lumi-api/routes/last-online-season2-episode3-continuation.ts';
import {configuredLastOnlineE3,effectiveLastOnlineE3,lastOnlineE3SchemaReady} from '../../lumi-api/last-online-episode3-release.ts';
const TOKEN='test-only-synthetic-token',NOW=1800000000;
function signed(id:number){
 const p=new URLSearchParams({auth_date:String(NOW-1),user:JSON.stringify({id,first_name:'Test'})});
 const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 p.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(TOKEN).digest()).update(check).digest('hex'));return p.toString();
}
const prior=priorTerminals()[0];
test('signed route, separate eligible/start/CAS/read, invalid body, no entitlement spoof, rollback',async()=>{
 const rows=new Map<string,LastOnlineE3Record>();let accesses=0;let owned=true;let previous:unknown=prior;
 const store:LastOnlineE3Store={
  async read(id){return rows.get(id)??null;},
  async start(id,p,o,sha){if(!rows.has(id))rows.set(id,{previous:p,origin:o,current:o,revision:0,graphSha:sha});return rows.get(id)!;},
  async commit(id,revision,current,next,sha){const r=rows.get(id);if(!owned||!r||r.revision!==revision||r.graphSha!==sha||JSON.stringify(r.current)!==JSON.stringify(current))return null;r.current=next;r.revision++;return r;}
 };
 const deps={enabled:true,botToken:TOKEN,nowSeconds:NOW,repository:{async getOrCreatePlayer(id:number){accesses++;return{id:'p'+id,telegramUserId:id,season1Owned:true,createdAt:''};}},canAccess:async()=>owned,readPrevious:async()=>previous,store};
 const call=(body?:unknown,id=1,token=signed(id),enabled=true)=>handleLastOnlineE3(new Request('https://test.invalid/last-online-season2-episode3-continuation',{method:body===undefined?'GET':'POST',headers:{'X-Telegram-Init-Data':token},...(body===undefined?{}:{body:JSON.stringify(body)})}),{...deps,enabled});
 assert.equal((await call(undefined,1,signed(1),false)).status,404);assert.equal(accesses,0);
 assert.equal((await call(undefined,1,'bad')).status,401);assert.equal(accesses,0);
 assert.equal((await call({kind:'start',playerId:'p2'})).status,400);assert.equal(accesses,0);
 owned=false;assert.equal((await call()).status,200);assert.equal((await (await call()).json()).reason,'SEASON_REQUIRED');assert.equal((await call({kind:'start'})).status,403);assert.equal(rows.size,0);
 owned=true;previous={...prior,current:prior.origin};assert.equal((await (await call()).json()).reason,'SECOND_EPISODE_REQUIRED');assert.equal((await call({kind:'start'})).status,409);
 previous=prior;assert.equal((await (await call()).json()).status,'eligible');assert.equal((await call({kind:'advance',revision:0})).status,409);
 const first=await (await call({kind:'start'})).json();assert.equal(first.revision,0);assert.deepEqual(first.origin,initializeE3(prior));assert.equal(first.completed,false);assert.equal(first.episodePreviewFree,false);
 assert.equal((await (await call({kind:'start'})).json()).revision,0);assert.equal((await call({kind:'choose',choiceId:'s2e3_nonexistent',revision:0})).status,400);
 const outcomes=await Promise.all([call({kind:'advance',revision:0}),call({kind:'advance',revision:0})]);assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409]);
 const saved=await (await call()).json();assert.equal(saved.revision,1);assert.deepEqual(saved.current,transitionE3(prior,first.current,{kind:'advance'}));
 assert.equal((await call({kind:'advance',revision:0})).status,409);
 assert.equal((await (await call(undefined,2)).json()).status,'eligible');assert(!rows.has('p2'));
 owned=false;assert.equal((await (await call()).json()).reason,'SEASON_REQUIRED');assert.equal((await call({kind:'advance',revision:1})).status,403);owned=true;
 assert.equal((await call(undefined,1,signed(1),false)).status,404);assert.equal((await (await call()).json()).revision,1);
 assert.equal(rows.get('p1')!.graphSha,GRAPH_SHA);assert.deepEqual(rows.get('p1')!.previous,prior);
 rows.get('p1')!.graphSha='bad';assert.equal((await call()).status,503);
});
test('default-off independent E3 configuration, missing schema and E2 parent gate fail closed',async()=>{
 assert.equal(configuredLastOnlineE3(()=>undefined),false);assert.equal(configuredLastOnlineE3(()=> 'TRUE'),false);assert.equal(configuredLastOnlineE3(n=>n==='LUMI_LAST_ONLINE_S2_E3_ENABLED'?'true':undefined),true);
 for(const a of [false,true])for(const b of [false,true])for(const c of [false,true])assert.equal(effectiveLastOnlineE3(a,b,c),a&&b&&c);
 assert.equal(await lastOnlineE3SchemaReady('https://test.invalid','synthetic',async()=>new Response(JSON.stringify('lumi-last-online-s2-e3-v1'))),false);
 assert.equal(await lastOnlineE3SchemaReady('https://test.invalid','synthetic',async()=>new Response(JSON.stringify('lumi-last-online-s2-e3-v2'))),true);
 assert.equal(await lastOnlineE3SchemaReady('https://test.invalid','synthetic',async()=>new Response('{}',{status:404})),false);
});
