import {describe,it,expect} from 'vitest';
import {webcrypto} from 'node:crypto';
import {handleChapterSubscription,createChapterSubscriptionStore,type ChapterSubscriptionStore} from '../../supabase/functions/lumi-api/routes/chapter-subscriptions';
const now=1800000000, token='test:synthetic';
async function signed(id:number){
 const params=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id})});
 const sign=async(key:Uint8Array,msg:string)=>new Uint8Array(await webcrypto.subtle.sign('HMAC',await webcrypto.subtle.importKey('raw',new Uint8Array(key).buffer,{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(msg)));
 const secret=await sign(new TextEncoder().encode('WebAppData'),token);
 params.set('hash',Array.from(await sign(secret,Array.from(params).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')),b=>b.toString(16).padStart(2,'0')).join(''));return params.toString();
}
describe('signed chapter subscription API',()=>{
 it('rejects forged IDs, reads only own story, and handles duplicate subscribe/unsubscribe and retry',async()=>{
   const entries=new Set<string>();let mutations=0,fail=false;
   const store:ChapterSubscriptionStore={async get(id,story){return entries.has(id+':'+story)},async set(id,story,subscribed){mutations++;if(fail)throw Error('offline');const k=id+':'+story;subscribed?entries.add(k):entries.delete(k);return subscribed}};
   async function req(id:number,method:'GET'|'PUT',body:unknown,story='memory-for-two',forged=false){
    return handleChapterSubscription(new Request('https://test/chapter-subscription?storyId='+story,{method,headers:{'X-Telegram-Init-Data':forged?'bad':await signed(id),'Content-Type':'application/json'},...(method==='PUT'?{body:JSON.stringify(body)}:{})}),{botToken:token,nowSeconds:now,store});
   }
   expect((await req(1,'PUT',{subscribed:true,language:'ru'},'memory-for-two',true)).status).toBe(401);expect(mutations).toBe(0);
   expect((await req(1,'PUT',{subscribed:true,language:'ru',telegramId:2})).status).toBe(400);
   expect((await req(1,'GET',null,'not-a-story')).status).toBe(400);
   expect(await (await req(1,'GET',null)).json()).toEqual({subscribed:false});
   for(const language of ['ru','en','ko','de'])expect(await (await req(1,'PUT',{subscribed:true,language})).json()).toEqual({subscribed:true});
   expect(entries.size).toBe(1);
   expect(await (await req(2,'GET',null)).json()).toEqual({subscribed:false});
   expect(await (await req(1,'GET',null,'midnight-pulse')).json()).toEqual({subscribed:false});
   fail=true;expect((await req(1,'PUT',{subscribed:false,language:'ru'})).status).toBe(503);
   fail=false;for(let i=0;i<2;i++)expect(await (await req(1,'PUT',{subscribed:false,language:'ru'})).json()).toEqual({subscribed:false});
   expect(entries.size).toBe(0);
 });
 it('only uses a scoped select and service-only mutation RPC',async()=>{
   const calls:{url:string,options:RequestInit|undefined}[]=[];
   const fetcher=(async(url:string,options?:RequestInit)=>{calls.push({url,options});return new Response(url.includes('/rpc/')?'true':'[{"story_id":"memory-for-two"}]')}) as typeof fetch;
   const store=createChapterSubscriptionStore('https://db.test','secret',fetcher);
   expect(await store.get(15,'memory-for-two')).toBe(true);
   expect(new URL(calls[0].url).searchParams.get('telegram_user_id')).toBe('eq.15');
   expect(new URL(calls[0].url).searchParams.get('story_id')).toBe('eq.memory-for-two');
   expect(await store.set(15,'memory-for-two',true,'ko')).toBe(true);
   expect(JSON.parse(String(calls[1].options?.body))).toEqual({p_telegram_id:15,p_story:'memory-for-two',p_subscribed:true,p_language:'ko'});
 });
});
