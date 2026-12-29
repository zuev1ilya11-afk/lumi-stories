import type {ProgressDto} from './types';
import {LumiApiError} from './types';
export type S2Ending='junho'|'taeyun'|'self';
type Access={episodePreviewFree:true;season2Owned:false};
export type S2Snapshot=Access&({status:'blocked'|'eligible'}|{status:'confirm';ending:S2Ending}|{status:'ready';origin:ProgressDto;current:ProgressDto;revision:number;completed:boolean});
export type S2Action={kind:'start';legacyEnding?:S2Ending}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number};
export async function season2Request(initData:string,action?:S2Action,signal?:AbortSignal):Promise<S2Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root||!initData)throw Error('S2_UNAVAILABLE');
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};
 if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/season2-premiere',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'S2_UNAVAILABLE');
 const data=await response.json() as S2Snapshot;
 if(!data||data.episodePreviewFree!==true||data.season2Owned!==false||!['ready','eligible','confirm','blocked'].includes(data.status))throw Error('S2_INVALID');
 if(data.status==='ready'){
  if(!Number.isSafeInteger(data.revision)||data.revision<0||typeof data.completed!=='boolean'||[data.origin,data.current].some(p=>!p||p.storyId!=='last-online'||p.seasonId!=='season-2'||p.episodeId!=='last-online-s2-e1'))throw Error('S2_INVALID');
 }
 if(data.status==='confirm'&&!['junho','taeyun','self'].includes(data.ending))throw Error('S2_INVALID');
 return data;
}
