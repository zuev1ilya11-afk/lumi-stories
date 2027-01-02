// Separate rollback switch; an E4 release never enables a purchase or changes E3.
export const ROSES_S2_E4_DEFAULT_ENABLED=false;
export function configuredRosesE4(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_ROSES_S2_E4_ENABLED')??String(ROSES_S2_E4_DEFAULT_ENABLED))==='true';}
// Canonical E4 source/art/locale verified; explicit deployment flag defaults OFF.
export const ROSES_E4_CANONICAL_CONTENT_READY=true;
export function effectiveRosesE4(configured:boolean,migrationReady:boolean,e3Enabled:boolean,contentReady=ROSES_E4_CANONICAL_CONTENT_READY):boolean{return contentReady&&configured&&migrationReady&&e3Enabled;}
export async function rosesE4SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_roses_s2_e4_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-roses-s2-e4-v1';
 }catch{return false;}
}
