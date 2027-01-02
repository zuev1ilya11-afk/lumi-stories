import {describe,it,expect,vi} from 'vitest';
import {createHash,createHmac} from 'node:crypto';
import fs from 'node:fs';
import {verifyFinale,transitionS2,terminalS2,type S2Progress} from '../../supabase/functions/_shared/whiteNoiseS2/contract';
import {verifyFrozenE1,initializeE2,verifySnapshot,transition,terminal,GRAPH_SHA,type FrozenE1} from '../../supabase/functions/_shared/whiteNoiseS2E2/contract';
import {handleWnS2E2,createWnS2E2Store,wnS2E2SchemaReady,type E2Record,type E2Deps,type E2Store} from '../../supabase/functions/lumi-api/routes/white-noise-season2-episode2';
import {seasonEntitlement,seasonProductId} from '../../supabase/functions/lumi-api/routes/payments';
import {saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import type {Player,Progress} from '../../supabase/functions/_shared/repository';
import type {StarPaymentStore} from '../../supabase/functions/_shared/payments';
import s1 from '../../supabase/functions/_shared/whiteNoise/contract.json';
import e1 from '../../supabase/functions/_shared/whiteNoiseS2/contract.json';
import e2 from '../../supabase/functions/_shared/whiteNoiseS2E2/contract.json';
const BOT='synthetic:no-real-token',NOW=1800000000;
export function signed(id=42,auth=NOW-1){const p=new URLSearchParams({auth_date:String(auth),start_param:'story_white-noise',user:JSON.stringify({id})});const secret=createHmac('sha256','WebAppData').update(BOT).digest();p.set('hash',createHmac('sha256',secret).update([...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'));return p.toString();}
export const fixture=(seed:number):Progress=>{
 let flags:Record<string,string>={},sceneId='',episodeId='';
 for(const episode of s1.episodes){episodeId=episode.id;sceneId=episode.startSceneId;for(let i=0;i<100;i++){
  const scene=episode.scenes.find(s=>s.id===sceneId) as any;if(!scene)throw Error('fixture scene');if(scene.kind==='terminal')break;
  if(scene.choices?.length){const choices=scene.choices.filter((c:any)=>(c.conditions??[]).every((x:any)=>flags[x.flag]===x.value));const c=choices[seed%choices.length];for(const e of c.effects??[])flags[e.flag]=e.value;sceneId=c.nextSceneId;}
  else sceneId=scene.transitions?.find((t:any)=>(t.conditions??[]).every((x:any)=>flags[x.flag]===x.value))?.nextSceneId??scene.nextSceneId;
 }}return {playerId:'p'+seed,storyId:'white-noise',seasonId:'season-1',episodeId,sceneId,flags,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,updatedAt:'2026-01-01T00:00:00Z'};
};
export function previous(seed=0,picks=[0,0,0]):FrozenE1{
 const v=verifyFinale(fixture(seed));if(v.status!=='eligible')throw Error('invalid fixture S1: '+JSON.stringify(fixture(seed)));const origin=v.origin;let current=origin,revision=0;
 while(!terminalS2(current)){if(revision>100)throw Error('fixture loop');const scene=e1.scenes.find(s=>s.id===current.sceneId)!;const choiceIndex=['wn_s2e1_choice1','wn_s2e1_choice2','wn_s2e1_choice3'].indexOf(scene.id);const c=scene.choices?.[choiceIndex>=0?picks[choiceIndex]:0];const next=transitionS2(current,c?{kind:'choose',choiceId:c.id,revision}:{kind:'advance',revision});if(!next)throw Error('fixture transition '+current.sceneId);current=next;revision++;}
 return {origin,current,revision};
}
export function harness(prior:FrozenE1|null=previous()){
 let allow=true,preview=true,writes=0,source=prior;const rows=new Map<string,E2Record>();const oldOther={memory:{progress:'untouched'},roses:{paid:true},pulse:{price:149}};const snapshot=structuredClone(oldOther);
 const store:E2Store={read:async id=>rows.get(id)??null,start:async(id,p,o)=>{if(!allow||!preview||JSON.stringify(p)!==JSON.stringify(source))return null;if(rows.has(id))return rows.get(id)!;const row={origin:o,current:o,revision:0,previous:p,graphSha:GRAPH_SHA};rows.set(id,row);writes++;return row;},commit:async(id,rev,cur,next)=>{const row=rows.get(id);if(!row||!allow||!preview||rev!==row.revision||JSON.stringify(cur)!==JSON.stringify(row.current)||JSON.stringify(row.previous)!==JSON.stringify(source))return null;const n={...row,current:next,revision:rev+1};rows.set(id,n);writes++;return n;}};
 const deps:E2Deps={enabled:true,botToken:BOT,nowSeconds:NOW,repository:{getOrCreatePlayer:async id=>({id:'player-'+id,telegramUserId:id,season1Owned:false,createdAt:''})},readPrevious:async id=>id==='player-42'?source:null,canAccessS1:async()=>allow,canAccessPremiere:async()=>preview,store};
 const call=async(body?:unknown,id=42,d=deps,sig=signed(id))=>{const r=await handleWnS2E2(new Request('https://synthetic.invalid/white-noise-season2-episode2',{headers:{'X-Telegram-Init-Data':sig},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})}),d);expect(r.headers.get('Cache-Control')).toBe('private, no-store');return {status:r.status,data:await r.json()};};
 return {call,deps,rows,setSource:(x:FrozenE1|null)=>source=x,access:(x:boolean)=>allow=x,premiere:(x:boolean)=>preview=x,get writes(){return writes},assertOther:()=>expect(oldOther).toEqual(snapshot)};
}
