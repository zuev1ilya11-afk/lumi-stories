// Separate rollback switch; an E3 release never enables a purchase or changes E2.
export const LAST_ONLINE_S2_E3_DEFAULT_ENABLED=false;
export function configuredLastOnlineE3(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_LAST_ONLINE_S2_E3_ENABLED')??String(LAST_ONLINE_S2_E3_DEFAULT_ENABLED))==='true';}
export function effectiveLastOnlineE3(configured:boolean,migrationReady:boolean,e2Enabled:boolean):boolean{return configured&&migrationReady&&e2Enabled;}
export async function lastOnlineE3SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_last_online_s2_e3_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-last-online-s2-e3-v2';
 }catch{return false;}
}
