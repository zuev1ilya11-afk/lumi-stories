import {jsonResponse} from '../../_shared/http.ts';
import {verifyTelegramInitData} from '../../_shared/telegram.ts';

const STORY_IDS = new Set(['last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise']);
export type NoticeLanguage='ru'|'en'|'ko'|'de';
const LANGUAGES=new Set(['ru','en','ko','de']);
export interface ChapterSubscriptionStore {
  get(telegramId:number,story:string):Promise<boolean>;
  set(telegramId:number,story:string,subscribed:boolean,language:NoticeLanguage):Promise<boolean>;
}
const reply=(payload:unknown,status=200)=>{
  const response=jsonResponse(payload,status);
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
export async function handleChapterSubscription(request:Request,deps:{botToken:string;nowSeconds:number;store:ChapterSubscriptionStore}):Promise<Response>{
  if(request.method!=='GET'&&request.method!=='PUT')return reply({error:'METHOD_NOT_ALLOWED'},405);
  let id:number;
  try{id=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}
  catch{return reply({error:'UNAUTHORIZED'},401);}
  const url=new URL(request.url);
  const story=url.searchParams.get('storyId')??'';
  if(!STORY_IDS.has(story)||url.searchParams.getAll('storyId').length!==1)return reply({error:'INVALID_STORY'},400);
  let update:{subscribed:boolean;language:NoticeLanguage}|undefined;
  if(request.method==='PUT'){
    try{
      const data=await request.json();
      if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||typeof data.subscribed!=='boolean'||!LANGUAGES.has(data.language))return reply({error:'INVALID_PREFERENCE'},400);
      update={subscribed:data.subscribed,language:data.language};
    }catch{return reply({error:'INVALID_PREFERENCE'},400);}
  }
  try{
    const subscribed=update ? await deps.store.set(id,story,update.subscribed,update.language) : await deps.store.get(id,story);
    return reply({subscribed});
  }catch{return reply({error:'SUBSCRIPTION_UNAVAILABLE'},503);}
}
export function createChapterSubscriptionStore(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):ChapterSubscriptionStore{
  const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/';
  const headers={apikey:secretKey,'Content-Type':'application/json'};
  return {
    async get(telegramId,story){
      const params=new URLSearchParams({select:'story_id',telegram_user_id:'eq.'+telegramId,story_id:'eq.'+story,limit:'1'});
      const res=await fetcher(root+'lumi_chapter_subscriptions?'+params,{headers,cache:'no-store'});
      if(!res.ok)throw Error('SUBSCRIPTION_UNAVAILABLE');
      const rows=await res.json();
      if(!Array.isArray(rows)||rows.length>1)throw Error('SUBSCRIPTION_UNAVAILABLE');
      return rows.length===1;
    },
    async set(telegramId,story,subscribed,language){
      const res=await fetcher(root+'rpc/lumi_set_chapter_subscription',{method:'POST',headers,body:JSON.stringify({p_telegram_id:telegramId,p_story:story,p_subscribed:subscribed,p_language:language})});
      if(!res.ok)throw Error('SUBSCRIPTION_UNAVAILABLE');
      const result=await res.json();
      if(typeof result!=='boolean')throw Error('SUBSCRIPTION_UNAVAILABLE');
      return result;
    },
  };
}
