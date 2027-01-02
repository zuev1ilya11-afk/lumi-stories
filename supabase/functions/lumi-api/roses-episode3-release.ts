// Separate rollback switch; an E3 release never enables a purchase or changes E2.
export function configuredRosesE3(readEnv:(name:string)=>string|undefined):boolean{return readEnv('LUMI_ROSES_S2_E3_ENABLED')==='true';}
export function effectiveRosesE3(configured:boolean,migrationReady:boolean,e2Enabled:boolean):boolean{return configured&&migrationReady&&e2Enabled;}
export async function rosesE3SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_roses_s2_e3_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-roses-s2-e3-v1';
 }catch{return false;}
}
