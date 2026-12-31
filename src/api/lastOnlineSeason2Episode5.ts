import { LumiApiError, type ProgressDto } from './types';
type Access = { episodePreviewFree: false; season2Owned: boolean };
export type LastOnlineS2E5Snapshot = Access & (
 | { status: 'blocked'; reason: 'SEASON_REQUIRED' | 'FOURTH_EPISODE_REQUIRED' }
 | { status: 'eligible'; season2Owned: true }
 | { status: 'ready'; season2Owned: true; origin: ProgressDto; current: ProgressDto; revision: number; completed: boolean });
export type LastOnlineS2E5Action =
 | {kind:'start'} | {kind:'advance';revision:number} | {kind:'choose';choiceId:string;revision:number};
export const LAST_ONLINE_E5_ID='last-online-s2-e5';
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const routes=['junho','taeyun','self'];
function validFlags(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));
}
function validDto(p:ProgressDto|undefined):p is ProgressDto{
 return !!p&&p.storyId==='last-online'&&p.seasonId==='season-2'&&p.episodeId===LAST_ONLINE_E5_ID&&typeof p.sceneId==='string'&&/^s2e5_[a-z0-9_]+$/.test(p.sceneId)&&scoreKeys.every(k=>Number.isSafeInteger(p[k]))&&validFlags(p.flags)&&routes.includes(String(p.flags.ep5_ending));
}
/** The continuation is independently signed and server-authoritative. */
export async function lastOnlineSeason2Episode5Request(initData:string,action?:LastOnlineS2E5Action,signal?:AbortSignal):Promise<LastOnlineS2E5Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root||!initData)throw Error('LAST_ONLINE_S2_E5_UNAVAILABLE');
 if(action){
  if(action.kind==='start'&&Object.keys(action).length!==1)throw Error('LAST_ONLINE_S2_E5_INVALID_ACTION');
  if(action.kind!=='start'&&(!Number.isSafeInteger(action.revision)||action.revision<0||(action.kind==='advance'&&Object.keys(action).length!==2)||(action.kind==='choose'&&(Object.keys(action).length!==3||!/^s2e5_[a-z0-9_]+$/.test(action.choiceId)))||!['advance','choose'].includes(action.kind)))throw Error('LAST_ONLINE_S2_E5_INVALID_ACTION');
 }
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/last-online-season2-episode5-continuation',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'LAST_ONLINE_S2_E5_UNAVAILABLE');
 const v=await response.json() as LastOnlineS2E5Snapshot;
 if(!v||v.episodePreviewFree!==false||typeof v.season2Owned!=='boolean'||!['ready','eligible','blocked'].includes(v.status))throw Error('LAST_ONLINE_S2_E5_INVALID');
 if(v.status==='blocked'){
  if(!['SEASON_REQUIRED','FOURTH_EPISODE_REQUIRED'].includes(v.reason)||(v.reason==='SEASON_REQUIRED'&&v.season2Owned)||(v.reason==='FOURTH_EPISODE_REQUIRED'&&!v.season2Owned))throw Error('LAST_ONLINE_S2_E5_INVALID');
 }else if(v.season2Owned!==true)throw Error('LAST_ONLINE_S2_E5_INVALID');
 if(v.status==='ready'&&(!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.completed!=='boolean'||!validDto(v.origin)||!validDto(v.current)||v.origin.sceneId!=='s2e5_01'||scoreKeys.some(k=>v.current[k]!==v.origin[k])||Object.entries(v.origin.flags).some(([k,value])=>v.current.flags[k]!==value)||Object.keys(v.current.flags).some(k=>!Object.hasOwn(v.origin.flags,k)&&!k.startsWith('s2e5_')&&k!=='s2_context_restored')))throw Error('LAST_ONLINE_S2_E5_INVALID');
 return v;
}
/** Defense in depth: E5 origin must equal the frozen canonical E4 finale. */
export function episode5MatchesEpisode4(origin:ProgressDto,frozenFinale:ProgressDto):boolean{
 return frozenFinale.storyId==='last-online'&&frozenFinale.seasonId==='season-2'&&frozenFinale.episodeId==='last-online-s2-e4'&&routes.includes(String(frozenFinale.flags?.ep5_ending))&&frozenFinale.sceneId==='s2e4_14'&&validDto(origin)&&scoreKeys.every(k=>origin[k]===frozenFinale[k])&&validFlags(frozenFinale.flags)&&Object.keys(origin.flags).length===Object.keys(frozenFinale.flags).length&&Object.entries(frozenFinale.flags).every(([k,v])=>Object.hasOwn(origin.flags,k)&&origin.flags[k]===v);
}
