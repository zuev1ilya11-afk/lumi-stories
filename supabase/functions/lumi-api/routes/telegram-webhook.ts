import { jsonResponse } from '../../_shared/http.ts';
import type { StarPaymentOrder, StarPaymentStore } from '../../_shared/payments.ts';
import type { LumiRepository } from '../../_shared/repository.ts';
import { constantTimeTextEqual } from '../../_shared/telegram-bot.ts';
import { REWIND_PRODUCT_PREFIX, SEASON_PRODUCT_PREFIX, episodeRewindInput, isSeasonProductId, currentSeasonPrice, seasonPurchaseEligible } from './payments.ts';
import { EPISODE_REWIND_TARGETS, type RewindEpisodeId } from '../rewind-targets.ts';

type TelegramUser = { id?: number };
type TelegramChat = { id?: number };

type PreCheckoutQuery = {
  id?: string;
  from?: TelegramUser;
  currency?: string;
  total_amount?: number;
  invoice_payload?: string;
};

type SuccessfulPayment = {
  currency?: string;
  total_amount?: number;
  invoice_payload?: string;
  telegram_payment_charge_id?: string;
  provider_payment_charge_id?: string;
};

type RefundedPayment = {
  currency?: string;
  total_amount?: number;
  invoice_payload?: string;
  telegram_payment_charge_id?: string;
};

type TelegramMessage = {
  from?: TelegramUser;
  chat?: TelegramChat;
  text?: string;
  successful_payment?: SuccessfulPayment;
  refunded_payment?: RefundedPayment;
};

type TelegramUpdate = {
  pre_checkout_query?: PreCheckoutQuery;
  message?: TelegramMessage;
};

export type TelegramWebhookRepository = Pick<
  LumiRepository,
  'getOrCreatePlayer' | 'getEpisodeCheckpoint' | 'getProgress'
>;

export type TelegramWebhookDependencies = {
  webhookSecret: string;
  seasonPriceStars: number;
  readSeasonPrice?(storyId:string,seasonId:string):Promise<number|null>;
  hasReferralReward?(playerId:string,storyId:string):Promise<boolean>;
  whiteNoiseE2Enabled?:boolean;
  rosesS2E2Enabled?:boolean;
  approveRosesS2Season?(order:StarPaymentOrder,queryId:string):Promise<boolean>;
  lastOnlineS2E2Enabled?:boolean;
  hasCompletedLastOnlineS2Preview?(playerId:string):Promise<boolean>;
  approveLastOnlineS2Season?(order:StarPaymentOrder,queryId:string):Promise<boolean>;
  approveWhiteNoiseE1Rewind?(order:StarPaymentOrder,queryId:string):Promise<boolean>;
  approvePulseRewind?(order:StarPaymentOrder,queryId:string):Promise<boolean>;
  approveMemoryRewind?(order:StarPaymentOrder,queryId:string):Promise<boolean>;
  rewindPriceStars: number;
  seasonFree?: boolean;
  repository: TelegramWebhookRepository;
  store: StarPaymentStore;
  answerPreCheckout(queryId: string, ok: boolean, errorMessage?: string): Promise<void>;
  sendMessage(chatId: number, text: string): Promise<void>;
};

async function productPrice(productId: string, dependencies: TelegramWebhookDependencies): Promise<number | null> {
  if (productId === 'season-1') return currentSeasonPrice('last-online','season-1',dependencies);
  if (isSeasonProductId(productId)) {
    const key = productId.slice(SEASON_PRODUCT_PREFIX.length);
    const separator = key.lastIndexOf(':');
    if (separator <= 0) return null;
    return currentSeasonPrice(key.slice(0, separator), key.slice(separator + 1), dependencies);
  }
  if (productId.startsWith(REWIND_PRODUCT_PREFIX)) {
    const episodeId = productId.slice(REWIND_PRODUCT_PREFIX.length);
    if (episodeId in EPISODE_REWIND_TARGETS) return dependencies.rewindPriceStars;
  }
  return null;
}

function validOrder(
  order: StarPaymentOrder | null,
  playerId: string,
  currency: unknown,
  amount: unknown,
  dependencies: TelegramWebhookDependencies,
): order is StarPaymentOrder {
  if (!order || order.playerId !== playerId || order.currency !== 'XTR' || currency !== 'XTR') return false;
  const season=order.productId==='season-1'||isSeasonProductId(order.productId);
  const rewind=rewindEpisodeId(order.productId);
  return Number.isSafeInteger(order.amount)&&order.amount>0&&amount===order.amount&&
    (season ? order.amount<=10000 : Boolean(rewind)&&order.amount===dependencies.rewindPriceStars);
}

function rewindEpisodeId(productId: string): RewindEpisodeId | null {
  if (!productId.startsWith(REWIND_PRODUCT_PREFIX)) return null;
  const episodeId = productId.slice(REWIND_PRODUCT_PREFIX.length);
  return episodeId in EPISODE_REWIND_TARGETS
    ? episodeId as RewindEpisodeId
    : null;
}

async function handlePreCheckout(
  query: PreCheckoutQuery,
  dependencies: TelegramWebhookDependencies,
): Promise<Response> {
  const queryId = typeof query.id === 'string' ? query.id : '';
  const telegramUserId = Number(query.from?.id);
  const payload = typeof query.invoice_payload === 'string' ? query.invoice_payload : '';
  let ok = false;

  try {
    if (queryId && Number.isSafeInteger(telegramUserId) && telegramUserId > 0 && payload) {
      const player = await dependencies.repository.getOrCreatePlayer(telegramUserId);
      const order = await dependencies.store.findByPayload(payload);
      if(order?.productId==='season:house-of-black-roses:season-2'){
        if(validOrder(order,player.id,query.currency,query.total_amount,dependencies)){
          if(order.status==='approved'&&order.preCheckoutQueryId===queryId)ok=true;
          else if(order.status==='pending'&&dependencies.rosesS2E2Enabled===true&&player.freeAccess!==true&&!(await dependencies.store.hasPaidProduct(player.id,order.productId))&&order.amount===await productPrice(order.productId,dependencies)){
            ok=Boolean(await dependencies.approveRosesS2Season?.(order,queryId));
          }
        }
      }else if(order?.productId==='season:last-online:season-2'){
        if(validOrder(order,player.id,query.currency,query.total_amount,dependencies)){
          if(order.status==='approved'&&order.preCheckoutQueryId===queryId)ok=true;
          else if(order.status==='pending'&&dependencies.lastOnlineS2E2Enabled===true&&player.freeAccess!==true&&!(await dependencies.store.hasPaidProduct(player.id,order.productId))&&order.amount===await productPrice(order.productId,dependencies)&&await dependencies.hasCompletedLastOnlineS2Preview?.(player.id)){
            ok=Boolean(await dependencies.approveLastOnlineS2Season?.(order,queryId));
          }
        }
      }else{
      const scopedSeason=order&&isSeasonProductId(order.productId);
      const storyId=scopedSeason ? order.productId.slice(SEASON_PRODUCT_PREFIX.length).split(':')[0] : order?.productId==='season-1'?'last-online':null;
      const alreadyOwned=order&&storyId ? (storyId==='last-online'&&player.season1Owned)||
        await dependencies.store.hasPaidProduct(player.id,order.productId)||
        Boolean(storyId!=='white-noise'&&await dependencies.hasReferralReward?.(player.id,storyId)) : false;
      // A pending invoice must match today's quote. An already approved query
      // is idempotent and a subsequent successful payment uses the stored amount.
      const quoteMatches=order?.status==='approved'&&order.preCheckoutQueryId===queryId ||
        Boolean(order&&order.amount===await productPrice(order.productId,dependencies));
      const eligible=!storyId||
        (order?.status==='approved'&&order.preCheckoutQueryId===queryId)||
        ((storyId!=='white-noise'||dependencies.whiteNoiseE2Enabled===true)&&seasonPurchaseEligible(storyId,'season-1',await dependencies.repository.getProgress(player.id,storyId,'season-1')));
      if (
        eligible &&
        validOrder(order, player.id, query.currency, query.total_amount, dependencies) &&
        quoteMatches &&
        player.freeAccess !== true &&
        !alreadyOwned &&
        !(dependencies.seasonFree === true && (order.productId === 'season-1' || isSeasonProductId(order.productId))) &&
        !(order.productId === 'season-1' && player.season1Owned)
      ) {
        // WN E1 legacy rewind approval must serialize with E2 entry.
        if(order.productId==='episode-rewind:white-noise-s1-e1')ok=Boolean(await dependencies.approveWhiteNoiseE1Rewind?.(order,queryId));
        else if(/^episode-rewind:midnight-pulse-s1-e[123]$/.test(order.productId))ok=Boolean(await dependencies.approvePulseRewind?.(order,queryId));
        else if(/^episode-rewind:memory-for-two-s1-e[123]$/.test(order.productId))ok=Boolean(await dependencies.approveMemoryRewind?.(order,queryId));
        else ok=Boolean(await dependencies.store.approveOrder(order,queryId));
      }
      }
    }
  } catch {
    ok = false;
  }

  await dependencies.answerPreCheckout(
    queryId,
    ok,
    ok ? undefined : 'Не удалось подтвердить покупку. Вернитесь в LUMI и попробуйте ещё раз.',
  );
  return jsonResponse({ ok: true });
}

async function handleSuccessfulPayment(
  message: TelegramMessage,
  payment: SuccessfulPayment,
  dependencies: TelegramWebhookDependencies,
): Promise<Response> {
  const telegramUserId = Number(message.from?.id);
  const payload = typeof payment.invoice_payload === 'string' ? payment.invoice_payload : '';
  const telegramChargeId = typeof payment.telegram_payment_charge_id === 'string'
    ? payment.telegram_payment_charge_id
    : '';
  const providerChargeId = typeof payment.provider_payment_charge_id === 'string'
    ? payment.provider_payment_charge_id
    : '';

  if (!Number.isSafeInteger(telegramUserId) || telegramUserId <= 0 || !payload || !telegramChargeId) {
    return jsonResponse({ error: 'INVALID_SUCCESSFUL_PAYMENT' }, 400);
  }

  const player = await dependencies.repository.getOrCreatePlayer(telegramUserId);
  const order = await dependencies.store.findByPayload(payload);
  if (!validOrder(order, player.id, payment.currency, payment.total_amount, dependencies)) {
    return jsonResponse({ error: 'PAYMENT_MISMATCH' }, 400);
  }

  if(order.productId==='season:house-of-black-roses:season-2'||order.productId==='season:last-online:season-2'){
    if(order.status!=='approved'&&order.status!=='paid')return jsonResponse({error:'PAYMENT_NOT_APPROVED'},409);
    if(order.status==='paid'){
      if(order.telegramPaymentChargeId!==telegramChargeId)return jsonResponse({error:'PAYMENT_STATE_CONFLICT'},409);
      if(order.fulfilledAt)return jsonResponse({ok:true});
    }
  }
  await dependencies.store.markPaid(order, telegramChargeId, providerChargeId);
  const paidOrder = await dependencies.store.findByPayload(payload);
  if (!paidOrder || paidOrder.status !== 'paid') {
    return jsonResponse({ error: 'PAYMENT_STATE_CONFLICT' }, 409);
  }
  if (paidOrder.fulfilledAt) return jsonResponse({ ok: true });

  if (paidOrder.productId === 'season-1') {
    await dependencies.store.setSeasonOwned(player.id, true);
    await dependencies.store.markFulfilled(paidOrder);
  } else if (isSeasonProductId(paidOrder.productId)) {
    await dependencies.store.markFulfilled(paidOrder);
  } else {
    const input = await episodeRewindInput(player.id, rewindEpisodeId(paidOrder.productId)!, dependencies.repository);
    await dependencies.store.fulfillEpisodeRewind(paidOrder, input);
  }
  return jsonResponse({ ok: true });
}

async function handleRefund(
  message: TelegramMessage,
  refund: RefundedPayment,
  dependencies: TelegramWebhookDependencies,
): Promise<Response> {
  const telegramUserId = Number(message.from?.id);
  const payload = typeof refund.invoice_payload === 'string' ? refund.invoice_payload : '';
  const telegramChargeId = typeof refund.telegram_payment_charge_id === 'string'
    ? refund.telegram_payment_charge_id
    : '';

  if (!Number.isSafeInteger(telegramUserId) || telegramUserId <= 0 || !payload || !telegramChargeId) {
    return jsonResponse({ error: 'INVALID_REFUND' }, 400);
  }

  const player = await dependencies.repository.getOrCreatePlayer(telegramUserId);
  const order = await dependencies.store.findByPayload(payload);
  if (
    !order ||
    order.playerId !== player.id ||
    order.currency !== 'XTR' ||
    refund.currency !== 'XTR' ||
    order.amount !== refund.total_amount ||
    order.telegramPaymentChargeId !== telegramChargeId
  ) {
    return jsonResponse({ error: 'REFUND_MISMATCH' }, 400);
  }

  await dependencies.store.markRefunded(order, telegramChargeId);
  if (order.productId === 'season-1') {
    const stillOwned = await dependencies.store.hasPaidSeason(player.id);
    await dependencies.store.setSeasonOwned(player.id, stillOwned);
  }
  return jsonResponse({ ok: true });
}

async function handlePaySupport(
  message: TelegramMessage,
  dependencies: TelegramWebhookDependencies,
): Promise<Response> {
  const telegramUserId = Number(message.from?.id);
  const chatId = Number(message.chat?.id);
  const text = typeof message.text === 'string' ? message.text : '';
  const details = text.replace(/^\/paysupport(?:@\w+)?/i, '').trim();

  if (!Number.isSafeInteger(telegramUserId) || telegramUserId <= 0 || !Number.isSafeInteger(chatId)) {
    return jsonResponse({ error: 'INVALID_SUPPORT_MESSAGE' }, 400);
  }

  if (!details) {
    await dependencies.sendMessage(
      chatId,
      'Опишите проблему после команды, например: /paysupport Оплата прошла, но доступ не открылся.',
    );
    return jsonResponse({ ok: true });
  }

  await dependencies.store.createSupportRequest(telegramUserId, details.slice(0, 2000));
  await dependencies.sendMessage(
    chatId,
    'Запрос по оплате получен. Мы проверим транзакцию и ответим в Telegram.',
  );
  return jsonResponse({ ok: true });
}

export async function handleTelegramWebhook(
  request: Request,
  dependencies: TelegramWebhookDependencies,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const receivedSecret = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
  if (!receivedSecret || !constantTimeTextEqual(receivedSecret, dependencies.webhookSecret)) {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  }

  let update: TelegramUpdate;
  try {
    update = await request.json() as TelegramUpdate;
  } catch {
    return jsonResponse({ error: 'INVALID_UPDATE' }, 400);
  }

  if (update.pre_checkout_query) {
    return handlePreCheckout(update.pre_checkout_query, dependencies);
  }

  const message = update.message;
  if (message?.successful_payment) {
    return handleSuccessfulPayment(message, message.successful_payment, dependencies);
  }
  if (message?.refunded_payment) {
    return handleRefund(message, message.refunded_payment, dependencies);
  }
  if (typeof message?.text === 'string' && /^\/paysupport(?:@\w+)?(?:\s|$)/i.test(message.text)) {
    return handlePaySupport(message, dependencies);
  }

  return jsonResponse({ ok: true });
}

export function createWhiteNoiseE1RewindPreapproval(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(order:StarPaymentOrder,queryId:string):Promise<boolean>=>{
  if(order.productId!=='episode-rewind:white-noise-s1-e1'||order.amount!==49)return false;
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_white_noise_e1_rewind_preapprove',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_payment_id:order.id,p_player_id:order.playerId,p_query_id:queryId})});
  if(!response.ok)throw Error('WHITE_NOISE_E1_PREAPPROVAL_UNAVAILABLE');
  return (await response.json())===true;
 };
}

export function createPulseE4RewindPreapproval(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(order:StarPaymentOrder,queryId:string):Promise<boolean>=>{
  if(!/^episode-rewind:midnight-pulse-s1-e[123]$/.test(order.productId)||order.amount!==49)return false;
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_pulse_e4_rewind_preapprove',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_payment_id:order.id,p_player_id:order.playerId,p_query_id:queryId})});
  if(!response.ok)throw Error('PULSE_E4_REWIND_PREAPPROVAL_UNAVAILABLE');
  return (await response.json())===true;
 };
}

export function createMemoryE4RewindPreapproval(url:string,key:string,fetcher:typeof fetch=fetch){
 return async(order:StarPaymentOrder,queryId:string):Promise<boolean>=>{
  if(!/^episode-rewind:memory-for-two-s1-e[123]$/.test(order.productId)||order.amount!==49)return false;
  const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/lumi_memory_e4_rewind_preapprove',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_payment_id:order.id,p_player_id:order.playerId,p_query_id:queryId})});
  if(!response.ok)throw Error('MEMORY_E4_REWIND_PREAPPROVAL_UNAVAILABLE');
  return (await response.json())===true;
 };
}
