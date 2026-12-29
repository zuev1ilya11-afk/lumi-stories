// Run only with local PGlite; no production URL or credentials used.
import {PGlite} from '/tmp/roses-pglite/node_modules/@electric-sql/pglite/dist/index.js';
import {readFile} from 'node:fs/promises';import {strict as assert} from 'node:assert';
const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create table public.players(id uuid primary key);create table public.progress(player_id uuid references public.players,story_id text,season_id text,episode_id text,scene_id text,junho_score int,taeyun_score int,truth_score int,risk_score int,flags jsonb,updated_at timestamptz,primary key(player_id,story_id,season_id));
grant select on public.progress to service_role;grant select on public.players to service_role;grant usage on schema public to service_role;`);
await db.exec(await readFile('./docs/house-of-black-roses/season-2/roses-s2-preview-schema.sql','utf8'));
const id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002',story='house-of-black-roses',origin={storyId:story,seasonId:'season-2',episodeId:story+'-s2-e1',sceneId:'br2e1_dispatch',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:'adrian'}},source={playerId:id,storyId:story,seasonId:'season-1',episodeId:story+'-s1-e5',sceneId:'gothic_ep5_end_adrian',junhoScore:7,taeyunScore:1,truthScore:8,riskScore:2,flags:{gothic_ending:'adrian'},updatedAt:'2026-12-29T00:00:00Z'};
await db.query('insert into public.players values ($1),($2)',[id,id2]);
await db.query('insert into public.progress values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id,story,source.seasonId,source.episodeId,source.sceneId,source.junhoScore,source.taeyunScore,source.truthScore,source.riskScore,JSON.stringify(source.flags),source.updatedAt]);
const perm=(await db.query("select has_function_privilege('anon','public.lumi_roses_s2_start(uuid,jsonb,jsonb)','execute') a, has_function_privilege('authenticated','public.lumi_roses_s2_commit(uuid,integer,text,jsonb)','execute') u,has_function_privilege('service_role','public.lumi_roses_s2_start(uuid,jsonb,jsonb)','execute') s,has_table_privilege('anon','public.lumi_roses_s2_reader_state','select') t")).rows[0];assert.deepEqual(perm,{a:false,u:false,s:true,t:false});
// Function uses row lock on S1; synthetic service grant matches PostgreSQL runtime privilege.
await db.exec('grant update on public.progress to service_role');await db.exec('set role service_role');
async function start(id,src,o){return (await db.query('select public.lumi_roses_s2_start($1,$2,$3) as r',[id,JSON.stringify(src),JSON.stringify(o)])).rows[0].r;}
async function commit(rev,scene,p){return (await db.query('select public.lumi_roses_s2_commit($1,$2,$3,$4) as r',[id,rev,scene,JSON.stringify(p)])).rows[0].r;}
assert.equal(await start(id,{...source,updatedAt:'2026-12-28T00:00:00Z'},origin),null);
assert.equal(await start(id,source,{...origin,flags:{br2e1_s1_final:'lucian'}}),null);
assert.equal(await start(id2,source,origin),null);
const first=await start(id,source,origin);assert.deepEqual(first.origin,origin);assert.equal(first.revision,0);assert.deepEqual(await start(id,source,origin),first);
const next={...origin,sceneId:'br2e1_intro_adrian'};assert.equal((await commit(0,'br2e1_dispatch',next)).revision,1);assert.equal(await commit(0,'br2e1_dispatch',next),null);
assert.equal(await commit(1,'br2e1_intro_adrian',{...next,flags:{br2e1_s1_final:'lucian'}}),null);
assert.equal(await commit(1,'br2e1_intro_adrian',{...next,truthScore:3}),null);
assert.equal(await commit(1,'br2e1_intro_adrian',{...next,truthScore:1,junhoScore:1}),null);
const final={...next,sceneId:'br2e1_letter_choice',flags:{...next.flags,br2e1_letter:'verify'},truthScore:1};assert.equal((await commit(1,'br2e1_intro_adrian',final)).revision,2);
assert.equal(await commit(2,'br2e1_letter_choice',{...final,flags:{...next.flags}}),null);
assert.equal((await db.query('select public.lumi_roses_s2_read($1) as r',[id2])).rows[0].r,null);
await db.exec('reset role');assert.equal((await db.query('select count(*)::int as c from public.progress')).rows[0].c,1);assert.equal((await db.query('select flags->>\'gothic_ending\' as ending from public.progress where player_id=$1',[id])).rows[0].ending,'adrian');
console.log('PGlite: permissions, source snapshot, immutable origin, account isolation, revision CAS, append-only flags, monotone scores, S1 unchanged — PASS');await db.close();
