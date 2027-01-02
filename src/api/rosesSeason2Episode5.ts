import { LumiApiError, type ProgressDto } from './types';
type Access = { episodePreviewFree: false; season2Owned: boolean };
export type RosesS2Episode5Snapshot = Access & (
 | { status: 'blocked'; reason: 'SEASON_REQUIRED' | 'FOURTH_EPISODE_REQUIRED' }
 | { status: 'eligible'; season2Owned: true }
 | { status: 'ready'; season2Owned: true; origin: ProgressDto; current: ProgressDto; revision: number; completed: boolean });
export type RosesS2Episode5Action =
 | {kind:'start'} | {kind:'advance';revision:number} | {kind:'choose';choiceId:string;revision:number};
export const ROSES_E5_ID='house-of-black-roses-s2-e5';
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const routes=['adrian','lucian','self','house'];
const newFlags:Record<string,readonly string[]>={br2e5_witness_plan:['inside','outside'],br2e5_resolution:['release','seal','current','power'],br2e5_relationship_end:['adrian','lucian','pause']};
function validFlags(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));
}
function validDto(p:ProgressDto|undefined):p is ProgressDto{
 return !!p&&p.storyId==='house-of-black-roses'&&p.seasonId==='season-2'&&p.episodeId===ROSES_E5_ID&&typeof p.sceneId==='string'&&/^br2e5_[a-z0-9_]+$/.test(p.sceneId)&&scoreKeys.every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)&&validFlags(p.flags)&&routes.includes(String(p.flags.br2e1_s1_final));
}
/** The continuation is independently signed and server-authoritative. */
export async function rosesSeason2Episode5Request(initData:string,action?:RosesS2Episode5Action,signal?:AbortSignal):Promise<RosesS2Episode5Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root||!initData)throw Error('ROSES_S2_EPISODE5_UNAVAILABLE');
 if(action){
  if(action.kind==='start'&&Object.keys(action).length!==1)throw Error('ROSES_S2_EPISODE5_INVALID_ACTION');
  if(action.kind!=='start'&&(!Number.isSafeInteger(action.revision)||action.revision<0||action.revision>=2147483647||(action.kind==='advance'&&Object.keys(action).length!==2)||(action.kind==='choose'&&(Object.keys(action).length!==3||!/^br2e5_[a-z0-9_]{1,120}$/.test(action.choiceId)))||!['advance','choose'].includes(action.kind)))throw Error('ROSES_S2_EPISODE5_INVALID_ACTION');
 }
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/roses-season2-episode5-continuation',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'ROSES_S2_EPISODE5_UNAVAILABLE');
 const v=await response.json() as RosesS2Episode5Snapshot;
 if(!v||v.episodePreviewFree!==false||typeof v.season2Owned!=='boolean'||!['ready','eligible','blocked'].includes(v.status))throw Error('ROSES_S2_EPISODE5_INVALID');
 if(v.status==='blocked'){
  if(!['SEASON_REQUIRED','FOURTH_EPISODE_REQUIRED'].includes(v.reason)||(v.reason==='SEASON_REQUIRED'&&v.season2Owned)||(v.reason==='FOURTH_EPISODE_REQUIRED'&&!v.season2Owned))throw Error('ROSES_S2_EPISODE5_INVALID');
 }else if(v.season2Owned!==true)throw Error('ROSES_S2_EPISODE5_INVALID');
 if(v.status==='ready'&&(!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>=2147483647||typeof v.completed!=='boolean'||!validDto(v.origin)||!validDto(v.current)||v.origin.sceneId!=='br2e5_start'||scoreKeys.some(k=>v.origin[k]!==v.current[k])||Object.keys(v.origin.flags).some(k=>k.startsWith('br2e5_'))||Object.entries(v.origin.flags).some(([k,value])=>!Object.hasOwn(v.current.flags,k)||v.current.flags[k]!==value)||Object.entries(v.current.flags).some(([k,value])=>!Object.hasOwn(v.origin.flags,k)&&(!Object.hasOwn(newFlags,k)||typeof value!=='string'||!newFlags[k].includes(value)))))throw Error('ROSES_S2_EPISODE5_INVALID');
 if(v.status==='ready'&&((v.current.sceneId==='br2e5_end_power'&&v.current.flags.br2e5_resolution!=='power')||(v.current.flags.br2e5_resolution==='power'&&(v.current.sceneId==='br2e5_end'||Object.hasOwn(v.current.flags,'br2e5_relationship_end')))))throw Error('ROSES_S2_EPISODE5_INVALID');
 return v;
}
/** Defense in depth: E5 origin must equal the frozen canonical E4 finale. */
export function episode5MatchesPredecessor(origin:ProgressDto,frozenFinale:ProgressDto):boolean{
 return frozenFinale.storyId==='house-of-black-roses'&&frozenFinale.seasonId==='season-2'&&frozenFinale.episodeId==='house-of-black-roses-s2-e4'&&frozenFinale.sceneId==='br2e4_end'&&validDto(origin)&&origin.sceneId==='br2e5_start'&&scoreKeys.every(k=>origin[k]===frozenFinale[k])&&validFlags(frozenFinale.flags)&&Object.keys(origin.flags).length===Object.keys(frozenFinale.flags).length&&Object.entries(frozenFinale.flags).every(([k,v])=>Object.hasOwn(origin.flags,k)&&origin.flags[k]===v);
}
