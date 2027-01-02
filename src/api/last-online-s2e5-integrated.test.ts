// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import {createHmac} from 'node:crypto';
import {lastOnlineSeason2Episode5Request,episode5MatchesEpisode4} from './lastOnlineSeason2Episode5';
import {handleLastOnlineE5,type LastOnlineE5Record,type LastOnlineE5Store} from '../../supabase/functions/lumi-api/routes/last-online-season2-episode5-continuation';
import {priorTerminals} from '../../supabase/functions/_shared/lastOnlineS2E5/fixtures';
import {GRAPH_SHA,transitionE5} from '../../supabase/functions/_shared/lastOnlineS2E5/contract';
import graph from '../../supabase/functions/_shared/lastOnlineS2E5/contract.json';
const TOKEN='test-only-synthetic',NOW=1800000000;
const prior=priorTerminals()[0];
function signed(id:number){
 const p=new URLSearchParams({auth_date:String(NOW-1),user:JSON.stringify({id,first_name:'Test'})});
 const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 p.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(TOKEN).digest()).update(check).digest('hex'));return p.toString();
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('real E5 client to actual signed handler, canonical E4 ancestry, no prior save or invoice, terminal and rollback',async()=>{
 let enabled=false,owned=false,complete=false,row:LastOnlineE5Record|null=null,posts=0;
 const store:LastOnlineE5Store={read:async()=>row,start:async(_id,p,o,sha)=>{if(row)return row;posts++;return row={previous:p,origin:o,current:o,revision:0,graphSha:sha};},commit:async(_id,rev,cur,next,sha)=>{if(!row||row.revision!==rev||row.graphSha!==sha||JSON.stringify(row.current)!==JSON.stringify(cur)||!owned)return null;posts++;return row={...row,current:next,revision:rev+1};}};
 vi.stubEnv('VITE_LUMI_API_URL','https://synthetic.invalid');
 vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
  const req=new Request(input,init);expect(new URL(req.url).pathname).toBe('/last-online-season2-episode5-continuation');
  return handleLastOnlineE5(req,{enabled,botToken:TOKEN,nowSeconds:NOW,repository:{getOrCreatePlayer:async id=>({id:'synthetic-'+id,telegramUserId:id,season1Owned:true,createdAt:''})},readPrevious:async()=>complete?prior:{...prior,current:prior.origin,revision:0},canAccess:async()=>owned,store});
 });
 const token=signed(1);const call=(a?:Parameters<typeof lastOnlineSeason2Episode5Request>[1])=>lastOnlineSeason2Episode5Request(token,a);
 await expect(call()).rejects.toMatchObject({status:404});enabled=true;
 expect(await call()).toMatchObject({status:'blocked',reason:'SEASON_REQUIRED'});await expect(call({kind:'start'})).rejects.toMatchObject({status:403});
 owned=true;expect(await call()).toMatchObject({status:'blocked',reason:'FOURTH_EPISODE_REQUIRED'});await expect(call({kind:'start'})).rejects.toMatchObject({status:409});expect(posts).toBe(0);
 complete=true;expect(await call()).toMatchObject({status:'eligible'});
 let state=await call({kind:'start'});if(state.status!=='ready')throw Error('BAD');
 expect(episode5MatchesEpisode4(state.origin,prior.current)).toBe(true);
 expect(episode5MatchesEpisode4({...state.origin,truthScore:state.origin.truthScore+1},prior.current)).toBe(false);
 await expect(call({kind:'advance',revision:999})).rejects.toMatchObject({status:409});
 const orig=JSON.stringify(prior);
 while(!state.completed){
  const currentState=state;const scene=graph.episode.scenes.find(s=>s.id===currentState.current.sceneId)!;
  const action=scene.choices?.length?scene.choices.map(c=>({kind:'choose' as const,choiceId:c.id})).find(a=>transitionE5(prior,currentState.current,a))!:{kind:'advance' as const};
  const next=await call({...action,revision:state.revision});if(next.status!=='ready')throw Error('BAD');
  expect(next.revision).toBe(state.revision+1);state=next;
 }
 expect(state.current.sceneId).toBe('s2e5_15_'+prior.current.flags.ep5_ending);expect(JSON.stringify(prior)).toBe(orig);expect(row!.graphSha).toBe(GRAPH_SHA);
 const count=posts;expect(await call()).toEqual(state);expect(await call({kind:'start'})).toEqual(state);
 enabled=false;await expect(call()).rejects.toMatchObject({status:404});expect(posts).toBe(count);
 enabled=true;owned=false;expect(await call()).toMatchObject({status:'blocked',reason:'SEASON_REQUIRED'});owned=true;expect(await call()).toEqual(state);
},30000);
