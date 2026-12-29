// Independent of WN and every other release. Staged false until exact web is live.
export const LAST_ONLINE_S2_E2_DEFAULT_ENABLED=false;
export function configuredLastOnlineContinuation(readEnv:(name:string)=>string|undefined):boolean{
 return (readEnv('LUMI_LAST_ONLINE_S2_E2_ENABLED')??String(LAST_ONLINE_S2_E2_DEFAULT_ENABLED))==='true';
}
export async function lastOnlineContinuationSchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_last_online_s2_e2_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-last-online-s2-e2-v1';
 }catch{return false;}
}
export const effectiveLastOnlineContinuation=(configured:boolean,migrationReady:boolean)=>configured&&migrationReady;
