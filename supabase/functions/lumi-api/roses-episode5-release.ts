// Separate rollback switch; an E5 release never enables a purchase or changes E4.
export const ROSES_S2_E5_DEFAULT_ENABLED=false;
export function configuredRosesE5(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_ROSES_S2_E5_ENABLED')??String(ROSES_S2_E5_DEFAULT_ENABLED))==='true';}
// Canonical content is verified, explicit deployment flag remains OFF.
export const ROSES_E5_CANONICAL_CONTENT_READY=true;
export function effectiveRosesE5(configured:boolean,migrationReady:boolean,e4Enabled:boolean,contentReady=ROSES_E5_CANONICAL_CONTENT_READY):boolean{return contentReady&&configured&&migrationReady&&e4Enabled;}
export async function rosesE5SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_roses_s2_e5_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-roses-s2-e5-v2';
 }catch{return false;}
}
