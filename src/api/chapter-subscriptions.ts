import type { Language } from '../i18n/language';
export type ChapterPreference = {subscribed:boolean};
export async function chapterPreference(
 initData:string, storyId:string, update?:{subscribed:boolean;language:Language}, signal?:AbortSignal,
):Promise<ChapterPreference>{
 const root=(import.meta.env.VITE_LUMI_API_URL??'').replace(/\/$/,'');
 if(!root || !initData)throw Error('SUBSCRIPTION_UNAVAILABLE');
 const headers:Record<string,string>={'X-Telegram-Init-Data':initData};
 if(update)headers['Content-Type']='application/json';
 const response=await fetch(root+'/chapter-subscription?'+new URLSearchParams({storyId}),{
   method:update?'PUT':'GET',headers,cache:'no-store',signal,...(update?{body:JSON.stringify(update)}:{})
 });
 if(!response.ok)throw Error('SUBSCRIPTION_UNAVAILABLE');
 const data=await response.json();
 if(typeof data?.subscribed!=='boolean')throw Error('SUBSCRIPTION_UNAVAILABLE');
 return {subscribed:data.subscribed};
}
