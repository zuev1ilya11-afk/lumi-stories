// Isolated real PostgreSQL server, all migrations, fabricated data only.
// Run from repository root with tools installed in LUMI_PG_TOOLS.
import {strict as assert} from 'node:assert';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire((process.env.LUMI_PG_TOOLS??'/tmp/lumi-release-tools')+'/package.json');
const {Client}=require('pg');
const host=process.env.LUMI_TEST_PG_SOCKET;
if(!host||(host!=='127.0.0.1'&&!host.startsWith('/tmp/')))throw Error('Use only isolated temporary local PostgreSQL');
const clients=[];
try{
 async function conn(){const c=new Client({host,port:55429,user:'postgres',database:'postgres'});await c.connect();clients.push(c);return c;}
 const db=await conn();
 console.log((await db.query('select version()')).rows[0].version);
 await db.query('create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role;');
 const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort(), candidate=files.pop();
 assert(candidate.includes('lumi_roses_season2_premiere'));
 for(const f of files){await db.query(await readFile('supabase/migrations/'+f,'utf8'));console.log('PASS migration',f)}
 const before=(await db.query('select * from public.lumi_season_prices order by story_id,season_id')).rows;
 assert.equal(before.length,5);
 const id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002',story='house-of-black-roses';
 const origin={storyId:story,seasonId:'season-2',episodeId:story+'-s2-e1',sceneId:'br2e1_dispatch',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:'adrian'}};
 const source={playerId:id,storyId:story,seasonId:'season-1',episodeId:story+'-s1-e5',sceneId:'gothic_ep5_end_adrian',junhoScore:7,taeyunScore:1,truthScore:8,riskScore:2,flags:{gothic_ending:'adrian'},updatedAt:'2026-12-29T00:00:00Z'};
 await db.query('insert into public.players(id,telegram_user_id) values ($1,901111),($2,901112)',[id,id2]);
 await db.query('insert into public.progress(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags,updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id,story,source.seasonId,source.episodeId,source.sceneId,source.junhoScore,source.taeyunScore,source.truthScore,source.riskScore,JSON.stringify(source.flags),source.updatedAt]);
 const s1=(await db.query('select * from public.progress')).rows;
 await db.query(await readFile('supabase/migrations/'+candidate,'utf8'));console.log('PASS candidate migration');
 const rows=(await db.query('select * from public.lumi_season_prices order by story_id,season_id')).rows;
 assert.deepEqual(rows.filter(r=>r.story_id!==story||r.season_id!=='season-2'),before);
 const newPrice=rows.find(r=>r.story_id===story&&r.season_id==='season-2');assert.equal(newPrice.price_stars,null);assert.equal(newPrice.version,1);
 const perm=(await db.query("select has_function_privilege('anon','public.lumi_roses_s2_start(uuid,jsonb,jsonb)','execute') a, has_function_privilege('authenticated','public.lumi_roses_s2_commit(uuid,integer,text,jsonb)','execute') u,has_function_privilege('service_role','public.lumi_roses_s2_start(uuid,jsonb,jsonb)','execute') s,has_table_privilege('anon','public.lumi_roses_s2_reader_state','select') t")).rows[0];assert.deepEqual(perm,{a:false,u:false,s:true,t:false});
 const a=await conn(), b=await conn();await a.query('set role service_role');await b.query('set role service_role');
 const start=async(c,player=id,src=source,o=origin)=>(await c.query('select public.lumi_roses_s2_start($1,$2,$3) r',[player,src,o])).rows[0].r;
 const commit=async(c,rev,scene,next)=>(await c.query('select public.lumi_roses_s2_commit($1,$2,$3,$4) r',[id,rev,scene,next])).rows[0].r;
 assert.equal(await start(a,id2),null);assert.equal(await start(a,id,{...source,updatedAt:'2026-12-28T00:00:00Z'}),null);
 assert.equal(await start(a,id,source,{...origin,flags:{br2e1_s1_final:'lucian'}}),null);
 // Race two sessions starting the same reader: origin is created only once, no duplicate record.
 const begun=await Promise.all([start(a),start(b)]);assert.deepEqual(begun[0],begun[1]);assert.equal(begun[0].revision,0);assert.deepEqual(begun[0].origin,origin);
 // Two simultaneous writes with identical revision cannot both succeed.
 const next={...origin,sceneId:'br2e1_intro_adrian'};
 const results=await Promise.all([commit(a,0,'br2e1_dispatch',next),commit(b,0,'br2e1_dispatch',next)]);
 assert.equal(results.filter(Boolean).length,1);assert.equal(results.find(Boolean).revision,1);
 assert.equal(await commit(a,1,'br2e1_intro_adrian',{...next,flags:{br2e1_s1_final:'lucian'}}),null);
 assert.equal(await commit(b,1,'br2e1_intro_adrian',{...next,truthScore:3}),null);
 const state=(await db.query('select * from public.lumi_roses_s2_reader_state')).rows;assert.equal(state.length,1);assert.deepEqual(state[0].origin,origin);assert.deepEqual(state[0].current_state,next);
 assert.deepEqual((await db.query('select * from public.progress')).rows,s1);
 assert.equal((await db.query('select count(*)::int n from public.star_payments')).rows[0].n,0);
 // The new null row is editable by the owner through the same audited function;
 // an arbitrary reader and stale version cannot change it.
 await assert.rejects(a.query('select * from public.set_lumi_season_price($1,$2,$3,$4,$5)',[story,'season-2',199,1,901112]),/FORBIDDEN/);
 await db.query('insert into public.lumi_analytics_admins(telegram_user_id) values (901111)');
 const saved=(await a.query('select * from public.set_lumi_season_price($1,$2,$3,$4,$5)',[story,'season-2',199,1,901111])).rows[0];assert.equal(saved.price_stars,199);assert.equal(saved.version,2);
 assert.equal((await b.query('select * from public.set_lumi_season_price($1,$2,$3,$4,$5)',[story,'season-2',299,1,901111])).rowCount,0);
 assert.equal((await db.query('select count(*)::int n from public.lumi_season_price_history')).rows[0].n,1);
 assert.deepEqual((await db.query("select * from public.lumi_season_prices where not(story_id=$1 and season_id='season-2') order by story_id,season_id",[story])).rows,before);
 console.log('PASS owner price authorization, audit and stale version rejection; prior prices unchanged.');

 console.log('PASS all source migrations + additive migration, old prices/progress unchanged, new price null, RLS/grants, rejected cross-account/start forgery, simultaneous start idempotent and simultaneous commit CAS.');
}finally{for(const c of clients)await c.end();}
