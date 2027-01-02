import type { Progress } from '../../_shared/repository.ts';
import { parseReferralStart, type ReferralBinder } from './referral.ts';
import { jsonResponse } from '../../_shared/http.ts';
import {
  verifyTelegramInitData,
  type VerifiedTelegramUser,
} from '../../_shared/telegram.ts';

export type BootstrapPayload = {
  playerId: string;
  telegramUserId: number;
  adminAnalytics?: boolean;
  whiteNoiseE3Available?:boolean;
  whiteNoiseE4Available?:boolean;
  pulseE4Available?:boolean;
  memoryE4Available?:boolean;
  whiteNoiseE5Available?:boolean;
  pulseE5Available?:boolean;
  whiteNoiseE6Available?:boolean;
  whiteNoiseE7Available?:boolean;
  memoryE5Available?:boolean;
  season1Owned: boolean;
  season1PriceStars: number;
  seasonSaleAvailable?:boolean;
  episodeRewindPriceStars: number;
  progress: unknown | null;
  storyProgress?: Omit<Progress, 'playerId'>[];
};

export interface BootstrapRepository {
  bootstrapPlayer(user: VerifiedTelegramUser): Promise<BootstrapPayload>;
}

export type BootstrapDependencies = {
  botToken: string;
  nowSeconds: number;
  repository: BootstrapRepository;
  bindReferral?: ReferralBinder;
};

export async function handleBootstrap(
  request: Request,
  dependencies: BootstrapDependencies,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const initData = request.headers.get('X-Telegram-Init-Data') ?? '';
  let user: VerifiedTelegramUser;
  try {
    user = await verifyTelegramInitData(
      initData,
      dependencies.botToken,
      dependencies.nowSeconds,
    );
  } catch {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  }

  const ref = parseReferralStart(initData);
  if (ref && dependencies.bindReferral) {
    try { await dependencies.bindReferral(user.id,ref); }
    catch { return jsonResponse({error:'REFERRAL_UNAVAILABLE'},503); }
  }
  const payload = await dependencies.repository.bootstrapPlayer(user);
  return jsonResponse(payload);
}
