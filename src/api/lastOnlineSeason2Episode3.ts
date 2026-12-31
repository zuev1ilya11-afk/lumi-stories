import { LumiApiError, type ProgressDto } from './types';
type Access = { episodePreviewFree: false; season2Owned: boolean };
export type LastOnlineS2E3Snapshot = Access & (
 | { status: 'blocked'; reason: 'SEASON_REQUIRED' | 'SECOND_EPISODE_REQUIRED' }
 | { status: 'eligible'; season2Owned: true }
 | { status: 'ready'; season2Owned: true; origin: ProgressDto; current: ProgressDto; revision: number; completed: boolean });
export type LastOnlineS2E3Action =
 | {kind:'start'} | {kind:'advance';revision:number} | {kind:'choose';choiceId:string;revision:number};
export const LAST_ONLINE_E3_ID='last-online-s2-e3';
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const routes=['junho','taeyun','self'];
function validFlags(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));
}
function validDto(p:ProgressDto|undefined):p is ProgressDto{
 return !!p&&p.storyId==='last-online'&&p.seasonId==='season-2'&&p.episodeId===LAST_ONLINE_E3_ID&&typeof p.sceneId==='string'&&/^s2e3_[a-z0-9_]+$/.test(p.sceneId)&&scoreKeys.every(k=>Number.isSafeInteger(p[k]))&&validFlags(p.flags)&&routes.includes(String(p.flags.ep5_ending));
}
/** The continuation is independently signed and server-authoritative. */
export async function lastOnlineSeason2Episode3Request(initData:string,action?:LastOnlineS2E3Action,signal?:AbortSignal):Promise<LastOnlineS2E3Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root||!initData)throw Error('LAST_ONLINE_S2_E3_UNAVAILABLE');
 if(action){
  if(action.kind==='start'&&Object.keys(action).length!==1)throw Error('LAST_ONLINE_S2_E3_INVALID_ACTION');
  if(action.kind!=='start'&&(!Number.isSafeInteger(action.revision)||action.revision<0||(action.kind==='advance'&&Object.keys(action).length!==2)||(action.kind==='choose'&&(Object.keys(action).length!==3||!/^s2e3_[a-z0-9_]+$/.test(action.choiceId)))||!['advance','choose'].includes(action.kind)))throw Error('LAST_ONLINE_S2_E3_INVALID_ACTION');
 }
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/last-online-season2-episode3-continuation',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'LAST_ONLINE_S2_E3_UNAVAILABLE');
 const v=await response.json() as LastOnlineS2E3Snapshot;
 if(!v||v.episodePreviewFree!==false||typeof v.season2Owned!=='boolean'||!['ready','eligible','blocked'].includes(v.status))throw Error('LAST_ONLINE_S2_E3_INVALID');
 if(v.status==='blocked'){
  if(!['SEASON_REQUIRED','SECOND_EPISODE_REQUIRED'].includes(v.reason)||(v.reason==='SEASON_REQUIRED'&&v.season2Owned)||(v.reason==='SECOND_EPISODE_REQUIRED'&&!v.season2Owned))throw Error('LAST_ONLINE_S2_E3_INVALID');
 }else if(v.season2Owned!==true)throw Error('LAST_ONLINE_S2_E3_INVALID');
 if(v.status==='ready'&&(!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.completed!=='boolean'||!validDto(v.origin)||!validDto(v.current)||v.origin.sceneId!=='s2e3_01'||scoreKeys.some(k=>v.current[k]!==v.origin[k])||Object.entries(v.origin.flags).some(([k,value])=>v.current.flags[k]!==value)||Object.keys(v.current.flags).some(k=>!Object.hasOwn(v.origin.flags,k)&&!k.startsWith('s2e3_'))))throw Error('LAST_ONLINE_S2_E3_INVALID');
 return v;
}
/** Defense in depth: E3 origin must equal the frozen canonical E2 finale. */
export function episode3MatchesEpisode2(origin:ProgressDto,frozenFinale:ProgressDto):boolean{
 return frozenFinale.storyId==='last-online'&&frozenFinale.seasonId==='season-2'&&frozenFinale.episodeId==='last-online-s2-e2'&&routes.includes(String(frozenFinale.flags?.ep5_ending))&&frozenFinale.sceneId==='s2e2_31_'+frozenFinale.flags.ep5_ending&&validDto(origin)&&scoreKeys.every(k=>origin[k]===frozenFinale[k])&&validFlags(frozenFinale.flags)&&Object.keys(origin.flags).length===Object.keys(frozenFinale.flags).length&&Object.entries(frozenFinale.flags).every(([k,v])=>Object.hasOwn(origin.flags,k)&&origin.flags[k]===v);
}
