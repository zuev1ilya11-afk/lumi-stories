import type {ProgressDto} from './types';
import {LumiApiError} from './types';
export type RosesS2Snapshot={episodePreviewFree:true;season2Owned:false}&({status:'blocked'|'eligible'}|{status:'ready';origin:ProgressDto;current:ProgressDto;revision:number;completed:boolean});
export type RosesS2Action={kind:'start'}|{kind:'advance';revision:number}|{kind:'choose';choiceId:string;revision:number};
export async function rosesSeason2Request(initData:string,action?:RosesS2Action,signal?:AbortSignal):Promise<RosesS2Snapshot>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');if(!root||!initData)throw Error('ROSES_S2_UNAVAILABLE');
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};if(action)headers['Content-Type']='application/json';
 const response=await fetch(root+'/roses-season2-premiere',{method:action?'POST':'GET',headers,cache:'no-store',signal,...(action?{body:JSON.stringify(action)}:{})});
 if(!response.ok)throw new LumiApiError(response.status,'ROSES_S2_UNAVAILABLE');
 const v=await response.json() as RosesS2Snapshot;
 if(!v||v.episodePreviewFree!==true||v.season2Owned!==false||!['ready','eligible','blocked'].includes(v.status))throw Error('ROSES_S2_INVALID');
 if(v.status==='ready'){
  const routes=['adrian','lucian','self','house'];if(!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.completed!=='boolean'||[v.origin,v.current].some(p=>!p||p.storyId!=='house-of-black-roses'||p.seasonId!=='season-2'||p.episodeId!=='house-of-black-roses-s2-e1'||!routes.includes(String(p.flags?.br2e1_s1_final)))||v.origin.flags.br2e1_s1_final!==v.current.flags.br2e1_s1_final)throw Error('ROSES_S2_INVALID');
 }
 return v;
}
