import assert from 'node:assert/strict';
import {initializeE4,GRAPH_SHA as E4_SHA,verifyE4Snapshot,type FrozenE3} from '../lastOnlineS2E4/contract.ts';
import {priorTerminals as e3Terminals} from '../lastOnlineS2E4/fixtures.ts';
import raw4 from '../../../../src/content/last-online/season-2/episode-4.json' with {type:'json'};
import {parseEpisode} from '../../../../src/story/schema.ts';import {enumeratePaths} from '../../../../src/story/validator.ts';
const ep4=parseEpisode(raw4);
export function priorTerminals(){const out=[];for(const previous of e3Terminals()){const origin=initializeE4(previous)!;for(const path of enumeratePaths(ep4,origin)){assert(path.terminal);const current={...path.state,storyId:'last-online' as const,seasonId:'season-2' as const,episodeId:'last-online-s2-e4' as const,sceneId:path.sceneIds.at(-1)!};const r={previous,origin,current,revision:path.sceneIds.length-1,graphSha:E4_SHA};assert(verifyE4Snapshot(previous,{origin,current,revision:r.revision}));out.push(r);}}return out;}
