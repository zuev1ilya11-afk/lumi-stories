import { jsonResponse } from '../../_shared/http.ts';
import { playerAccess } from '../../_shared/access.ts';
import type { StarPaymentStore } from '../../_shared/payments.ts';
import type { LumiRepository, Player, Progress, SaveProgressInput } from '../../_shared/repository.ts';
import { verifyTelegramInitData } from '../../_shared/telegram.ts';
import {canPurchaseWhiteNoise} from '../../_shared/whiteNoise/contract.ts';
import { isPilotStory,pilotPurchaseEligible } from '../pilot-episodes.ts';
import { SEASON_PRICE_CATALOG, saleReady } from '../season-pricing-catalog.ts';
import { EPISODE_REWIND_TARGETS, isRewindEpisodeId, type RewindEpisodeId } from '../rewind-targets.ts';

export const REWIND_PRODUCT_PREFIX = 'episode-rewind:';
export const SEASON_PRODUCT_PREFIX = 'season:';

export const isRosesS2=(storyId:string,seasonId:string)=>storyId==='house-of-black-roses'&&seasonId==='season-2';
const SUPPORTED_SEASONS=new Set(SEASON_PRICE_CATALOG.filter(s=>saleReady(s.storyId,s.seasonId)).map(s=>s.storyId+':'+s.seasonId));

const SEASON_PRICE_OVERRIDES = new Map<string, number>([
  ['house-of-black-roses:season-1', 249],
]);

export function seasonPriceStarsFor(storyId: string, seasonId: string, defaultPriceStars: number): number {
  return SEASON_PRICE_OVERRIDES.get(storyId + ':' + seasonId) ?? defaultPriceStars;
}

export async function currentSeasonPrice(storyId:string,seasonId:string,dependencies:Pick<PaymentDependencies,'seasonPriceStars'|'readSeasonPrice'>):Promise<number|null>{
  const price=dependencies.readSeasonPrice ? await dependencies.readSeasonPrice(storyId,seasonId) : (seasonId!=='season-1'||isPilotStory(storyId)||storyId==='white-noise')?null:seasonPriceStarsFor(storyId,seasonId,dependencies.seasonPriceStars);
  if(price===null)return null;
  if(!Number.isSafeInteger(price)||price<1||price>10000)throw new Error('SEASON_PRICE_UNAVAILABLE');
  return price;
}

export function seasonProductId(storyId: string, seasonId: string): string | null {
  const key = storyId + ':' + seasonId;
  return SUPPORTED_SEASONS.has(key) ? SEASON_PRODUCT_PREFIX + key : null;
}

export function isSeasonProductId(productId: string): boolean {
  if (!productId.startsWith(SEASON_PRODUCT_PREFIX)) return false;
  return SUPPORTED_SEASONS.has(productId.slice(SEASON_PRODUCT_PREFIX.length));
}

type SeasonTarget = { storyId: string; seasonId: string; productId: string };

function seasonTarget(storyId: string, seasonId: string): SeasonTarget | null {
  const productId = seasonProductId(storyId, seasonId);
  return productId ? { storyId, seasonId, productId } : null;
}

function requestedSeasonFromUrl(request: Request): SeasonTarget | null {
  const url = new URL(request.url);
  return seasonTarget(
    url.searchParams.get('storyId') ?? 'last-online',
    url.searchParams.get('seasonId') ?? 'season-1',
  );
}

async function requestedSeasonFromInvoice(request: Request): Promise<SeasonTarget | null> {
  let storyId = 'last-online';
  let seasonId = 'season-1';
  const raw = await request.text();
  if (raw.trim()) {
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return null; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    const record = body as Record<string, unknown>;
    if (record.storyId !== undefined) {
      if (typeof record.storyId !== 'string' || !record.storyId.trim()) return null;
      storyId = record.storyId;
    }
    if (record.seasonId !== undefined) {
      if (typeof record.seasonId !== 'string' || !record.seasonId.trim()) return null;
      seasonId = record.seasonId;
    }
  }
  return seasonTarget(storyId, seasonId);
}

type EntitlementDependencies=Pick<PaymentDependencies,'seasonFree'|'store'|'hasReferralReward'>;
export async function seasonEntitlement(player:Player,storyId:string,seasonId:string,dependencies:EntitlementDependencies):Promise<{owned:boolean;free:boolean}>{
  const productId=seasonProductId(storyId,seasonId);
  if(!productId)throw new Error('UNSUPPORTED_SEASON');
  if((seasonId==='season-1'&&dependencies.seasonFree===true)||player.freeAccess===true)return {owned:true,free:true};
  const legacyOwned=storyId==='last-online'&&seasonId==='season-1'&&player.season1Owned;
  const paid=legacyOwned||await dependencies.store.hasPaidProduct(player.id,productId);
  if(paid)return {owned:true,free:false};
  // Existing referral grants cover only original awarded stories, never WN.
  const gift=seasonId==='season-1'&&storyId!=='white-noise'&&Boolean(await dependencies.hasReferralReward?.(player.id,storyId));
  return {owned:gift,free:gift};
}
export async function seasonAccess(
  player: Player,
  storyId: string,
  seasonId: string,
  dependencies: Pick<PaymentDependencies, 'seasonPriceStars' | 'seasonFree' | 'store' | 'hasReferralReward' | 'readSeasonPrice' | 'whiteNoiseE2Enabled' | 'rosesS2E2Enabled' | 'lastOnlineS2E2Enabled'>,
): Promise<{ season1Owned: boolean; season1PriceStars: number; seasonSaleAvailable:boolean }> {
  const entitlement=await seasonEntitlement(player,storyId,seasonId,dependencies);
  if((storyId==='white-noise'&&seasonId==='season-1'&&dependencies.whiteNoiseE2Enabled!==true)||(isRosesS2(storyId,seasonId)&&dependencies.rosesS2E2Enabled!==true)||(storyId==='last-online'&&seasonId==='season-2'&&dependencies.lastOnlineS2E2Enabled!==true))return {season1Owned:entitlement.owned,season1PriceStars:0,seasonSaleAvailable:false};
  let price:number|null=0;
  if(!entitlement.free){
    try{price=await currentSeasonPrice(storyId,seasonId,dependencies);}
    catch(error){
      if(!entitlement.owned)throw error;
      // The legacy default is display-only for an owned season. No invoice can be created.
      price=storyId==='white-noise'||seasonId!=='season-1'?null:seasonPriceStarsFor(storyId,seasonId,dependencies.seasonPriceStars);
    }
  }
  return {season1Owned:entitlement.owned,season1PriceStars:price??0,seasonSaleAvailable:price!==null};
}

export type PaymentRepository = Pick<
  LumiRepository,
  'getOrCreatePlayer' | 'getProgress' | 'getEpisodeCheckpoint' | 'saveProgress'
>;

export type PaymentTelegramGateway = {
  ensureWebhook(): Promise<void>;
  createInvoiceLink(invoicePayload: string, priceStars: number): Promise<string>;
};

export type PaymentDependencies = {
  botToken: string;
  nowSeconds: number;
  seasonPriceStars: number;
  readSeasonPrice?(storyId:string,seasonId:string):Promise<number|null>;
  rewindPriceStars: number;
  seasonFree?: boolean;
  hasReferralReward?(playerId:string,storyId:string):Promise<boolean>;
  whiteNoiseE2Enabled?:boolean;
  whiteNoiseE3Enabled?:boolean;
  whiteNoiseE4Enabled?:boolean;
  pulseE4Enabled?:boolean;
  memoryE4Enabled?:boolean;
  whiteNoiseE5Enabled?:boolean;
  pulseE5Enabled?:boolean;
  whiteNoiseE6Enabled?:boolean;
  whiteNoiseE7Enabled?:boolean;
  memoryE5Enabled?:boolean;
  rosesS2E2Enabled?:boolean;
  rosesS2E3Enabled?:boolean;
  rosesS2E4Enabled?:boolean;
  rosesS2E5Enabled?:boolean;
  hasCompletedRosesS2Preview?(playerId:string):Promise<boolean>;
  lastOnlineS2E2Enabled?:boolean;
  lastOnlineS2E3Enabled?:boolean;
  lastOnlineS2E4Enabled?:boolean;
  lastOnlineS2E5Enabled?:boolean;
  hasCompletedLastOnlineS2Preview?(playerId:string):Promise<boolean>;
  repository: PaymentRepository;
  store: StarPaymentStore;
  telegram: PaymentTelegramGateway;
};

async function verifiedPlayer(
  request: Request,
  dependencies: PaymentDependencies,
) {
  const initData = request.headers.get('X-Telegram-Init-Data') ?? '';
  const user = await verifyTelegramInitData(
    initData,
    dependencies.botToken,
    dependencies.nowSeconds,
  );
  return dependencies.repository.getOrCreatePlayer(user.id);
}

function targetCompleted(progress: Progress | null, episodeId: RewindEpisodeId): boolean {
  if (!progress) return false;
  const target = EPISODE_REWIND_TARGETS[episodeId];
  const current = EPISODE_REWIND_TARGETS[progress.episodeId as RewindEpisodeId];
  if (
    !current ||
    progress.storyId !== target.storyId ||
    progress.seasonId !== target.seasonId ||
    current.storyId !== target.storyId ||
    current.seasonId !== target.seasonId
  ) return false;
  if (current.index > target.index) return true;
  return current.index === target.index &&
    (target.terminalSceneIds as readonly string[]).includes(progress.sceneId);
}

export function seasonPurchaseEligible(storyId:string,seasonId:string,progress:Progress|null):boolean{
  if(seasonId!=='season-1')return false;
  if(storyId==='white-noise')return canPurchaseWhiteNoise(progress);
  if(isPilotStory(storyId))return pilotPurchaseEligible(storyId,progress);
  const target=storyId+'-s1-e1';
  return isRewindEpisodeId(target)&&targetCompleted(progress,target);
}

async function canRewind(
  playerId: string,
  episodeId: RewindEpisodeId,
  dependencies: PaymentDependencies,
): Promise<boolean> {
  const target = EPISODE_REWIND_TARGETS[episodeId];
  const progress = await dependencies.repository.getProgress(playerId, target.storyId, target.seasonId);
  if (!targetCompleted(progress, episodeId)) return false;
  if (target.index === 0) return true;
  const checkpoint = await dependencies.repository.getEpisodeCheckpoint(
    playerId,
    target.storyId,
    target.seasonId,
    episodeId,
  );
  return Boolean(checkpoint);
}

export async function episodeRewindInput(
  playerId: string,
  episodeId: RewindEpisodeId,
  repository: Pick<LumiRepository, 'getEpisodeCheckpoint'>,
): Promise<SaveProgressInput> {
  const target = EPISODE_REWIND_TARGETS[episodeId];
  if (target.index === 0) {
    return {
      storyId: target.storyId, seasonId: target.seasonId, episodeId,
      sceneId: target.startSceneId, junhoScore: 0, taeyunScore: 0,
      truthScore: 0, riskScore: 0, flags: {},
    };
  }
  const checkpoint = await repository.getEpisodeCheckpoint(
    playerId,
    target.storyId,
    target.seasonId,
    episodeId,
  );
  if (!checkpoint) throw new Error('REWIND_CHECKPOINT_MISSING');
  return {
    storyId: checkpoint.storyId, seasonId: checkpoint.seasonId, episodeId,
    sceneId: target.startSceneId, junhoScore: checkpoint.junhoScore,
    taeyunScore: checkpoint.taeyunScore, truthScore: checkpoint.truthScore,
    riskScore: checkpoint.riskScore, flags: checkpoint.flags,
  };
}

export async function handleCreateSeasonInvoice(
  request: Request,
  dependencies: PaymentDependencies,
): Promise<Response> {
  if (request.method !== 'POST') return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);

  let player;
  try { player = await verifiedPlayer(request, dependencies); }
  catch { return jsonResponse({ error: 'UNAUTHORIZED' }, 401); }

  const target = await requestedSeasonFromInvoice(request);
  if (!target) return jsonResponse({ error: 'INVALID_SEASON' }, 400);
  const rosesS2=isRosesS2(target.storyId,target.seasonId);
  const lastOnlineS2=target.storyId==='last-online'&&target.seasonId==='season-2';
  if(lastOnlineS2){
    if(dependencies.lastOnlineS2E2Enabled!==true)return jsonResponse({error:'CONTINUATION_NOT_RELEASED'},409);
    try{if(!await dependencies.hasCompletedLastOnlineS2Preview?.(player.id))return jsonResponse({error:'FIRST_EPISODE_REQUIRED'},409);}
    catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}
  }
  if(rosesS2){
    if(dependencies.rosesS2E2Enabled!==true)return jsonResponse({error:'CONTINUATION_NOT_RELEASED'},409);
    try{if(!await dependencies.hasCompletedRosesS2Preview?.(player.id))return jsonResponse({error:'FIRST_EPISODE_REQUIRED'},409);}
    catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}
  }

  let access;
  try { access=await seasonAccess(player, target.storyId, target.seasonId, dependencies); }
  catch { return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503); }
  if (access.season1Owned) {
    return jsonResponse({
      season1Owned: true,
      priceStars: access.season1PriceStars,
      storyId: target.storyId,
      seasonId: target.seasonId,
    });
  }

  if(!access.seasonSaleAvailable)return jsonResponse({error:'PRICE_NOT_SET'},409);
  try{if(!rosesS2&&!lastOnlineS2&&!seasonPurchaseEligible(target.storyId,target.seasonId,await dependencies.repository.getProgress(player.id,target.storyId,target.seasonId)))return jsonResponse({error:'FIRST_EPISODE_REQUIRED'},409);}
  catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}
  try {
    await dependencies.telegram.ensureWebhook();
    const priceStars = access.season1PriceStars;
    const order = await dependencies.store.createOrder(player.id, target.productId, priceStars);
    const invoiceUrl = await dependencies.telegram.createInvoiceLink(order.invoicePayload, priceStars);
    return jsonResponse({
      season1Owned: false,
      priceStars,
      storyId: target.storyId,
      seasonId: target.seasonId,
      invoiceUrl,
    });
  } catch (error) {
    const code = error instanceof Error && error.message === 'TELEGRAM_WEBHOOK_CONFLICT'
      ? 'TELEGRAM_WEBHOOK_CONFLICT'
      : 'PAYMENTS_UNAVAILABLE';
    return jsonResponse({ error: code }, code === 'TELEGRAM_WEBHOOK_CONFLICT' ? 409 : 502);
  }
}

export async function handleCreateEpisodeRewindInvoice(
  request: Request,
  dependencies: PaymentDependencies,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  let player;
  try {
    player = await verifiedPlayer(request, dependencies);
  } catch {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'INVALID_REWIND_REQUEST' }, 400);
  }
  const episodeId = (body as { episodeId?: unknown } | null)?.episodeId;
  if (!isRewindEpisodeId(episodeId)) {
    return jsonResponse({ error: 'INVALID_REWIND_EPISODE' }, 400);
  }

  if (!await canRewind(player.id, episodeId, dependencies)) {
    return jsonResponse({ error: 'REWIND_NOT_AVAILABLE' }, 409);
  }

  if (player.freeAccess === true) {
    // Older clients always expect a Telegram invoice and cannot handle a direct rewind.
    if ((body as { allowFreeRewind?: unknown }).allowFreeRewind !== true) {
      return jsonResponse({ error: 'CLIENT_RELOAD_REQUIRED' }, 409);
    }
    try {
      const input = await episodeRewindInput(player.id, episodeId, dependencies.repository);
      await dependencies.repository.saveProgress(player.id, input);
      return jsonResponse({ episodeId, priceStars: 0, applied: true });
    } catch {
      return jsonResponse({ error: 'REWIND_UNAVAILABLE' }, 503);
    }
  }

  try {
    await dependencies.telegram.ensureWebhook();
    const productId = REWIND_PRODUCT_PREFIX + episodeId;
    const order = await dependencies.store.createOrder(
      player.id,
      productId,
      dependencies.rewindPriceStars,
    );
    const invoiceUrl = await dependencies.telegram.createInvoiceLink(
      order.invoicePayload,
      dependencies.rewindPriceStars,
    );
    return jsonResponse({
      episodeId,
      priceStars: dependencies.rewindPriceStars,
      invoiceUrl,
    });
  } catch (error) {
    const code = error instanceof Error && error.message === 'TELEGRAM_WEBHOOK_CONFLICT'
      ? 'TELEGRAM_WEBHOOK_CONFLICT'
      : 'PAYMENTS_UNAVAILABLE';
    return jsonResponse({ error: code }, code === 'TELEGRAM_WEBHOOK_CONFLICT' ? 409 : 502);
  }
}

export async function handleEpisodeRewindStatus(
  request: Request,
  dependencies: PaymentDependencies,
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  let player;
  try {
    player = await verifiedPlayer(request, dependencies);
  } catch {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  }

  const episodeId = new URL(request.url).searchParams.get('episodeId');
  if (!isRewindEpisodeId(episodeId)) {
    return jsonResponse({ error: 'INVALID_REWIND_EPISODE' }, 400);
  }

  const target = EPISODE_REWIND_TARGETS[episodeId];
  const progress = await dependencies.repository.getProgress(
    player.id,
    target.storyId,
    target.seasonId,
  );
  return jsonResponse({
    episodeId,
    priceStars: playerAccess(player, dependencies).episodeRewindPriceStars,
    applied: Boolean(
      progress &&
      progress.episodeId === episodeId &&
      progress.sceneId === target.startSceneId,
    ),
  });
}

export async function handlePaymentStatus(
  request: Request,
  dependencies: PaymentDependencies,
): Promise<Response> {
  if (request.method !== 'GET') return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);

  let player;
  try { player = await verifiedPlayer(request, dependencies); }
  catch { return jsonResponse({ error: 'UNAUTHORIZED' }, 401); }

  const target = requestedSeasonFromUrl(request);
  if (!target) return jsonResponse({ error: 'INVALID_SEASON' }, 400);

  let access;
  try {access=await seasonAccess(player,target.storyId,target.seasonId,dependencies);}catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}
  const rosesS2=isRosesS2(target.storyId,target.seasonId);
  const lastOnlineS2=target.storyId==='last-online'&&target.seasonId==='season-2';
  let lastOnlineEligible=false;
  if(lastOnlineS2&&dependencies.lastOnlineS2E2Enabled===true)try{lastOnlineEligible=Boolean(await dependencies.hasCompletedLastOnlineS2Preview?.(player.id));}catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}
  let rosesEligible=false;
  if(rosesS2&&dependencies.rosesS2E2Enabled===true)try{rosesEligible=Boolean(await dependencies.hasCompletedRosesS2Preview?.(player.id));}catch{return jsonResponse({error:'PAYMENTS_UNAVAILABLE'},503);}

  return jsonResponse({
    season1Owned: access.season1Owned,
    priceStars: access.season1PriceStars,
    seasonSaleAvailable:access.seasonSaleAvailable&&(!rosesS2||rosesEligible)&&(!lastOnlineS2||lastOnlineEligible),
    ...(rosesS2?{continuationAvailable:dependencies.rosesS2E2Enabled===true,episode3ContinuationAvailable:dependencies.rosesS2E2Enabled===true&&dependencies.rosesS2E3Enabled===true,episode4ContinuationAvailable:dependencies.rosesS2E2Enabled===true&&dependencies.rosesS2E3Enabled===true&&dependencies.rosesS2E4Enabled===true,episode5ContinuationAvailable:dependencies.rosesS2E2Enabled===true&&dependencies.rosesS2E3Enabled===true&&dependencies.rosesS2E4Enabled===true&&dependencies.rosesS2E5Enabled===true}:{}),
    ...(target.storyId==='midnight-pulse'&&target.seasonId==='season-1'?{pulseE4Available:dependencies.pulseE4Enabled===true,pulseE5Available:dependencies.pulseE5Enabled===true}:{}),
    ...(target.storyId==='memory-for-two'&&target.seasonId==='season-1'?{memoryE4Available:dependencies.memoryE4Enabled===true,memoryE5Available:dependencies.memoryE4Enabled===true&&dependencies.memoryE5Enabled===true}:{}),
    ...(target.storyId==='white-noise'&&target.seasonId==='season-1'?{continuationAvailable:dependencies.whiteNoiseE2Enabled===true,whiteNoiseE3Available:dependencies.whiteNoiseE3Enabled===true&&dependencies.whiteNoiseE2Enabled===true,whiteNoiseE4Available:dependencies.whiteNoiseE4Enabled===true&&dependencies.whiteNoiseE3Enabled===true&&dependencies.whiteNoiseE2Enabled===true,whiteNoiseE5Available:dependencies.whiteNoiseE5Enabled===true&&dependencies.whiteNoiseE4Enabled===true&&dependencies.whiteNoiseE3Enabled===true&&dependencies.whiteNoiseE2Enabled===true,whiteNoiseE6Available:dependencies.whiteNoiseE6Enabled===true&&dependencies.whiteNoiseE5Enabled===true&&dependencies.whiteNoiseE4Enabled===true&&dependencies.whiteNoiseE3Enabled===true&&dependencies.whiteNoiseE2Enabled===true,whiteNoiseE7Available:dependencies.whiteNoiseE7Enabled===true&&dependencies.whiteNoiseE6Enabled===true&&dependencies.whiteNoiseE5Enabled===true&&dependencies.whiteNoiseE4Enabled===true&&dependencies.whiteNoiseE3Enabled===true&&dependencies.whiteNoiseE2Enabled===true}:{}),
    ...(lastOnlineS2?{continuationAvailable:dependencies.lastOnlineS2E2Enabled===true,episode3ContinuationAvailable:dependencies.lastOnlineS2E2Enabled===true&&dependencies.lastOnlineS2E3Enabled===true,episode4ContinuationAvailable:dependencies.lastOnlineS2E2Enabled===true&&dependencies.lastOnlineS2E3Enabled===true&&dependencies.lastOnlineS2E4Enabled===true,episode5ContinuationAvailable:dependencies.lastOnlineS2E2Enabled===true&&dependencies.lastOnlineS2E3Enabled===true&&dependencies.lastOnlineS2E4Enabled===true&&dependencies.lastOnlineS2E5Enabled===true}:{}),
    episodeRewindPriceStars: player.freeAccess === true ? 0 : dependencies.rewindPriceStars,
    storyId: target.storyId,
    seasonId: target.seasonId,
  });
}
