// Separate rollback switch; an E4 release never enables a purchase or changes E2.
export const LAST_ONLINE_S2_E4_DEFAULT_ENABLED=false;
export function configuredLastOnlineE4(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_LAST_ONLINE_S2_E4_ENABLED')??String(LAST_ONLINE_S2_E4_DEFAULT_ENABLED))==='true';}
export function effectiveLastOnlineE4(configured:boolean,migrationReady:boolean,e3Enabled:boolean):boolean{return configured&&migrationReady&&e3Enabled;}
export async function lastOnlineE4SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_last_online_s2_e4_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-last-online-s2-e4-v1';
 }catch{return false;}
}
