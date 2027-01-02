// @vitest-environment node
import {it,expect} from 'vitest';
import {createHmac} from 'node:crypto';
import {handleProgress,type ProgressRepository} from '../../supabase/functions/lumi-api/routes/progress';
import {getStoryRuntime} from '../story/stories';
import type {SaveProgressInput,Progress} from '../../supabase/functions/_shared/repository';
const flags={mem4_memory:'bounded',mem4_disclose:'public',mem4_protect:'rey',mem4_rey:'accountable',mem3_source:'contract',legacy:'keep'};
const prior:SaveProgressInput={storyId:'memory-for-two',seasonId:'season-1',episodeId:'memory-for-two-s1-e4',sceneId:'mem_ep4_29',junhoScore:7,taeyunScore:2,truthScore:11,riskScore:-3,flags};
const start:SaveProgressInput={...prior,episodeId:'memory-for-two-s1-e5',sceneId:'mem_ep5_01'};
const canon=(s:SaveProgressInput):Progress=>({...s,playerId:'p',updatedAt:'2026-12-31T00:00:00Z'});
it('registers the authored finale as fifth episode, not another season',()=>{expect(getStoryRuntime('memory-for-two').episodes.at(-1)?.id).toBe(start.episodeId);});
it('stage OFF cannot write E5; ACTIVE preserves stored E4 flags and only exact start, resume same state, rejects backward write',async()=>{
 let current=canon(prior),owned=false,gate=false,commits=0;
 const tok='synthetic-local-memory-e5',now=1800000000,params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:42,first_name:'Synthetic'})});params.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(tok).digest()).update([...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
 const repository:ProgressRepository={getOrCreatePlayer:async()=>({id:'p',telegramUserId:42,season1Owned:false,createdAt:''}),getProgress:async()=>current,saveProgress:async()=>{throw Error('generic write forbidden')},saveEpisodeCheckpoint:async()=>{throw Error('generic checkpoint forbidden')}};
 const call=(input:SaveProgressInput)=>handleProgress(new Request('https://synthetic.invalid/progress',{method:'PUT',headers:{'X-Telegram-Init-Data':params.toString()},body:JSON.stringify(input)}),{botToken:tok,nowSeconds:now,repository,memoryE3Enabled:true,memoryE4Enabled:true,memoryE5Enabled:gate,canAccessSeason:async()=>owned,commitMemoryE5:async(_:string,p:Progress,n:SaveProgressInput)=>{commits++;if(p!==current)return null;current=canon(n);return current;}} as any);
 let r=await call(start);expect(r.status).toBe(409);expect(await r.json()).toEqual({error:'MEMORY_E5_NOT_RELEASED'});expect(commits).toBe(0);
 gate=true;expect((await call(start)).status).toBe(403);owned=true;
 expect((await call({...start,sceneId:'mem_ep5_24_kael'})).status).toBe(409);
 expect((await call({...start,flags:{...flags,mem5_kael_trust:'confirmed'}})).status).toBe(409);
 expect((await call(start)).status).toBe(200);expect(current.flags).toEqual(flags);expect((await call(start)).status).toBe(200);expect(commits).toBe(1);
 expect((await call(prior)).status).toBe(409);gate=false;expect((await call(start)).status).toBe(409);expect(current.episodeId).toBe(start.episodeId);
});
import * as gates from '../../supabase/functions/lumi-api/continuation-release';
import {seasonPurchaseEligible} from '../../supabase/functions/lumi-api/routes/payments';
it('E5 gate is independently default OFF, predecessor/schema required, saved E5 remains eligible to regain existing season access',async()=>{
 const g=gates as any;
 expect(typeof g.memoryE5Configured).toBe('function');expect(g.memoryE5Configured(()=>undefined)).toBe(false);expect(g.memoryE5Effective(true,true,true)).toBe(true);
 for(const c of [[false,true,true],[true,false,true],[true,true,false]])expect(g.memoryE5Effective(...c)).toBe(false);
 expect(await g.memoryE5SchemaReady('https://synthetic.invalid','test',async()=>Response.json('lumi-memory-e5-canonical-v1'))).toBe(true);
 expect(seasonPurchaseEligible('memory-for-two','season-1',canon(start))).toBe(true);
});
