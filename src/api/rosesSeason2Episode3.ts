import { LumiApiError, type ProgressDto } from './types';
type Access = { episodePreviewFree: false; season2Owned: boolean };
export type RosesS2Episode3Snapshot = Access & (
 | { status: 'blocked'; reason: 'SEASON_REQUIRED' | 'SECOND_EPISODE_REQUIRED' }
 | { status: 'eligible'; season2Owned: true }
 | { status: 'ready'; season2Owned: true; origin: ProgressDto; current: ProgressDto; revision: number; completed: boolean });
export type RosesS2Episode3Action =
 | {kind:'start'} | {kind:'advance';revision:number} | {kind:'choose';choiceId:string;revision:number};
export const ROSES_E3_ID='house-of-black-roses-s2-e3';
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const routes=['adrian','lucian','self','house'];
function validFlags(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));
}
function validDto(p:ProgressDto|undefined):p is ProgressDto{
 return !!p&&p.storyId==='house-of-black-roses'&&p.seasonId==='season-2'&&p.episodeId===ROSES_E3_ID&&typeof p.sceneId==='string'&&/^br2e3_[a-z0-9_]+$/.test(p.sceneId)&&scoreKeys.every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)&&validFlags(p.flags)&&routes.includes(String(p.flags.br2e1_s1_final));
}
/** The continuation is independently signed and server-authoritative. */
export async function rosesSeason2Episode3Request(initData:string,action?:RosesS2Episode3Action,signal?:AbortSignal):Promise<RosesS2Episode3Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root||!initData)throw Error('ROSES_S2_EPISODE3_UNAVAILABLE');
 if(action){
  if(action.kind==='start'&&Object.keys(action).length!==1)throw Error('ROSES_S2_EPISODE3_INVALID_ACTION');
  if(action.kind!=='start'&&(!Number.isSafeInteger(action.revision)||action.revision<0||action.revision>=2147483647||(action.kind==='advance'&&Object.keys(action).length!==2)||(action.kind==='choose'&&(Object.keys(action).length!==3||!/^br2e3_[a-z0-9_]{1,120}$/.test(action.choiceId)))||!['advance','choose'].includes(action.kind)))throw Error('ROSES_S2_EPISODE3_INVALID_ACTION');
 }
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/roses-season2-episode3-continuation',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'ROSES_S2_EPISODE3_UNAVAILABLE');
 const v=await response.json() as RosesS2Episode3Snapshot;
 if(!v||v.episodePreviewFree!==false||typeof v.season2Owned!=='boolean'||!['ready','eligible','blocked'].includes(v.status))throw Error('ROSES_S2_EPISODE3_INVALID');
 if(v.status==='blocked'){
  if(!['SEASON_REQUIRED','SECOND_EPISODE_REQUIRED'].includes(v.reason)||(v.reason==='SEASON_REQUIRED'&&v.season2Owned)||(v.reason==='SECOND_EPISODE_REQUIRED'&&!v.season2Owned))throw Error('ROSES_S2_EPISODE3_INVALID');
 }else if(v.season2Owned!==true)throw Error('ROSES_S2_EPISODE3_INVALID');
 if(v.status==='ready'&&(!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.completed!=='boolean'||!validDto(v.origin)||!validDto(v.current)||v.origin.sceneId!=='br2e3_morning'||Object.entries(v.origin.flags).some(([k,value])=>v.current.flags[k]!==value)))throw Error('ROSES_S2_EPISODE3_INVALID');
 return v;
}
/** Defense in depth: E3 origin must equal the frozen canonical E2 finale. */
export function episode3MatchesPredecessor(origin:ProgressDto,frozenFinale:ProgressDto):boolean{
 return frozenFinale.storyId==='house-of-black-roses'&&frozenFinale.seasonId==='season-2'&&frozenFinale.episodeId==='house-of-black-roses-s2-e2'&&frozenFinale.sceneId==='br2e2_end'&&validDto(origin)&&scoreKeys.every(k=>origin[k]===frozenFinale[k])&&validFlags(frozenFinale.flags)&&Object.keys(origin.flags).length===Object.keys(frozenFinale.flags).length&&Object.entries(frozenFinale.flags).every(([k,v])=>Object.hasOwn(origin.flags,k)&&origin.flags[k]===v);
}
