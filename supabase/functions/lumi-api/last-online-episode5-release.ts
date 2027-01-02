// Separate rollback switch; an E5 release never enables a purchase or changes E2.
export const LAST_ONLINE_S2_E5_DEFAULT_ENABLED=false;
export function configuredLastOnlineE5(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_LAST_ONLINE_S2_E5_ENABLED')??String(LAST_ONLINE_S2_E5_DEFAULT_ENABLED))==='true';}
export function effectiveLastOnlineE5(configured:boolean,migrationReady:boolean,e4Enabled:boolean):boolean{return configured&&migrationReady&&e4Enabled;}
export async function lastOnlineE5SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_last_online_s2_e5_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-last-online-s2-e5-v1';
 }catch{return false;}
}
