import {verifyFinale} from '../season2/contract.ts';
import {createS2E2Origin} from '../lastOnlineS2E2/contract.ts';
import {PREVIOUS_GRAPH_SHA,type FrozenE2} from './contract.ts';
import raw1 from '../../../../src/content/last-online/season-2/episode-1.json' with {type:'json'};
import raw2 from '../../../../src/content/last-online/season-2/episode-2.json' with {type:'json'};
import fixtures from '../../../../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};
import {parseEpisode} from '../../../../src/story/schema.ts';
import {enumeratePaths} from '../../../../src/story/validator.ts';
const e1=parseEpisode(raw1),e2=parseEpisode(raw2);
export function priorTerminals():FrozenE2[]{
 const all:FrozenE2[]=[];
 for(const ending of ['junho','taeyun','self'] as const){
  const r=verifyFinale({playerId:'synthetic',updatedAt:'test',storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending,...structuredClone(fixtures[ending].state)});
  if(r.status!=='eligible')throw Error('BAD_S1');
  for(const path of enumeratePaths(e1,r.origin)){
   const current={...path.state,storyId:'last-online' as const,seasonId:'season-2' as const,episodeId:'last-online-s2-e1' as const,sceneId:path.sceneIds.at(-1)!};
   const preview={origin:r.origin,current,revision:path.sceneIds.length-1};
   const origin=createS2E2Origin(preview.origin,preview.current);if(!origin)throw Error('BAD_E1');
   for(const p of enumeratePaths(e2,origin)){
    if(!p.terminal)throw Error('BAD_E2');
    all.push({preview,origin,current:{...p.state,storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e2',sceneId:p.sceneIds.at(-1)!},revision:p.sceneIds.length-1,graphSha:PREVIOUS_GRAPH_SHA});
   }
  }
 }
 return all;
}
