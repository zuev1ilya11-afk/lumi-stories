import { corsHeaders,jsonResponse } from '../../_shared/http.ts';
import { verifyTelegramInitData } from '../../_shared/telegram.ts';

import {SEASON_PRICE_CATALOG,saleReady} from '../season-pricing-catalog.ts';

export type SeasonPriceRow={storyId:string;seasonId:string;priceStars:number|null;version:number};
export type SeasonPriceStore={
 list():Promise<SeasonPriceRow[]>;
 readPrice(storyId:string,seasonId:string):Promise<number|null>;
 hasLegacyPilotEpisodeAccess?(playerId:string,storyId:string):Promise<boolean>;
 update(storyId:string,seasonId:string,priceStars:number,version:number,actor:number):Promise<SeasonPriceRow|null>;
};
export function validSeasonPrice(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=10000;}

function toPublicRow(row:SeasonPriceRow,enabled:(story:string,season:string)=>boolean=()=>true){
 const target=SEASON_PRICE_CATALOG.find(x=>x.storyId===row.storyId&&x.seasonId===row.seasonId);
 if(!target||!Number.isSafeInteger(row.version)||row.version<1||(row.priceStars!==null&&!validSeasonPrice(row.priceStars)))throw new Error('INVALID_PRICE_DATA');
 return {...row,publishedEpisodes:target.publishedEpisodes,totalEpisodes:target.totalEpisodes,saleReady:saleReady(row.storyId,row.seasonId)&&enabled(row.storyId,row.seasonId)&&row.priceStars!==null};
}
function reply(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{...corsHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});}
export async function handleAdminPrices(request:Request,deps:{botToken:string;nowSeconds:number;authorize(id:number):Promise<boolean>;store:SeasonPriceStore;releaseEnabled?(story:string,season:string):boolean}):Promise<Response>{
 if(request.method!=='GET'&&request.method!=='PUT')return jsonResponse({error:'METHOD_NOT_ALLOWED'},405);
 let id:number;
 try{id=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',deps.botToken,deps.nowSeconds)).id;}catch{return jsonResponse({error:'UNAUTHORIZED'},401);}
 try{if(!await deps.authorize(id))return jsonResponse({error:'FORBIDDEN'},403);}catch{return jsonResponse({error:'FORBIDDEN'},403);}
 if(request.method==='GET'){
  try{
   const rows=await deps.store.list();
   // Edge is deployed before the additive migration so existing pricing stays
   // available. Only this one new disabled season may be absent temporarily.
   const optionalUntilMigrated=(row:{storyId:string;seasonId:string})=>(row.storyId==='house-of-black-roses'&&row.seasonId==='season-2')||(row.storyId==='white-noise'&&row.seasonId==='season-1');
   const targets=SEASON_PRICE_CATALOG.filter(row=>!optionalUntilMigrated(row)||rows.some(r=>r.storyId===row.storyId&&r.seasonId===row.seasonId));
   if(rows.length!==targets.length)throw new Error('MISSING_PRICE_ROWS');
   const seasons=targets.map(target=>{const matches=rows.filter(r=>r.storyId===target.storyId&&r.seasonId===target.seasonId);if(matches.length!==1)throw new Error('MISSING_PRICE_ROW');return toPublicRow(matches[0],deps.releaseEnabled);});
   return reply({seasons});
  }catch{return reply({error:'PRICES_UNAVAILABLE'},503);}
 }
 let raw:unknown;try{raw=await request.json();}catch{return reply({error:'INVALID_PRICE'},400);}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({error:'INVALID_PRICE'},400);
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['storyId','seasonId','priceStars','version'].includes(k))||
   typeof v.storyId!=='string'||typeof v.seasonId!=='string'||
   !SEASON_PRICE_CATALOG.some(x=>x.storyId===v.storyId&&x.seasonId===v.seasonId)||
   !validSeasonPrice(v.priceStars)||typeof v.version!=='number'||!Number.isSafeInteger(v.version)||v.version<1)return reply({error:'INVALID_PRICE'},400);
 try{
  const updated=await deps.store.update(v.storyId,v.seasonId,v.priceStars,v.version,id);
  if(!updated)return reply({error:'PRICE_CONFLICT'},409);
  return reply({season:toPublicRow(updated,deps.releaseEnabled)});
 }catch{return reply({error:'PRICES_UNAVAILABLE'},503);}
}

type PriceDatabaseRow={story_id:string;season_id:string;price_stars:number|null;version:number};
function decode(row:PriceDatabaseRow):SeasonPriceRow{
 const result={storyId:row.story_id,seasonId:row.season_id,priceStars:row.price_stars,version:row.version};
 toPublicRow(result);return result;
}
export function createSeasonPriceStore(supabaseUrl:string,secretKey:string,fetcher:typeof fetch=fetch):SeasonPriceStore{
 const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/';
 const headers={apikey:secretKey,'Content-Type':'application/json'};
 async function rows(response:Response):Promise<SeasonPriceRow[]>{
  if(!response.ok)throw new Error('PRICES_UNAVAILABLE');
  const data=await response.json();if(!Array.isArray(data))throw new Error('INVALID_PRICES');
  return data.map(decode);
 }
 const select='story_id,season_id,price_stars,version';
 return {
  list:async()=>rows(await fetcher(root+'lumi_season_prices?select='+select,{headers,cache:'no-store'})),
  async readPrice(storyId,seasonId){
   const qs=new URLSearchParams({select,story_id:'eq.'+storyId,season_id:'eq.'+seasonId,limit:'2'});
   const data=await rows(await fetcher(root+'lumi_season_prices?'+qs,{headers,cache:'no-store'}));
   if(data.length!==1)throw new Error('SEASON_PRICE_UNAVAILABLE');
   return data[0].priceStars;
  },
  async hasLegacyPilotEpisodeAccess(playerId,storyId){
   const qs=new URLSearchParams({select:'story_id',player_id:'eq.'+playerId,story_id:'eq.'+storyId,limit:'1'});
   const response=await fetcher(root+'lumi_pilot_legacy_access?'+qs,{headers,cache:'no-store'});
   if(!response.ok)throw new Error('LEGACY_ACCESS_UNAVAILABLE');const data=await response.json();
   if(!Array.isArray(data))throw new Error('LEGACY_ACCESS_UNAVAILABLE');
   return data.length===1&&data[0]?.story_id===storyId;
  },
  async update(storyId,seasonId,priceStars,version,actor){
   const data=await rows(await fetcher(root+'rpc/set_lumi_season_price',{method:'POST',headers,body:JSON.stringify({p_story_id:storyId,p_season_id:seasonId,p_price_stars:priceStars,p_expected_version:version,p_actor:actor})}));
   if(data.length>1)throw new Error('INVALID_PRICE_UPDATE');
   return data[0]??null;
  }
 };
}
