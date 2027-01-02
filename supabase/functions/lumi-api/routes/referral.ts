import { corsHeaders, jsonResponse } from '../../_shared/http.ts';
import { verifyTelegramInitData } from '../../_shared/telegram.ts';

const TARGET=/^(last-online|house-of-black-roses)$/;
const START=/^ref_(last-online|house-of-black-roses)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export type ReferralStart={storyId:string;token:string};
export type ReferralOffer={status:'available'|'rewarded'|'closed'|'ineligible';remaining?:number;token?:string;rewardStoryId?:string};
export type ReferralBinder=(id:number,ref:ReferralStart)=>Promise<void>;
export function parseReferralStart(initData:string):ReferralStart|null {
  const match=START.exec(new URLSearchParams(initData).get('start_param')??'');
  return match && TARGET.test(match[1]) ? {storyId:match[1],token:match[2].toLowerCase()} : null;
}

export function createReferralStore(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch){
  const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/';
  const headers={apikey:secretKey,'Content-Type':'application/json'};
  async function rpc(name:string,body:Record<string,unknown>){
    const res=await fetcher(root+'rpc/'+name,{method:'POST',headers,body:JSON.stringify(body)});
    if(!res.ok)throw new Error('REFERRAL_UNAVAILABLE');
    return res;
  }
  return {
    async bind(id:number,ref:ReferralStart):Promise<void>{
      await rpc('lumi_first_ten_bind',{p_telegram_id:id,p_token:ref.token,p_story:ref.storyId});
    },
    async offer(id:number,story:string):Promise<ReferralOffer>{
      const result=await (await rpc('lumi_first_ten_offer',{p_telegram_id:id,p_story:story})).json();
      if(!['available','rewarded','closed','ineligible'].includes(result?.status))throw new Error('REFERRAL_UNAVAILABLE');
      return result;
    },
    async hasReward(playerId:string,storyId:string):Promise<boolean>{
      if(!TARGET.test(storyId))return false;
      const params=new URLSearchParams({select:'reward_story_id',player_id:'eq.'+playerId,reward_story_id:'eq.'+storyId,limit:'1'});
      const res=await fetcher(root+'lumi_first_ten_rewards?'+params,{headers});
      if(!res.ok)throw new Error('REFERRAL_ACCESS_UNAVAILABLE');
      const rows=await res.json();
      if(!Array.isArray(rows))throw new Error('REFERRAL_ACCESS_UNAVAILABLE');
      return rows.length===1&&rows[0]?.reward_story_id===storyId;
    }
  };
}
export async function handleReferralOffer(request:Request,deps:{
  botToken:string;nowSeconds:number;offer:(id:number,story:string)=>Promise<ReferralOffer>;
}):Promise<Response>{
  if(request.method!=='POST')return jsonResponse({error:'METHOD_NOT_ALLOWED'},405);
  let id:number;
  try{id=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}
  catch{return jsonResponse({error:'UNAUTHORIZED'},401);}
  let storyId:unknown;
  try{const body=await request.json();storyId=body?.storyId;if(!body||Object.keys(body).some(k=>k!=='storyId'))throw new Error();}
  catch{return jsonResponse({error:'INVALID_REFERRAL'},400);}
  if(typeof storyId!=='string'||!TARGET.test(storyId))return jsonResponse({error:'INVALID_REFERRAL'},400);
  try{
    const response=await deps.offer(id,storyId);
    return new Response(JSON.stringify(response),{headers:{...corsHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }catch{return jsonResponse({error:'REFERRAL_UNAVAILABLE'},503);}
}
