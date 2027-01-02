import { jsonResponse } from '../../_shared/http.ts';
import type {
  LumiRepository,
  Player,
  Progress,
  SaveProgressInput,
} from '../../_shared/repository.ts';
import { verifyTelegramInitData } from '../../_shared/telegram.ts';
import {WN_E2,WN_E3,WN_E4,WN_E5,WN_E6,WN_E7,validWnE2,validWnE3,validWnE4,validWnE5,validWnE6,validWnE7,whiteNoiseE2Guard,whiteNoiseE3Guard,whiteNoiseE4Guard,whiteNoiseE5Guard,whiteNoiseE6Guard,whiteNoiseE7Guard} from '../../_shared/whiteNoise/contract.ts';
import {PULSE_E4,pulseE4Guard,validPulseE4,exactPulseE4State} from '../../_shared/pulseE4/contract.ts';
import {MEMORY_E5,memoryE5Guard,validMemoryE5,exactMemoryE5State} from '../../_shared/memoryE5/contract.ts';
import {MEMORY_E4,memoryE4Guard,validMemoryE4,exactMemoryE4State} from '../../_shared/memoryE4/contract.ts';
import {PULSE_E5,pulseE5Guard,validPulseE5,exactPulseE5State,validPulseE5Ancestry} from '../../_shared/pulseE5/contract.ts';
import {isPilotStory,pilotEpisodeGuard} from '../pilot-episodes.ts';

export type ProgressRepository = Pick<
  LumiRepository,
  'getOrCreatePlayer' | 'getProgress' | 'saveProgress' | 'saveEpisodeCheckpoint'
>;

export type ProgressDependencies = {
  botToken: string;
  nowSeconds: number;
  repository: ProgressRepository;
  canAccessSeason?(player: Player, storyId: string, seasonId: string): Promise<boolean>;
  whiteNoiseE2Enabled?:boolean;
  whiteNoiseE3Enabled?:boolean;
  whiteNoiseE4Enabled?:boolean;
  whiteNoiseE5Enabled?:boolean;
  whiteNoiseE6Enabled?:boolean;
  whiteNoiseE7Enabled?:boolean;
  commitWhiteNoiseE7?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  commitWhiteNoiseE6?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  commitWhiteNoiseE5?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  commitWhiteNoiseE4?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  commitWhiteNoiseE3?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  memoryE3Enabled?:boolean;
  pulseE3Enabled?:boolean;
  pulseE4Enabled?:boolean;
  commitPulseE4?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  memoryE5Enabled?:boolean;
  commitMemoryE5?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  memoryE4Enabled?:boolean;
  commitMemoryE4?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  pulseE5Enabled?:boolean;
  commitPulseE5?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  commitWhiteNoiseE2?(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>;
  hasLegacyPilotEpisodeAccess?(playerId:string,storyId:string):Promise<boolean>;
};

// Only the registered White Noise premiere is accepted until an actual continuation ships.
const WHITE_NOISE_SCENES=new Set(["wn_birthday", "wn_candle", "wn_angelina", "wn_c1", "wn_c1a", "wn_c1b", "wn_cake", "wn_school", "wn_father", "wn_ribbon", "wn_bus_stop", "wn_company", "wn_friend_boundary", "wn_shelf", "wn_makeup", "wn_self_image", "wn_c2", "wn_c2a", "wn_c2b", "wn_c2c", "wn_gul", "wn_light", "wn_mark", "wn_photo_talk", "wn_debt", "wn_pressure", "wn_c3", "wn_c3a", "wn_c3b", "wn_c3c", "wn_walk_offer", "wn_c4", "wn_c4a", "wn_c4b", "wn_c4c", "wn_contact", "wn_bus", "wn_warning", "wn_c5", "wn_c5a", "wn_c5b", "wn_c5c", "wn_goodbye", "wn_last_message", "wn_end"]);
const WHITE_NOISE_FLAGS:Record<string,readonly string[]>={wn_c1:['A','B'],wn_c2:['A','B','C'],wn_c3:['A','B','C'],wn_c4:['A','B','C'],wn_c5:['A','B','C']};
export function validWhiteNoiseProgress(input:Pick<SaveProgressInput,'storyId'|'seasonId'|'episodeId'|'sceneId'|'flags'|'junhoScore'|'taeyunScore'|'truthScore'|'riskScore'>){
 if(input.storyId!=='white-noise')return true;
 if(input.seasonId!=='season-1'||input.episodeId!=='white-noise-s1-e1'||!WHITE_NOISE_SCENES.has(input.sceneId))return false;
 if([input.junhoScore,input.taeyunScore,input.truthScore,input.riskScore].some(s=>s!==0))return false;
 if(Object.entries(input.flags).some(([k,v])=>typeof v!=='string'||!Object.hasOwn(WHITE_NOISE_FLAGS,k)||!WHITE_NOISE_FLAGS[k].includes(v)))return false;
 if(input.sceneId==='wn_end'&&Object.keys(input.flags).length!==5)return false;
 return true;
}

const SAVE_KEYS = new Set([
  'storyId',
  'seasonId',
  'episodeId',
  'sceneId',
  'junhoScore',
  'taeyunScore',
  'truthScore',
  'riskScore',
  'flags',
]);

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFreeFirstEpisode(storyId: string, seasonId: string, episodeId: string): boolean {
  const seasonMatch = /^season-(\d+)$/.exec(seasonId);
  if (!seasonMatch) return false;
  return episodeId === storyId + '-s' + seasonMatch[1] + '-e1';
}

function parseSaveProgressInput(value: unknown): SaveProgressInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !SAVE_KEYS.has(key))) return null;
  if (
    !nonEmptyString(record.storyId) ||
    !nonEmptyString(record.seasonId) ||
    !nonEmptyString(record.episodeId) ||
    !nonEmptyString(record.sceneId)
  ) return null;
  for (const key of ['junhoScore', 'taeyunScore', 'truthScore', 'riskScore'] as const) {
    if (!Number.isSafeInteger(record[key])) return null;
  }
  if (!record.flags || typeof record.flags !== 'object' || Array.isArray(record.flags)) return null;

  return {
    storyId: record.storyId,
    seasonId: record.seasonId,
    episodeId: record.episodeId,
    sceneId: record.sceneId,
    junhoScore: record.junhoScore as number,
    taeyunScore: record.taeyunScore as number,
    truthScore: record.truthScore as number,
    riskScore: record.riskScore as number,
    flags: record.flags as Record<string, unknown>,
  };
}

export async function handleProgress(
  request: Request,
  dependencies: ProgressDependencies,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'PUT') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const initData = request.headers.get('X-Telegram-Init-Data') ?? '';
  let telegramUserId: number;
  try {
    telegramUserId = (
      await verifyTelegramInitData(initData, dependencies.botToken, dependencies.nowSeconds)
    ).id;
  } catch {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  }

  const player = await dependencies.repository.getOrCreatePlayer(telegramUserId);

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const storyId = url.searchParams.get('storyId');
    const seasonId = url.searchParams.get('seasonId');
    if (!nonEmptyString(storyId) || !nonEmptyString(seasonId)) {
      return jsonResponse({ error: 'INVALID_PROGRESS_QUERY' }, 400);
    }
    if(seasonId!=='season-1')return jsonResponse({error:'UNSUPPORTED_SEASON'},400);
    const progress = await dependencies.repository.getProgress(player.id, storyId, seasonId);
    return jsonResponse({ progress });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'INVALID_PROGRESS' }, 400);
  }
  const input = parseSaveProgressInput(body);
  if (!input) return jsonResponse({ error: 'INVALID_PROGRESS' }, 400);

  // S2 uses only its authoritative transition route; old generic DTOs cannot overwrite it.
  if(input.seasonId!=='season-1'||/-s(?!1-e)\d+-e\d+$/.test(input.episodeId))return jsonResponse({error:'UNSUPPORTED_SEASON'},400);
  const whiteE2=input.storyId==='white-noise'&&input.episodeId===WN_E2;
  const whiteE3=input.storyId==='white-noise'&&input.episodeId===WN_E3;
  const whiteE4=input.storyId==='white-noise'&&input.episodeId===WN_E4;
  const whiteE5=input.storyId==='white-noise'&&input.episodeId===WN_E5;
  const whiteE6=input.storyId==='white-noise'&&input.episodeId===WN_E6;
  const whiteE7=input.storyId==='white-noise'&&input.episodeId===WN_E7;
  if(input.episodeId===WN_E7&&!whiteE7)return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  if(input.episodeId===WN_E6&&!whiteE6)return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  if(input.episodeId===WN_E5&&!whiteE5)return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  if(input.episodeId===WN_E4&&!whiteE4)return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  if(input.episodeId===WN_E3&&!whiteE3)return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  if(!whiteE2&&!whiteE3&&!whiteE4&&!whiteE5&&!whiteE6&&!whiteE7&&!validWhiteNoiseProgress(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
  const pilot=isPilotStory(input.storyId);
  if(input.episodeId==='memory-for-two-s1-e3'&&(input.storyId!=='memory-for-two'||dependencies.memoryE3Enabled!==true))return jsonResponse({error:'MEMORY_E3_NOT_RELEASED'},409);
  if(input.episodeId==='midnight-pulse-s1-e3'&&(input.storyId!=='midnight-pulse'||dependencies.pulseE3Enabled!==true))return jsonResponse({error:'PULSE_E3_NOT_RELEASED'},409);
  if(input.episodeId===PULSE_E4&&input.storyId!=='midnight-pulse')return jsonResponse({error:'INVALID_PULSE_E4_PROGRESS'},400);
  if(input.episodeId===MEMORY_E5&&input.storyId!=='memory-for-two')return jsonResponse({error:'INVALID_MEMORY_E5_PROGRESS'},400);
  if(input.episodeId===MEMORY_E4&&input.storyId!=='memory-for-two')return jsonResponse({error:'INVALID_MEMORY_E4_PROGRESS'},400);
  if(input.episodeId===PULSE_E5&&input.storyId!=='midnight-pulse')return jsonResponse({error:'INVALID_PULSE_E5_PROGRESS'},400);
  const previous = await dependencies.repository.getProgress(player.id, input.storyId, input.seasonId);
  if(input.storyId==='midnight-pulse'&&previous?.episodeId===PULSE_E5&&input.episodeId!==PULSE_E5)return jsonResponse({error:'STALE_PROGRESS'},409);
  if(input.episodeId===PULSE_E5){
    if(dependencies.pulseE5Enabled!==true||dependencies.pulseE4Enabled!==true||dependencies.pulseE3Enabled!==true)return jsonResponse({error:'PULSE_E5_NOT_RELEASED'},409);
    if(!dependencies.commitPulseE5||!dependencies.canAccessSeason||!validPulseE5(input))return jsonResponse({error:'INVALID_PULSE_E5_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      if(previous&&(previous.episodeId===PULSE_E4||previous.episodeId===PULSE_E5)&&!validPulseE5Ancestry(previous.flags))return jsonResponse({error:'PULSE_E5_ANCESTRY_REQUIRED'},409);
      const verdict=pulseE5Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitPulseE5(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch(e){if(e instanceof Error&&e.message==='PULSE_E5_REWIND_PENDING')return jsonResponse({error:'PULSE_E5_REWIND_PENDING'},409);return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(input.storyId==='midnight-pulse'&&previous?.episodeId===PULSE_E4&&input.episodeId!==PULSE_E4)return jsonResponse({error:'STALE_PROGRESS'},409);
  if(input.episodeId===PULSE_E4){
    if(dependencies.pulseE4Enabled!==true||dependencies.pulseE3Enabled!==true)return jsonResponse({error:'PULSE_E4_NOT_RELEASED'},409);
    if(!dependencies.commitPulseE4||!dependencies.canAccessSeason||!validPulseE4(input))return jsonResponse({error:'INVALID_PULSE_E4_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=pulseE4Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitPulseE4(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch(e){if(e instanceof Error&&e.message==='PULSE_E4_REWIND_PENDING')return jsonResponse({error:'PULSE_E4_REWIND_PENDING'},409);return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(input.storyId==='memory-for-two'&&previous?.episodeId===MEMORY_E5&&input.episodeId!==MEMORY_E5)return jsonResponse({error:'STALE_PROGRESS'},409);
  if(input.storyId==='memory-for-two'&&previous?.episodeId===MEMORY_E4&&input.episodeId!==MEMORY_E4&&input.episodeId!==MEMORY_E5)return jsonResponse({error:'STALE_PROGRESS'},409);
  if(input.episodeId===MEMORY_E5){
    if(dependencies.memoryE5Enabled!==true||dependencies.memoryE4Enabled!==true||dependencies.memoryE3Enabled!==true)return jsonResponse({error:'MEMORY_E5_NOT_RELEASED'},409);
    if(!dependencies.commitMemoryE5||!dependencies.canAccessSeason||!validMemoryE5(input))return jsonResponse({error:'INVALID_MEMORY_E5_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=memoryE5Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitMemoryE5(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch(e){if(e instanceof Error&&e.message==='MEMORY_E5_REWIND_PENDING')return jsonResponse({error:'MEMORY_E5_REWIND_PENDING'},409);return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(input.episodeId===MEMORY_E4){
    if(dependencies.memoryE4Enabled!==true||dependencies.memoryE3Enabled!==true)return jsonResponse({error:'MEMORY_E4_NOT_RELEASED'},409);
    if(!dependencies.commitMemoryE4||!dependencies.canAccessSeason||!validMemoryE4(input))return jsonResponse({error:'INVALID_MEMORY_E4_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=memoryE4Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitMemoryE4(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch(e){if(e instanceof Error&&e.message==='MEMORY_E4_REWIND_PENDING')return jsonResponse({error:'MEMORY_E4_REWIND_PENDING'},409);return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(input.storyId==='white-noise'&&((previous?.episodeId===WN_E2&&!whiteE2&&!whiteE3&&!whiteE4&&!whiteE5&&!whiteE6&&!whiteE7)||(previous?.episodeId===WN_E3&&!whiteE3&&!whiteE4&&!whiteE5&&!whiteE6&&!whiteE7)||(previous?.episodeId===WN_E4&&!whiteE4&&!whiteE5&&!whiteE6&&!whiteE7)||(previous?.episodeId===WN_E5&&!whiteE5&&!whiteE6&&!whiteE7)||(previous?.episodeId===WN_E6&&!whiteE6&&!whiteE7)||(previous?.episodeId===WN_E7&&!whiteE7)))return jsonResponse({error:'STALE_PROGRESS'},409);
  if(whiteE7){
    if(dependencies.whiteNoiseE7Enabled!==true||dependencies.whiteNoiseE6Enabled!==true||dependencies.whiteNoiseE5Enabled!==true||dependencies.whiteNoiseE4Enabled!==true||dependencies.whiteNoiseE3Enabled!==true||dependencies.whiteNoiseE2Enabled!==true)return jsonResponse({error:'WHITE_NOISE_E7_NOT_RELEASED'},409);
    if(!dependencies.commitWhiteNoiseE7||!dependencies.canAccessSeason||!validWnE7(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE7Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE7(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(whiteE6){
    if(dependencies.whiteNoiseE6Enabled!==true||dependencies.whiteNoiseE5Enabled!==true||dependencies.whiteNoiseE4Enabled!==true||dependencies.whiteNoiseE3Enabled!==true||dependencies.whiteNoiseE2Enabled!==true)return jsonResponse({error:'WHITE_NOISE_E6_NOT_RELEASED'},409);
    if(!dependencies.commitWhiteNoiseE6||!dependencies.canAccessSeason||!validWnE6(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE6Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE6(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(whiteE5){
    if(dependencies.whiteNoiseE5Enabled!==true||dependencies.whiteNoiseE4Enabled!==true||dependencies.whiteNoiseE3Enabled!==true||dependencies.whiteNoiseE2Enabled!==true)return jsonResponse({error:'WHITE_NOISE_E5_NOT_RELEASED'},409);
    if(!dependencies.commitWhiteNoiseE5||!dependencies.canAccessSeason||!validWnE5(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE5Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE5(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(whiteE4){
    if(dependencies.whiteNoiseE4Enabled!==true||dependencies.whiteNoiseE3Enabled!==true||dependencies.whiteNoiseE2Enabled!==true)return jsonResponse({error:'WHITE_NOISE_E4_NOT_RELEASED'},409);
    if(!dependencies.commitWhiteNoiseE4||!dependencies.canAccessSeason||!validWnE4(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE4Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE4(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(whiteE3){
    if(dependencies.whiteNoiseE3Enabled!==true||dependencies.whiteNoiseE2Enabled!==true)return jsonResponse({error:'WHITE_NOISE_E3_NOT_RELEASED'},409);
    if(!dependencies.commitWhiteNoiseE3||!dependencies.canAccessSeason||!validWnE3(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE3Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE3(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(whiteE2){
    if(dependencies.whiteNoiseE2Enabled!==true||!dependencies.commitWhiteNoiseE2||!dependencies.canAccessSeason||!validWnE2(input))return jsonResponse({error:'INVALID_WHITE_NOISE_PROGRESS'},400);
    try{
      if(!await dependencies.canAccessSeason(player,input.storyId,input.seasonId))return jsonResponse({error:'SEASON_REQUIRED'},403);
      const verdict=whiteNoiseE2Guard(previous,input);
      if(!verdict||!previous)return jsonResponse({error:'STALE_PROGRESS'},409);
      if(verdict==='same')return jsonResponse({progress:previous});
      const saved=await dependencies.commitWhiteNoiseE2(player.id,previous,input);
      return saved?jsonResponse({progress:saved}):jsonResponse({error:'STALE_PROGRESS_OR_ACCESS_CHANGED'},409);
    }catch(e){if(e instanceof Error&&e.message==='WHITE_NOISE_E1_REWIND_PENDING')return jsonResponse({error:'WHITE_NOISE_E1_REWIND_PENDING'},409);return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
  }
  if(pilot){
    const result=pilotEpisodeGuard(input,previous);
    if(!result.allowed)return jsonResponse({error:result.error},result.status??400);
  }
  // Every new continuation beyond E1 requires an actual season entitlement.
  // Existing free pilot E2 readers were snapshotted at migration; only that exact
  // chapter remains accessible to them, not the season or later chapters.
  if (!isFreeFirstEpisode(input.storyId, input.seasonId, input.episodeId) && dependencies.canAccessSeason) {
    let allowed=false;
    try{
      allowed=await dependencies.canAccessSeason(player,input.storyId,input.seasonId);
      if(!allowed&&pilot&&previous?.episodeId===input.episodeId&&input.episodeId===input.storyId+'-s1-e2'){
        allowed=Boolean(await dependencies.hasLegacyPilotEpisodeAccess?.(player.id,input.storyId));
      }
    }catch{return jsonResponse({error:'ACCESS_UNAVAILABLE'},503);}
    if(!allowed)return jsonResponse({error:'SEASON_REQUIRED'},403);
  }

  if (previous && previous.episodeId !== input.episodeId) {
    await dependencies.repository.saveEpisodeCheckpoint(player.id, input);
  }

  const progress = await dependencies.repository.saveProgress(player.id, input);
  return jsonResponse({ progress });
}

export function createWhiteNoiseE2Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e2_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok){
  const payload=await response.json().catch(()=>null);
  if(payload?.message==='WHITE_NOISE_E1_REWIND_PENDING')throw Error('WHITE_NOISE_E1_REWIND_PENDING');
  throw Error('WHITE_NOISE_CAS_UNAVAILABLE');
 }
 const row=await response.json();
 if(row===null)return null;
 if(row.playerId!==playerId||!validWnE2(row)||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createWhiteNoiseE3Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e3_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok)throw Error('WHITE_NOISE_E3_CAS_UNAVAILABLE');
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validWnE3(row)||row.episodeId!==next.episodeId||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_E3_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createWhiteNoiseE4Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e4_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok)throw Error('WHITE_NOISE_E4_CAS_UNAVAILABLE');
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validWnE4(row)||row.episodeId!==next.episodeId||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_E4_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createPulseE4Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_pulse_e4_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok){const payload=await response.json().catch(()=>null);if(payload?.message==='PULSE_E4_REWIND_PENDING')throw Error('PULSE_E4_REWIND_PENDING');throw Error('PULSE_E4_CAS_UNAVAILABLE');}
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validPulseE4(row)||!exactPulseE4State(row,next)||typeof row.updatedAt!=='string')throw Error('INVALID_PULSE_E4_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createMemoryE4Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_memory_e4_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok){const payload=await response.json().catch(()=>null);if(payload?.message==='MEMORY_E4_REWIND_PENDING')throw Error('MEMORY_E4_REWIND_PENDING');throw Error('MEMORY_E4_CAS_UNAVAILABLE');}
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validMemoryE4(row)||!exactMemoryE4State(row,next)||typeof row.updatedAt!=='string')throw Error('INVALID_MEMORY_E4_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createWhiteNoiseE5Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e5_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok)throw Error('WHITE_NOISE_E5_CAS_UNAVAILABLE');
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validWnE5(row)||row.episodeId!==next.episodeId||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_E5_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createPulseE5Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_pulse_e5_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok){const payload=await response.json().catch(()=>null);if(payload?.message==='PULSE_E5_REWIND_PENDING')throw Error('PULSE_E5_REWIND_PENDING');throw Error('PULSE_E5_CAS_UNAVAILABLE');}
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validPulseE5(row)||!exactPulseE5State(row,next)||typeof row.updatedAt!=='string')throw Error('INVALID_PULSE_E5_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createWhiteNoiseE6Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e6_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok)throw Error('WHITE_NOISE_E6_CAS_UNAVAILABLE');
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validWnE6(row)||row.episodeId!==next.episodeId||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_E6_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createWhiteNoiseE7Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e7_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok)throw Error('WHITE_NOISE_E7_CAS_UNAVAILABLE');
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validWnE7(row)||row.episodeId!==next.episodeId||row.sceneId!==next.sceneId||Object.keys(row.flags).length!==Object.keys(next.flags).length||Object.keys(row.flags).some(k=>row.flags[k]!==next.flags[k])||typeof row.updatedAt!=='string')throw Error('INVALID_WHITE_NOISE_E7_CAS_RESPONSE');
 return row as Progress;
 };
}

export function createMemoryE5Commit(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(playerId:string,previous:Progress,next:SaveProgressInput):Promise<Progress|null>=>{
 const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_memory_e5_commit',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_player_id:playerId,p_previous:previous,p_next:next})});
 if(!response.ok){const payload=await response.json().catch(()=>null);if(payload?.message==='MEMORY_E5_REWIND_PENDING')throw Error('MEMORY_E5_REWIND_PENDING');throw Error('MEMORY_E5_CAS_UNAVAILABLE');}
 const row=await response.json();if(row===null)return null;
 if(row.playerId!==playerId||!validMemoryE5(row)||!exactMemoryE5State(row,next)||typeof row.updatedAt!=='string')throw Error('INVALID_MEMORY_E5_CAS_RESPONSE');
 return row as Progress;
 };
}
