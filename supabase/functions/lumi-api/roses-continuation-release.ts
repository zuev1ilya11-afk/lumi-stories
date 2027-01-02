// Independent Roses gate, defaults OFF. Existing WN and Memory release controls remain separate.
export const ROSES_S2_E2_DEFAULT_ENABLED=false;
export function configuredRosesE2(readEnv:(name:string)=>string|undefined):boolean{
 return (readEnv('LUMI_ROSES_S2_CONTINUATION_ENABLED')??String(ROSES_S2_E2_DEFAULT_ENABLED))==='true';
}
export async function rosesE2SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_roses_s2_e2_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-roses-s2-e2-v1';
 }catch{return false;}
}
