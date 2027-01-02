import {LumiApiError,type ProgressDto} from './types';
import {WHITE_NOISE_S2_ENABLED} from './whiteNoiseSeason2';
import raw from '../content/white-noise/season-2/episode-2.json';
import {parseEpisode} from '../story/schema';
import {getScene,resolveNextScene,getAvailableChoices,applyChoice} from '../story/engine';
const secondChapter=import.meta.env.VITE_LUMI_WN_S2_E2_ENABLED;
export const WHITE_NOISE_S2_E2_ENABLED=WHITE_NOISE_S2_ENABLED && (
  secondChapter==='true' || (secondChapter===undefined && import.meta.env.PROD && import.meta.env.BASE_URL==='/lumi-stories/')
);
export type WnE2Action={kind:'start'}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number};
export type WnE2Snapshot={status:'blocked';reason:'PREVIOUS_REQUIRED'|'ACCESS_REQUIRED'}|{status:'eligible'}|{status:'ready';origin:ProgressDto;current:ProgressDto;revision:number;completed:boolean};
const ep=parseEpisode(raw),scores=['junhoScore','taeyunScore','truthScore','riskScore'] as const;
const newFlags=new Set(['wn_s2_record2','wn_s2_friend2']);
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(a:Record<string,unknown>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&v===b[k]);
const valid=(p:ProgressDto|undefined):p is ProgressDto=>!!p&&p.storyId==='white-noise'&&p.seasonId==='season-2'&&p.episodeId===ep.id&&ep.scenes.some(s=>s.id===p.sceneId)&&scores.every(k=>p[k]===0)&&obj(p.flags)&&Object.values(p.flags).every(v=>typeof v==='string');
export function matchesE1(origin:ProgressDto,previous:ProgressDto){return valid(origin)&&origin.sceneId===ep.startSceneId&&previous.storyId==='white-noise'&&previous.seasonId==='season-2'&&previous.episodeId==='white-noise-s2-e1'&&previous.sceneId==='wn_s2e1_end'&&scores.every(k=>origin[k]===previous[k])&&obj(previous.flags)&&exact(origin.flags,previous.flags);}
export function validateWnE2Snapshot(data:unknown):WnE2Snapshot{
 if(!obj(data)||!['ready','eligible','blocked'].includes(String(data.status)))throw Error('WN_S2E2_INVALID');
 const r=data as WnE2Snapshot;
 if(r.status==='blocked'){if(Object.keys(r).length!==2||!['PREVIOUS_REQUIRED','ACCESS_REQUIRED'].includes(r.reason))throw Error('WN_S2E2_INVALID');return r;}
 if(r.status==='eligible'){if(Object.keys(r).length!==1)throw Error('WN_S2E2_INVALID');return r;}
 if(Object.keys(r).length!==5||!Number.isSafeInteger(r.revision)||r.revision<0||r.revision>=ep.scenes.length||!valid(r.origin)||!valid(r.current)||r.origin.sceneId!==ep.startSceneId||r.completed!==(getScene(ep,r.current.sceneId).kind==='terminal')||Object.keys(r.origin.flags).some(k=>newFlags.has(k))||Object.entries(r.origin.flags).some(([k,v])=>r.current.flags[k]!==v))throw Error('WN_S2E2_INVALID');
 // Reprove the exact local graph path; server remains authoritative for inherited entitlement.
 const target=r;let visits=0;
 function walk(id:string,flags:Record<string,string>,depth:number,seen:Set<string>):boolean{
  if(++visits>2000||seen.has(id)||Object.entries(flags).some(([k,v])=>target.current.flags[k]!==v))return false;
  if(depth===target.revision)return id===target.current.sceneId&&exact(flags,target.current.flags);
  const sc=getScene(ep,id),state={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags};if(sc.kind==='terminal')return false;
  const path=new Set(seen).add(id);
  if(sc.choices?.length)return getAvailableChoices(sc,state).some(c=>{const next=applyChoice(state,c);return walk(c.nextSceneId,next.flags as Record<string,string>,depth+1,path);});
  const next=resolveNextScene(sc,state);return !!next&&walk(next,flags,depth+1,path);
 }
 if(!walk(ep.startSceneId,r.origin.flags as Record<string,string>,0,new Set()))throw Error('WN_S2E2_INVALID');return r;
}
export async function whiteNoiseSeason2Episode2Request(initData:string,action?:WnE2Action,signal?:AbortSignal):Promise<WnE2Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');if(!WHITE_NOISE_S2_E2_ENABLED||!root||!initData)throw Error('WN_S2E2_UNAVAILABLE');
 if(action&&(action.kind==='start'?Object.keys(action).length!==1:!Number.isSafeInteger(action.revision)||action.revision<0||action.revision>=2147483647||action.kind==='advance'&&Object.keys(action).length!==2||action.kind==='choose'&&(Object.keys(action).length!==3||!/^wn_s2e2_q[45]_[a-z]{1,32}$/.test(action.choiceId))||!['advance','choose'].includes(action.kind)))throw Error('WN_S2E2_INVALID_ACTION');
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/white-noise-season2-episode2',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'WN_S2E2_UNAVAILABLE');return validateWnE2Snapshot(await response.json());
}
