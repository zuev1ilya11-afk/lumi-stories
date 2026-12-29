// WN is already active. Preserve the staged, separate Memory E3 release gate.
// Explicit env false overrides a true default. No Roses release controls here.
export const WHITE_NOISE_E2_DEFAULT_ENABLED=true;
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

// Stage API first. The exact approved frontend must be live before activation.
export const MEMORY_E3_DEFAULT_ENABLED=false;
export function memoryE3ReleaseEnabled(readEnv:(name:string)=>string|undefined):boolean{
 return (readEnv('LUMI_MEMORY_E3_ENABLED')??String(MEMORY_E3_DEFAULT_ENABLED))==='true';
}
