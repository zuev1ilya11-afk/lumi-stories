// Stage false. Enable only after migration readiness and exact frontend live.
// Explicit env false overrides a true default. No Roses release controls here.
export const WHITE_NOISE_E2_DEFAULT_ENABLED=false;
export function configuredContinuations(readEnv:(name:string)=>string|undefined){
 return {whiteNoiseS1E2:(readEnv('LUMI_WHITE_NOISE_E2_ENABLED')??String(WHITE_NOISE_E2_DEFAULT_ENABLED))==='true'};
}
export async function continuationSchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_continuation_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});
  return response.ok&&(await response.json())==='lumi-wn-paid-continuation-v2';
 }catch{return false;}
}
export function effectiveContinuations(configured:ReturnType<typeof configuredContinuations>,migrationReady:boolean){
 return {whiteNoiseS1E2:configured.whiteNoiseS1E2&&migrationReady};
}
