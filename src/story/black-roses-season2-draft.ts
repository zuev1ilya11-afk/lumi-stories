import type {StoryState} from './schema';
/** Sandbox input only. Production callers must first obtain the signed, server-verified S1 finale. */
export function initializeRosesS2(final:{storyId:string;seasonId:string;episodeId:string;sceneId:string}|null):StoryState|null {
  if(!final||final.storyId!=='house-of-black-roses'||final.seasonId!=='season-1'||final.episodeId!=='house-of-black-roses-s1-e5')return null;
  const endings:Record<string,string>={gothic_ep5_end_adrian:'adrian',gothic_ep5_end_lucian:'lucian',gothic_ep5_end_self:'self',gothic_ep5_end_house:'house'};
  const route=Object.hasOwn(endings,final.sceneId)?endings[final.sceneId]:null;
  if(!route)return null;
  return {junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:route}};
}
