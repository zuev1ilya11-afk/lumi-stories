import {describe,it,expect} from 'vitest';
import {verifyFinale,transitionS2,type S2Progress} from '../../supabase/functions/_shared/season2/contract';
import {createS2E2Origin,transitionS2E2,terminalS2E2,validS2E2Record,verifyE2Record,type S2E2Progress} from '../../supabase/functions/_shared/lastOnlineS2E2/contract';
import graph from '../../supabase/functions/_shared/lastOnlineS2E2/contract.json';
import rawE1 from '../content/last-online/season-2/episode-1.json';
import rawE2 from '../content/last-online/season-2/episode-2.json';
import fixtures from '../test/fixtures/s1-ending-fixtures.json';
import {parseEpisode} from '../story/schema';
import {enumeratePaths} from '../story/validator';
import type {Progress} from '../../supabase/functions/_shared/repository';
const episode1=parseEpisode(rawE1),episode2=parseEpisode(rawE2);
const endings=['junho','taeyun','self'] as const;
function prior(ending:typeof endings[number]):S2Progress{
 const s1:Progress={playerId:'test',storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending,...structuredClone(fixtures[ending].state),updatedAt:'test'};
 const result=verifyFinale(s1);if(result.status!=='eligible')throw Error('BAD_TEST_FIXTURE');return result.origin;
}
function completed(origin:S2Progress,index=0):S2Progress{
 const p=enumeratePaths(episode1,origin)[index];return {...p.state,storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e1',sceneId:p.sceneIds.at(-1)!};
}
const project=(ep:any)=>({id:ep.id,startSceneId:ep.startSceneId,scenes:ep.scenes.map(({id,kind,nextSceneId,transitions,choices}:any)=>({id,kind,...(nextSceneId===undefined?{}:{nextSceneId}),...(transitions===undefined?{}:{transitions}),...(choices===undefined?{}:{choices:choices.map(({text,...c}:any)=>c)})}))});
describe('Last Online S2 E2 authoritative continuation graph',()=>{
 it('server projection exactly equals presentation-free original E2 graph',()=>expect(graph).toEqual(project(rawE2)));
 it('initializes only from an exact server-stored reachable E1 terminal and canonical immutable origin',()=>{
  const origin=prior('junho'),end=completed(origin);
  expect(createS2E2Origin(origin,end)).toMatchObject({...end,episodeId:'last-online-s2-e2',sceneId:rawE2.startSceneId});
  expect(createS2E2Origin(origin,{...end,sceneId:'s2e1_01'})).toBeNull();
  expect(createS2E2Origin(origin,{...end,flags:{...end.flags,s2e1_next:'invented'}})).toBeNull();
  expect(createS2E2Origin(origin,{...end,flags:{...end.flags,ep5_ending:'self'}})).toBeNull();
  expect(createS2E2Origin(origin,{...end,truthScore:end.truthScore+1})).toBeNull();
  expect(createS2E2Origin({...origin,flags:{...origin.flags,unknown:true}},end)).toBeNull();
  expect(createS2E2Origin(origin,{...end,episodeId:'last-online-s2-e2'})).toBeNull();
  expect(createS2E2Origin(null,end)).toBeNull();
 });
 it('matches all 6561 terminal paths from exact published E1 choices and never modifies prior flags/scores',()=>{
  let count=0;
  for(const ending of endings){const origin=prior(ending);const priorPaths=enumeratePaths(episode1,origin);expect(priorPaths).toHaveLength(81);
   for(let i=0;i<priorPaths.length;i++){const end=completed(origin,i),start=createS2E2Origin(origin,end)!;expect(start).toBeTruthy();
    const paths=enumeratePaths(episode2,start);expect(paths).toHaveLength(27);
    for(const path of paths){const target:S2E2Progress={...path.state,storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e2',sceneId:path.sceneIds.at(-1)!};
     expect(verifyE2Record(start,target)).toBe(true);expect(terminalS2E2(start,target)).toBe(true);expect(target.sceneId).toBe('s2e2_31_'+ending);expect(transitionS2E2(start,target,{kind:'advance'})).toBeNull();
     for(const [key,value] of Object.entries(end.flags))expect(target.flags[key]).toBe(value);
     for(const score of ['junhoScore','taeyunScore','truthScore','riskScore'] as const)expect(target[score]).toBe(end[score]);count++;
    }
   }
  }expect(count).toBe(6561);
 },30000);
 it('accepts only canonical advance/choice transitions, rejects invented flags, future checkpoint skips and invalid action shapes',()=>{
  const o=prior('self'),start=createS2E2Origin(o,completed(o))!;let p=start;
  for(let n=0;n<40&&!terminalS2E2(start,p);n++){
   const s=episode2.scenes.find(s=>s.id===p.sceneId)!;
   expect(transitionS2E2(start,p,{kind:'choose',choiceId:'foreign'})).toBeNull();
   expect(transitionS2E2(start,p,{kind:'advance',flags:{a:'b'}})).toBeNull();
   if(s.choices?.length){expect(transitionS2E2(start,p,{kind:'advance'})).toBeNull();p=transitionS2E2(start,p,{kind:'choose',choiceId:s.choices[0].id})!;}
   else p=transitionS2E2(start,p,{kind:'advance'})!;
   expect(p).toBeTruthy();expect(verifyE2Record(start,p)).toBe(true);
  }
  expect(terminalS2E2(start,p)).toBe(true);
  expect(verifyE2Record(start,{...start,sceneId:'s2e2_31_junho'})).toBe(false);
  expect(verifyE2Record(start,{...p,flags:{...p.flags,s2e2_fake:'x'}})).toBe(false);
  expect(validS2E2Record({...start,sceneId:'random'})).toBe(false);
  expect(validS2E2Record({...start,flags:[]})).toBe(false);
  expect(transitionS2E2(start,{...start,truthScore:99},{kind:'advance'})).toBeNull();
 });
});
