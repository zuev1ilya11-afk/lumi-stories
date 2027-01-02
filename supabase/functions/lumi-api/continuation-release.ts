// Previously verified WN E2/E3, Memory E3 and Pulse E3 remain active in successor releases.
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

// Preserve the previously activated Memory E3 default in the successor.
export const MEMORY_E3_DEFAULT_ENABLED=true;
export function memoryE3ReleaseEnabled(readEnv:(name:string)=>string|undefined):boolean{
 return (readEnv('LUMI_MEMORY_E3_ENABLED')??String(MEMORY_E3_DEFAULT_ENABLED))==='true';
}

// Preserve previously released Pulse E3.
export const PULSE_E3_DEFAULT_ENABLED=true;
export function pulseE3ReleaseEnabled(readEnv:(name:string)=>string|undefined):boolean{
 return (readEnv('LUMI_PULSE_E3_ENABLED')??String(PULSE_E3_DEFAULT_ENABLED))==='true';
}

// Separate E3 gate: E2 remains active and its existing readiness marker is unchanged.
export const WHITE_NOISE_E3_DEFAULT_ENABLED=true;
export function whiteNoiseE3Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_WHITE_NOISE_E3_ENABLED')??String(WHITE_NOISE_E3_DEFAULT_ENABLED))==='true';}
export function whiteNoiseE3Effective(configured:boolean,schemaReady:boolean,whiteNoiseE2Enabled:boolean):boolean{return configured&&schemaReady&&whiteNoiseE2Enabled;}
export async function whiteNoiseE3SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_e3_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-wn-e3-canonical-v1';}catch{return false;}
}

// New WN E4 gate remains OFF in stage; only explicit activation can enable it.
export const WHITE_NOISE_E4_DEFAULT_ENABLED=false;
export function whiteNoiseE4Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_WHITE_NOISE_E4_ENABLED')??String(WHITE_NOISE_E4_DEFAULT_ENABLED))==='true';}
export function whiteNoiseE4Effective(configured:boolean,schemaReady:boolean,whiteNoiseE3Enabled:boolean):boolean{return configured&&schemaReady&&whiteNoiseE3Enabled;}
export async function whiteNoiseE4SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_e4_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-wn-e4-canonical-v1';}catch{return false;}
}

// Pulse E4: a new independent, default-OFF canonical continuation.
export const PULSE_E4_DEFAULT_ENABLED=false;
export function pulseE4Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_PULSE_E4_ENABLED')??String(PULSE_E4_DEFAULT_ENABLED))==='true';}
export function pulseE4Effective(configured:boolean,schemaReady:boolean,pulseE3Enabled:boolean):boolean{return configured&&schemaReady&&pulseE3Enabled;}
export async function pulseE4SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_pulse_e4_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-pulse-e4-canonical-v1';}catch{return false;}
}

// Memory E4: a new independent, default-OFF canonical continuation.
export const MEMORY_E4_DEFAULT_ENABLED=false;
export function memoryE4Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_MEMORY_E4_ENABLED')??String(MEMORY_E4_DEFAULT_ENABLED))==='true';}
export function memoryE4Effective(configured:boolean,schemaReady:boolean,memoryE3Enabled:boolean):boolean{return configured&&schemaReady&&memoryE3Enabled;}
export async function memoryE4SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_memory_e4_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-memory-e4-canonical-v1';}catch{return false;}
}

// New WN E5 gate remains OFF in stage; only explicit activation can enable it.
export const WHITE_NOISE_E5_DEFAULT_ENABLED=false;
export function whiteNoiseE5Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_WHITE_NOISE_E5_ENABLED')??String(WHITE_NOISE_E5_DEFAULT_ENABLED))==='true';}
export function whiteNoiseE5Effective(configured:boolean,schemaReady:boolean,whiteNoiseE4Enabled:boolean):boolean{return configured&&schemaReady&&whiteNoiseE4Enabled;}
export async function whiteNoiseE5SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_e5_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-wn-e5-canonical-v1';}catch{return false;}
}

// Pulse E5: a new independent, default-OFF canonical continuation.
export const PULSE_E5_DEFAULT_ENABLED=false;
export function pulseE5Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_PULSE_E5_ENABLED')??String(PULSE_E5_DEFAULT_ENABLED))==='true';}
export function pulseE5Effective(configured:boolean,schemaReady:boolean,pulseE4Enabled:boolean):boolean{return configured&&schemaReady&&pulseE4Enabled;}
export async function pulseE5SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_pulse_e5_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-pulse-e5-canonical-v1';}catch{return false;}
}

// New WN E6 gate remains OFF in stage; only explicit activation can enable it.
export const WHITE_NOISE_E6_DEFAULT_ENABLED=false;
export function whiteNoiseE6Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_WHITE_NOISE_E6_ENABLED')??String(WHITE_NOISE_E6_DEFAULT_ENABLED))==='true';}
export function whiteNoiseE6Effective(configured:boolean,schemaReady:boolean,whiteNoiseE5Enabled:boolean):boolean{return configured&&schemaReady&&whiteNoiseE5Enabled;}
export async function whiteNoiseE6SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_e6_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-wn-e6-canonical-v1';}catch{return false;}
}

// New WN E7 gate remains OFF in stage; only explicit activation can enable it.
export const WHITE_NOISE_E7_DEFAULT_ENABLED=false;
export function whiteNoiseE7Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_WHITE_NOISE_E7_ENABLED')??String(WHITE_NOISE_E7_DEFAULT_ENABLED))==='true';}
export function whiteNoiseE7Effective(configured:boolean,schemaReady:boolean,whiteNoiseE6Enabled:boolean):boolean{return configured&&schemaReady&&whiteNoiseE6Enabled;}
export async function whiteNoiseE7SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_wn_e7_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-wn-e7-canonical-v1';}catch{return false;}
}

// Memory E5: a new independent, default-OFF canonical continuation.
export const MEMORY_E5_DEFAULT_ENABLED=false;
export function memoryE5Configured(readEnv:(name:string)=>string|undefined):boolean{return (readEnv('LUMI_MEMORY_E5_ENABLED')??String(MEMORY_E5_DEFAULT_ENABLED))==='true';}
export function memoryE5Effective(configured:boolean,schemaReady:boolean,memoryE4Enabled:boolean):boolean{return configured&&schemaReady&&memoryE4Enabled;}
export async function memoryE5SchemaReady(url:string,key:string,fetcher:typeof fetch=fetch):Promise<boolean>{
 try{const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_memory_e5_readiness',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:'{}'});return response.ok&&(await response.json())==='lumi-memory-e5-canonical-v1';}catch{return false;}
}
