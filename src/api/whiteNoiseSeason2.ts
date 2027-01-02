import {LumiApiError,type ProgressDto} from './types';
import raw from '../content/white-noise/season-2/episode-1.json';
export type WnS2Snapshot={status:'blocked';reason:'FINALE_REQUIRED'|'ACCESS_REQUIRED'}|{status:'eligible'}|{status:'ready';origin:ProgressDto;current:ProgressDto;revision:number;completed:boolean};
export type WnS2Action={kind:'start'}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number};
const premiere = import.meta.env.VITE_LUMI_WN_S2_PREMIERE_ENABLED;
// The same reviewed production build is used for preview and Pages.
// Dev builds opt in explicitly; an explicit false always disables the UI.
export const WHITE_NOISE_S2_ENABLED=premiere==='true'||(premiere===undefined&&import.meta.env.PROD&&import.meta.env.BASE_URL==='/lumi-stories/');
const s1Keys=[...Array.from({length:22},(_,i)=>'wn_c'+(i+1)),'wn_relationship_final'];
const scoreKeys=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const scenes=new Map(raw.scenes.map(s=>[s.id,s.kind]));
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const valid=(p:ProgressDto|undefined):p is ProgressDto=>!!p&&p.storyId==='white-noise'&&p.seasonId==='season-2'&&p.episodeId===raw.id&&scenes.has(p.sceneId)&&scoreKeys.every(k=>p[k]===0)&&obj(p.flags)&&Object.values(p.flags).every(v=>typeof v==='string')&&['leave','stay','return'].includes(String(p.flags.wn_relationship_final));
export function validateWnS2Snapshot(data:unknown):WnS2Snapshot{
 if(!obj(data)||!['ready','eligible','blocked'].includes(String(data.status)))throw Error('WN_S2_INVALID');
 const v=data as WnS2Snapshot;
 if(v.status==='blocked'){if(!['FINALE_REQUIRED','ACCESS_REQUIRED'].includes(v.reason))throw Error('WN_S2_INVALID');return v}
 if(v.status==='eligible')return v;
 if(!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.completed!=='boolean'||!valid(v.origin)||!valid(v.current)||v.origin.sceneId!==raw.startSceneId||v.completed!==(scenes.get(v.current.sceneId)==='terminal')||Object.keys(v.origin.flags).some(k=>!s1Keys.includes(k))||s1Keys.some(k=>Object.hasOwn(v.origin.flags,k)!==Object.hasOwn(v.current.flags,k)||v.origin.flags[k]!==v.current.flags[k])||Object.keys(v.current.flags).some(k=>!s1Keys.includes(k)&&!k.startsWith('wn_s2_')))throw Error('WN_S2_INVALID');
 return v
}
export async function whiteNoiseSeason2Request(initData:string,action?:WnS2Action,signal?:AbortSignal):Promise<WnS2Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!WHITE_NOISE_S2_ENABLED||!root||!initData)throw Error('WN_S2_UNAVAILABLE');
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/white-noise-season2-premiere',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'WN_S2_UNAVAILABLE');
 return validateWnS2Snapshot(await response.json());
}
