import { episodeRewindInput, handleCreateEpisodeRewindInvoice, handleCreateSeasonInvoice, handlePaymentStatus, type PaymentDependencies } from './routes/payments.ts';
import { handleTelegramWebhook, type TelegramWebhookDependencies } from './routes/telegram-webhook.ts';
import type { StarPaymentOrder, StarPaymentStore } from '../_shared/payments.ts';
import type { SaveProgressInput } from '../_shared/repository.ts';

const BOT_TOKEN = '123456789:test_token_for_lumi';
const NOW = 1_800_000_000;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function keyArrayBuffer(key: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(key.byteLength);
  copy.set(key);
  return copy.buffer;
}

async function hmac(key: Uint8Array, value: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', keyArrayBuffer(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value)));
}

async function validInitData(userId = 555111): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(NOW - 30),
    user: JSON.stringify({ id: userId, first_name: 'Лера' }),
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + '=' + value)
    .join('\n');
  const secretKey = await hmac(new TextEncoder().encode('WebAppData'), BOT_TOKEN);
  const signature = await hmac(secretKey, dataCheckString);
  params.set('hash', [...signature].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
  return params.toString();
}

function order(overrides: Partial<StarPaymentOrder> = {}): StarPaymentOrder {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    playerId: 'player-555111',
    productId: 'season-1',
    currency: 'XTR',
    amount: 149,
    invoicePayload: 'lumi:s1:11111111-1111-4111-8111-111111111111',
    status: 'pending',
    createdAt: '2026-10-03T00:00:00.000Z',
    ...overrides,
  };
}

function storeMock(current = order()): StarPaymentStore & {
  ownership: boolean;
  paidCalls: number;
  support: string[];
} {
  let value: StarPaymentOrder | null = current;
  return {
    ownership: false,
    paidCalls: 0,
    support: [],
    async createOrder(playerId, productId, amount) {
      return value ?? order({ playerId, productId, amount, invoicePayload: 'lumi:' + productId + ':new' });
    },
    async findByPayload(payload) { return value?.invoicePayload === payload ? value : null; },
    async approveOrder(existing, queryId) {
      value = { ...existing, status: 'approved', preCheckoutQueryId: queryId };
      return value;
    },
    async markPaid(existing, charge, provider) {
      this.paidCalls += 1;
      value = { ...existing, status: 'paid', telegramPaymentChargeId: charge, providerPaymentChargeId: provider, paidAt: 'now' };
      return true;
    },
    async markRefunded(existing) {
      value = { ...existing, status: 'refunded', refundedAt: 'now' };
      return true;
    },
    async markFulfilled(existing) {
      value = { ...existing, fulfilledAt: 'now' };
      return true;
    },
    async fulfillEpisodeRewind(existing, input) {
      value = { ...existing, fulfilledAt: 'now' };
      return Boolean(input.episodeId && input.sceneId);
    },
    async hasPaidProduct(_playerId, productId) { return value?.status === 'paid' && value.productId === productId; },
    async hasPaidSeason() { return value?.status === 'paid'; },
    async setSeasonOwned(_playerId, owned) { this.ownership = owned; },
    async createSupportRequest(_userId, messageText) { this.support.push(messageText); },
  };
}

function paymentDependencies(store: StarPaymentStore): PaymentDependencies {
  return {
    botToken: BOT_TOKEN,
    nowSeconds: NOW,
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: {
      async getOrCreatePlayer(telegramUserId) {
        return { id: 'player-' + telegramUserId, telegramUserId, season1Owned: false, createdAt: 'now' };
      },
      async saveProgress(playerId, input) { return { playerId, ...input, updatedAt: 'now' }; },
      async getProgress(playerId,storyId,seasonId) {
        return {
          playerId,
          storyId,
          seasonId,
          episodeId: storyId==='house-of-black-roses'?'house-of-black-roses-s1-e1':'last-online-s1-e2',
          sceneId: storyId==='house-of-black-roses'?'gothic_ep1_end':'ep2_end',
          junhoScore: 6,
          taeyunScore: 8,
          truthScore: 5,
          riskScore: 5,
          flags: {},
          updatedAt: 'now',
        };
      },
      async getEpisodeCheckpoint(playerId, storyId, seasonId, episodeId) {
        return {
          playerId,
          storyId,
          seasonId,
          episodeId,
          sceneId: episodeId === 'last-online-s1-e2' ? 'ep2_morning' : 'ep1_arrival',
          junhoScore: episodeId === 'last-online-s1-e2' ? 6 : 0,
          taeyunScore: 0,
          truthScore: episodeId === 'last-online-s1-e2' ? 1 : 0,
          riskScore: 0,
          flags: {},
          updatedAt: 'now',
        };
      },
    },
    store,
    telegram: {
      async ensureWebhook() {},
      async createInvoiceLink() { return 'https://t.me/$invoice'; },
    },
  };
}

Deno.test('Stars invoice is created only for verified Telegram player', async () => {
  const store = storeMock();
  const bad = await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice', { method: 'POST' }), paymentDependencies(store));
  assert(bad.status === 401, 'missing initData must be rejected');

  const good = await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice', {
    method: 'POST',
    headers: { 'X-Telegram-Init-Data': await validInitData() },
  }), paymentDependencies(store));
  assert(good.status === 200, 'verified invoice request failed');
  const payload = await good.json();
  assert(payload.invoiceUrl === 'https://t.me/$invoice', 'invoice link missing');
  assert(payload.priceStars === 149, 'wrong Stars price');
});

Deno.test('payment status returns server-owned entitlement', async () => {
  const store = storeMock();
  const deps = paymentDependencies(store);
  deps.repository = {
    ...deps.repository,
    async getOrCreatePlayer(telegramUserId) {
      return { id: 'player-' + telegramUserId, telegramUserId, season1Owned: true, createdAt: 'now' };
    },
  };
  const response = await handlePaymentStatus(new Request('https://example.test/payments/status', {
    headers: { 'X-Telegram-Init-Data': await validInitData() },
  }), deps);
  const payload = await response.json();
  assert(payload.season1Owned === true, 'ownership was not returned');
});

Deno.test('free season opens access without creating a payment or permanent purchase', async () => {
  const store = storeMock();
  let charged = false;
  store.createOrder = async () => { charged = true; return order(); };
  const deps = { ...paymentDependencies(store), seasonFree: true };
  const headers = { 'X-Telegram-Init-Data': await validInitData() };
  const invoice = await (await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice', { method: 'POST', headers }), deps)).json();
  const status = await (await handlePaymentStatus(new Request('https://example.test/payments/status', { headers }), deps)).json();
  assert(invoice.season1Owned && invoice.priceStars === 0 && !invoice.invoiceUrl, 'free season must bypass invoice');
  assert(status.season1Owned && status.priceStars === 0 && status.episodeRewindPriceStars === 49, 'public free season must not grant free rewinds');
  assert(!charged && !store.ownership, 'temporary free access must not create payment or permanent ownership');
});

Deno.test('personal free access survives end of public promotion and rewinds from the trusted checkpoint', async () => {
  const base = paymentDependencies(storeMock());
  const saved: SaveProgressInput[] = [];
  const deps = {
    ...base,
    seasonFree: false,
    repository: {
      ...base.repository,
      async getOrCreatePlayer(id: number) { return { ...await base.repository.getOrCreatePlayer(id), freeAccess: true }; },
      async saveProgress(playerId: string, input: SaveProgressInput) { saved.push(input); return { playerId, ...input, updatedAt: 'now' }; },
    },
    telegram: {
      async ensureWebhook() { throw new Error('free access must not contact Telegram payments'); },
      async createInvoiceLink() { throw new Error('free access must not create invoice'); },
    },
  };
  const headers = { 'X-Telegram-Init-Data': await validInitData() };
  const status = await (await handlePaymentStatus(new Request('https://example.test/payments/status', { headers }), deps)).json();
  assert(status.season1Owned && status.priceStars === 0 && status.episodeRewindPriceStars === 0, 'personal access must be free independently of promotion');
  const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST', headers, body: JSON.stringify({ episodeId: 'last-online-s1-e2', allowFreeRewind: true, junhoScore: 999, flags: { forged: true } }),
  }), deps);
  const payload = await response.json();
  assert(response.status === 200 && payload.applied && payload.priceStars === 0 && !payload.invoiceUrl, 'free rewind did not apply');
  assert(saved.length === 1 && saved[0].sceneId === 'ep2_morning' && saved[0].junhoScore === 6 && saved[0].truthScore === 1 && !saved[0].flags.forged, 'rewind must restore trusted previous-episode state');
  const legacy = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST', headers, body: JSON.stringify({ episodeId: 'last-online-s1-e2' }),
  }), deps);
  assert(legacy.status === 409 && saved.length === 1, 'old clients must reload before a free rewind can mutate progress');
});

Deno.test('public free season cannot be used to forge a free personal rewind', async () => {
  const deps = { ...paymentDependencies(storeMock()), seasonFree: true };
  const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST', headers: { 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ episodeId: 'last-online-s1-e1', freeAccess: true, priceStars: 0 }),
  }), deps);
  const payload = await response.json();
  assert(payload.priceStars === 49 && payload.invoiceUrl && !payload.applied, 'client must not grant itself free rewinds');
});

Deno.test('old season invoices are rejected at pre-checkout while the season is free', async () => {
  const store = storeMock();
  let approved: boolean | undefined;
  const deps = {
    webhookSecret: 'secret', seasonPriceStars: 149, rewindPriceStars: 49, seasonFree: true,
    repository: paymentDependencies(store).repository, store,
    async answerPreCheckout(_id: string, ok: boolean) { approved = ok; },
    async sendMessage() {},
  };
  await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'secret' },
    body: JSON.stringify({ pre_checkout_query: { id: 'old-invoice', from: { id: 555111 }, currency: 'XTR', total_amount: 149, invoice_payload: order().invoicePayload } }),
  }), deps);
  assert(approved === false, 'old invoice must not charge for free season');
});

Deno.test('pre-checkout validates player, amount and order before approval', async () => {
  const store = storeMock();
  let answeredId = '';
  let answeredOk = false;
  const deps: TelegramWebhookDependencies = {
    webhookSecret: 'secret',
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: {
      ...paymentDependencies(store).repository,
    },
    store,
    async answerPreCheckout(id, ok) { answeredId = id; answeredOk = ok; },
    async sendMessage() {},
  };
  const response = await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'secret' },
    body: JSON.stringify({
      pre_checkout_query: {
        id: 'pcq-1',
        from: { id: 555111 },
        currency: 'XTR',
        total_amount: 149,
        invoice_payload: order().invoicePayload,
      },
    }),
  }), deps);
  assert(response.status === 200, 'pre-checkout webhook failed');
  assert(answeredOk && answeredId === 'pcq-1', 'pre-checkout was not approved');
});

Deno.test('successful_payment grants season ownership after charge is recorded', async () => {
  const store = storeMock(order({ status: 'approved', preCheckoutQueryId: 'pcq-1' }));
  const deps: TelegramWebhookDependencies = {
    webhookSecret: 'secret',
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: {
      ...paymentDependencies(store).repository,
    },
    store,
    async answerPreCheckout() {},
    async sendMessage() {},
  };
  const response = await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'secret' },
    body: JSON.stringify({
      message: {
        from: { id: 555111 },
        successful_payment: {
          currency: 'XTR',
          total_amount: 149,
          invoice_payload: order().invoicePayload,
          telegram_payment_charge_id: 'charge-1',
          provider_payment_charge_id: '',
        },
      },
    }),
  }), deps);
  assert(response.status === 200, 'successful payment webhook failed');
  assert(store.paidCalls === 1, 'charge was not recorded');
  assert(store.ownership === true, 'season entitlement was not granted');
});

Deno.test('episode rewind invoice uses its own Stars product and price', async () => {
  const rewindOrder = order({
    productId: 'episode-rewind:last-online-s1-e1',
    amount: 49,
    invoicePayload: 'lumi:episode-rewind:last-online-s1-e1:11111111-1111-4111-8111-111111111111',
  });
  const store = storeMock(rewindOrder);
  const deps = paymentDependencies(store);
  const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ episodeId: 'last-online-s1-e1' }),
  }), deps);
  assert(response.status === 200, 'rewind invoice request failed');
  const payload = await response.json();
  assert(payload.priceStars === 49, 'wrong rewind Stars price');
  assert(payload.episodeId === 'last-online-s1-e1', 'wrong rewind episode');
});

Deno.test('successful rewind payment resets canonical progress to the paid episode start', async () => {
  const rewindOrder = order({
    productId: 'episode-rewind:last-online-s1-e1',
    amount: 49,
    invoicePayload: 'lumi:episode-rewind:last-online-s1-e1:11111111-1111-4111-8111-111111111111',
    status: 'approved',
    preCheckoutQueryId: 'pcq-rewind',
  });
  const store = storeMock(rewindOrder);
  let savedScene = '';
  let savedEpisode = '';
  const baseStore = store;
  const rewindStore: StarPaymentStore = {
    ...baseStore,
    async fulfillEpisodeRewind(existing, input) {
      savedEpisode = input.episodeId;
      savedScene = input.sceneId;
      return baseStore.fulfillEpisodeRewind(existing, input);
    },
  };
  const deps: TelegramWebhookDependencies = {
    webhookSecret: 'secret',
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: {
      ...paymentDependencies(store).repository,
    },
    store: rewindStore,
    async answerPreCheckout() {},
    async sendMessage() {},
  };
  const response = await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'secret' },
    body: JSON.stringify({
      message: {
        from: { id: 555111 },
        successful_payment: {
          currency: 'XTR',
          total_amount: 49,
          invoice_payload: rewindOrder.invoicePayload,
          telegram_payment_charge_id: 'charge-rewind',
          provider_payment_charge_id: '',
        },
      },
    }),
  }), deps);
  assert(response.status === 200, 'rewind successful payment webhook failed');
  assert(savedEpisode === 'last-online-s1-e1', 'rewind saved wrong episode');
  assert(savedScene === 'ep1_arrival', 'rewind did not reset to episode start');
  assert(store.ownership === false, 'rewind must not grant season ownership');
});

Deno.test('/paysupport accepts a payment support request through the bot webhook', async () => {
  const store = storeMock();
  let reply = '';
  const deps: TelegramWebhookDependencies = {
    webhookSecret: 'secret',
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: {
      ...paymentDependencies(store).repository,
    },
    store,
    async answerPreCheckout() {},
    async sendMessage(_chatId, text) { reply = text; },
  };
  const response = await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'secret' },
    body: JSON.stringify({
      message: {
        from: { id: 555111 },
        chat: { id: 555111 },
        text: '/paysupport Оплата прошла, доступ не открылся',
      },
    }),
  }), deps);
  assert(response.status === 200, 'support webhook failed');
  assert(store.support.length === 1, 'support request was not stored');
  assert(reply.includes('получен'), 'support acknowledgement was not sent');
});

Deno.test('Episode 3 progress permits rewinding completed earlier episodes and its own completed chapter', async () => {
  for (const [target, sceneId, wanted] of [
    ['last-online-s1-e1', 'ep3_elevator', 200],
    ['last-online-s1-e2', 'ep3_elevator', 200],
    ['last-online-s1-e3', 'ep3_elevator', 409],
    ['last-online-s1-e3', 'ep3_end', 200],
  ] as const) {
    const deps = paymentDependencies(storeMock(order({ productId: 'episode-rewind:' + target, amount: 49 })));
    const getProgress = deps.repository.getProgress;
    deps.repository.getProgress = async (...args) => ({ ...(await getProgress(...args))!, episodeId: 'last-online-s1-e3', sceneId });
    const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() }, body: JSON.stringify({ episodeId: target }),
    }), deps);
    assert(response.status === wanted, `${target} from ${sceneId}: expected ${wanted}, got ${response.status}`);
  }
});

Deno.test('Episode 4 progress permits rewinding completed earlier episodes and its own completed chapter', async () => {
  for (const [target, sceneId, wanted] of [
    ['last-online-s1-e1', 'ep4_morning', 200],
    ['last-online-s1-e2', 'ep4_morning', 200],
    ['last-online-s1-e3', 'ep4_morning', 200],
    ['last-online-s1-e4', 'ep4_morning', 409],
    ['last-online-s1-e4', 'ep4_end', 200],
  ] as const) {
    const deps = paymentDependencies(storeMock(order({ productId: 'episode-rewind:' + target, amount: 49 })));
    const getProgress = deps.repository.getProgress;
    deps.repository.getProgress = async (...args) => ({ ...(await getProgress(...args))!, episodeId: 'last-online-s1-e4', sceneId });
    const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() }, body: JSON.stringify({ episodeId: target }),
    }), deps);
    assert(response.status === wanted, `${target} from ${sceneId}: expected ${wanted}, got ${response.status}`);
  }
});


Deno.test('Episode 5 progress permits rewinding its completed chapter from every ending', async () => {
  for (const [sceneId, wanted] of [
    ['ep5_morning', 409],
    ['ep5_end_junho', 200],
    ['ep5_end_taeyun', 200],
    ['ep5_end_self', 200],
  ] as const) {
    const target = 'last-online-s1-e5';
    const deps = paymentDependencies(storeMock(order({ productId: 'episode-rewind:' + target, amount: 49 })));
    const getProgress = deps.repository.getProgress;
    deps.repository.getProgress = async (...args) => ({ ...(await getProgress(...args))!, episodeId: target, sceneId });
    const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
      body: JSON.stringify({ episodeId: target }),
    }), deps);
    assert(response.status === wanted, `${target} from ${sceneId}: expected ${wanted}, got ${response.status}`);
  }
});

Deno.test('Black Roses completed episodes use the shared replay flow', async () => {
  const target = 'house-of-black-roses-s1-e1';
  let createdProduct = '';
  const store = storeMock(order({
    productId: 'episode-rewind:' + target,
    amount: 49,
    invoicePayload: 'lumi:episode-rewind:house-of-black-roses-s1-e1:rewind',
  }));
  store.createOrder = async (playerId, productId, amount) => {
    createdProduct = productId;
    return order({
      playerId,
      productId,
      amount,
      invoicePayload: 'lumi:' + productId + ':rewind',
    });
  };
  const deps = paymentDependencies(store);
  deps.repository = {
    ...deps.repository,
    async getProgress(playerId, storyId, seasonId) {
      assert(storyId === 'house-of-black-roses' && seasonId === 'season-1', 'rewind read wrong story scope');
      return {
        playerId,
        storyId,
        seasonId,
        episodeId: 'house-of-black-roses-s1-e2',
        sceneId: 'gothic_ep2_after_portrait',
        junhoScore: 2,
        taeyunScore: 0,
        truthScore: 4,
        riskScore: 2,
        flags: { gothic_gallery_choice: 'alone' },
        updatedAt: 'now',
      };
    },
  };

  const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ episodeId: target }),
  }), deps);
  const payload = await response.json();

  assert(response.status === 200, 'Black Roses rewind invoice failed');
  assert(payload.priceStars === 49 && payload.invoiceUrl, 'Black Roses rewind must use shared 49 Stars price');
  assert(createdProduct === 'episode-rewind:' + target, 'Black Roses rewind product was not scoped to its episode');
});

Deno.test('Black Roses episode 2 replay restores its trusted checkpoint', async () => {
  const target = 'house-of-black-roses-s1-e2';
  const store = storeMock(order({ productId: 'episode-rewind:' + target, amount: 49 }));
  const deps = paymentDependencies(store);
  deps.repository = {
    ...deps.repository,
    async getProgress(playerId, storyId, seasonId) {
      return {
        playerId,
        storyId,
        seasonId,
        episodeId: target,
        sceneId: 'gothic_ep2_end',
        junhoScore: 8,
        taeyunScore: 3,
        truthScore: 11,
        riskScore: 6,
        flags: { changed_inside_episode: true },
        updatedAt: 'now',
      };
    },
    async getEpisodeCheckpoint(playerId, storyId, seasonId, episodeId) {
      assert(storyId === 'house-of-black-roses' && seasonId === 'season-1', 'checkpoint read wrong story scope');
      assert(episodeId === target, 'checkpoint read wrong episode');
      return {
        playerId,
        storyId,
        seasonId,
        episodeId,
        sceneId: 'gothic_ep2_after_portrait',
        junhoScore: 2,
        taeyunScore: 0,
        truthScore: 4,
        riskScore: 2,
        flags: { gothic_gallery_choice: 'alone' },
        updatedAt: 'now',
      };
    },
  };

  const response = await handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ episodeId: target }),
  }), deps);
  assert(response.status === 200, 'completed Black Roses episode 2 must be replayable');
});

Deno.test('season invoice product is scoped to the selected story', async () => {
  const store = storeMock();
  let createdProduct = '';
  store.createOrder = async (playerId, productId, amount) => {
    createdProduct = productId;
    return order({
      playerId,
      productId,
      amount,
      invoicePayload: 'lumi:' + productId + ':scoped',
    });
  };
  const response = await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': await validInitData() },
    body: JSON.stringify({ storyId: 'house-of-black-roses', seasonId: 'season-1' }),
  }), paymentDependencies(store));
  const payload = await response.json();
  assert(response.status === 200, 'scoped season invoice failed');
  assert(createdProduct === 'season:house-of-black-roses:season-1', 'season product was not scoped to the story');
  assert(payload.priceStars === 249 && payload.invoiceUrl, 'scoped invoice response is incomplete');
});


Deno.test('Black Roses pre-checkout requires the story-specific 249 Stars price', async () => {
  const blackRosesOrder = order({
    productId: 'season:house-of-black-roses:season-1',
    amount: 249,
    invoicePayload: 'lumi:season:house-of-black-roses:season-1:11111111-1111-4111-8111-111111111111',
  });
  const store = storeMock(blackRosesOrder);
  let approved: boolean | undefined;
  const deps: TelegramWebhookDependencies = {
    webhookSecret: 'secret',
    seasonPriceStars: 149,
    rewindPriceStars: 49,
    repository: paymentDependencies(store).repository,
    store,
    async answerPreCheckout(_id, ok) { approved = ok; },
    async sendMessage() {},
  };
  const headers = { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'secret' };

  await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers,
    body: JSON.stringify({ pre_checkout_query: {
      id: 'black-roses-good',
      from: { id: 555111 },
      currency: 'XTR',
      total_amount: 249,
      invoice_payload: blackRosesOrder.invoicePayload,
    } }),
  }), deps);
  assert(approved === true, '249 Stars Black Roses payment must be approved');

  approved = undefined;
  const freshStore = storeMock(order({ ...blackRosesOrder, id: '22222222-2222-4222-8222-222222222222', status: 'pending' }));
  deps.store = freshStore;
  await handleTelegramWebhook(new Request('https://example.test/telegram/webhook', {
    method: 'POST',
    headers,
    body: JSON.stringify({ pre_checkout_query: {
      id: 'black-roses-old-price',
      from: { id: 555111 },
      currency: 'XTR',
      total_amount: 149,
      invoice_payload: blackRosesOrder.invoicePayload,
    } }),
  }), deps);
  assert(approved === false, 'old 149 Stars Black Roses price must be rejected');
});


Deno.test('new Black Roses chapters restore scoped entry snapshots, never zero or current ending state', async () => {
  const starts = [
    ['house-of-black-roses-s1-e3', 'gothic_ep3_reflection'],
    ['house-of-black-roses-s1-e4', 'gothic_ep4_anniversary'],
    ['house-of-black-roses-s1-e5', 'gothic_ep5_voice'],
  ] as const;
  for (const [episodeId, startSceneId] of starts) {
    const restored = await episodeRewindInput('player', episodeId, {
      async getEpisodeCheckpoint(playerId, storyId, seasonId, targetEpisodeId) {
        assert(playerId === 'player' && storyId === 'house-of-black-roses' && seasonId === 'season-1' && targetEpisodeId === episodeId, 'wrong checkpoint scope');
        return { playerId, storyId, seasonId, episodeId, sceneId: startSceneId, junhoScore: 7, taeyunScore: 4, truthScore: 12, riskScore: 1, flags: { gothic_gallery_choice: 'alone', prior_choice: true }, updatedAt: 'now' };
      },
    });
    assert(restored.episodeId === episodeId && restored.sceneId === startSceneId, 'wrong rewind scene');
    assert(restored.storyId === 'house-of-black-roses' && restored.junhoScore === 7 && restored.taeyunScore === 4 && restored.truthScore === 12 && restored.riskScore === 1 && restored.flags.prior_choice === true, 'checkpoint state lost');
  }
});

Deno.test('Memory unpriced season cannot create invoices, normal rewind rule remains', async()=>{
 const store=storeMock();
 const deps=paymentDependencies(store);
 const init=await validInitData();
 const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId=memory-for-two&seasonId=season-1',{headers:{'X-Telegram-Init-Data':init}}),deps);
 assert(status.status===200,'pilot status should work');
 const result=await status.json();
 assert(result.season1Owned===false && result.priceStars===0 && result.seasonSaleAvailable===false && result.episodeRewindPriceStars===49,'no paid season ownership or price; existing replay price');
 const invoice=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify({storyId:'memory-for-two',seasonId:'season-1'})}),deps);
 assert(invoice.status===409,'unpriced season must not create invoice');
 const reset=await episodeRewindInput('player-555111','memory-for-two-s1-e1' as Parameters<typeof episodeRewindInput>[1],deps.repository);
 assert(reset.storyId==='memory-for-two' && reset.sceneId==='mem_ep1_city' && reset.junhoScore===0 && Object.keys(reset.flags).length===0,'story-scoped reset');
});

Deno.test('referral gift opens only its awarded season, does not create an invoice or charge', async () => {
  const deps=paymentDependencies(storeMock());
  deps.hasReferralReward=async (_id,storyId)=>storyId==='house-of-black-roses';
  const headers={'X-Telegram-Init-Data':await validInitData(),'Content-Type':'application/json'};
  const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId=house-of-black-roses&seasonId=season-1',{headers}),deps);
  const bonus=await status.json();
  assert(bonus.season1Owned===true&&bonus.priceStars===0&&bonus.episodeRewindPriceStars===49,'gift is scoped, rewind still paid');
  const ordinary=await (await handlePaymentStatus(new Request('https://example.test/payments/status',{headers}),deps)).json();
  assert(ordinary.season1Owned===false&&ordinary.priceStars===149,'other story remains paid');
  deps.telegram.createInvoiceLink=async()=>{throw new Error('must not create invoice');};
  const invoice=await (await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-1'})}),deps)).json();
  assert(invoice.season1Owned===true&&invoice.priceStars===0&&!invoice.invoiceUrl,'gift bypasses invoice');
});

Deno.test('Midnight Pulse unpriced season cannot create invoices, normal rewind rule remains', async()=>{
 const store=storeMock();
 const deps=paymentDependencies(store);
 const init=await validInitData();
 const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId=midnight-pulse&seasonId=season-1',{headers:{'X-Telegram-Init-Data':init}}),deps);
 assert(status.status===200,'pilot status should work');
 const result=await status.json();
 assert(result.season1Owned===false && result.priceStars===0 && result.seasonSaleAvailable===false && result.episodeRewindPriceStars===49,'no paid season ownership or price; existing replay price');
 const invoice=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':init},body:JSON.stringify({storyId:'midnight-pulse',seasonId:'season-1'})}),deps);
 assert(invoice.status===409,'unpriced season must not create invoice');
 const reset=await episodeRewindInput('player-555111','midnight-pulse-s1-e1' as Parameters<typeof episodeRewindInput>[1],deps.repository);
 assert(reset.storyId==='midnight-pulse' && reset.sceneId==='cold_open' && reset.junhoScore===0 && Object.keys(reset.flags).length===0,'story-scoped reset');
});

Deno.test('configured season price is read server-side once and used for the invoice', async()=>{
 const store=storeMock();
 let stored=0, telegram=0, reads=0;
 store.createOrder=async(playerId,productId,amount)=>{stored=amount;return order({playerId,productId,amount});};
 const deps={...paymentDependencies(store),readSeasonPrice:async(storyId:string,seasonId:string)=>{reads++;assert(storyId==='house-of-black-roses'&&seasonId==='season-1','scope');return 399;}};
 deps.telegram.createInvoiceLink=async(_payload,amount)=>{telegram=amount;return 'https://t.me/$invoice';};
 const response=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':await validInitData()},body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-1',priceStars:1})}),deps);
 const body=await response.json();
 assert(response.status===200&&body.priceStars===399&&stored===399&&telegram===399&&reads===1,'configured price must be authoritative and consistent');
});

Deno.test('new season price rejects a stale pending checkout, but fulfils a previously approved amount',async()=>{
 const existing=order({productId:'season:house-of-black-roses:season-1',amount:249,status:'pending'});
 const store=storeMock(existing);let approved: boolean|undefined;
 const deps={webhookSecret:'secret',seasonPriceStars:149,rewindPriceStars:49,repository:paymentDependencies(store).repository,store,readSeasonPrice:async()=>399,answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
 const headers={'X-Telegram-Bot-Api-Secret-Token':'secret'};
 const checkout=new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({pre_checkout_query:{id:'stale',from:{id:555111},currency:'XTR',total_amount:249,invoice_payload:existing.invoicePayload}})});
 await handleTelegramWebhook(checkout,deps);
 assert(approved===false,'pending checkout with changed price must not be approved');
 const paidStore=storeMock({...existing,status:'approved',preCheckoutQueryId:'previously-approved'});
 const result=await handleTelegramWebhook(new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({message:{from:{id:555111},successful_payment:{currency:'XTR',total_amount:249,invoice_payload:existing.invoicePayload,telegram_payment_charge_id:'valid-charge'}}})}),{...deps,store:paidStore});
 assert(result.status===200&&paidStore.paidCalls===1&&await paidStore.hasPaidProduct(existing.playerId,existing.productId),'approved payment at old order amount must be fulfilled');
});

import {handleAdminPrices,type SeasonPriceRow,type SeasonPriceStore} from './routes/admin-prices.ts';
Deno.test('admin price routes reject unsigned and ordinary users before reading or writing',async()=>{
 let touched=0;
 const store={list:async()=>{touched++;return[];},update:async()=>{touched++;return null;},readPrice:async()=>{touched++;return 149;}};
 const deps={botToken:BOT_TOKEN,nowSeconds:NOW,authorize:async(id:number)=>id===555111,store};
 for(const [method,headers,status] of [['GET',{},401],['PUT',{'X-Telegram-Init-Data':await validInitData(555112)},403]] as const){
  const res=await handleAdminPrices(new Request('https://example.test/admin/prices',{method,headers, ...(method==='PUT'?{body:JSON.stringify({storyId:'last-online',seasonId:'season-1',priceStars:777,version:1})}:{})}),deps);
  assert(res.status===status,'admin authorization required');
 }
 assert(touched===0,'unauthorized access touched storage');
});
Deno.test('admin stores early sale price and keeps season two locked before chapter two; stale and invalid writes rejected',async()=>{
 let rows:SeasonPriceRow[]=[
  {storyId:'last-online',seasonId:'season-1',priceStars:149,version:1},
  {storyId:'last-online',seasonId:'season-2',priceStars:null,version:1},
  {storyId:'house-of-black-roses',seasonId:'season-1',priceStars:249,version:1},
  {storyId:'memory-for-two',seasonId:'season-1',priceStars:null,version:1},
  {storyId:'midnight-pulse',seasonId:'season-1',priceStars:null,version:1}
 ];
 let updates=0;
 const store:SeasonPriceStore={list:async()=>rows,readPrice:async()=>149,update:async(storyId,seasonId,priceStars,version,actor)=>{
  assert(actor===555111,'verified actor');
  const current=rows.find(r=>r.storyId===storyId&&r.seasonId===seasonId);
  if(!current||current.version!==version)return null;
  updates++;const next={...current,priceStars,version:version+1};rows=rows.map(r=>r===current?next:r);return next;
 }};
 const deps={botToken:BOT_TOKEN,nowSeconds:NOW,authorize:async()=>true,store,releaseEnabled:(storyId:string,seasonId:string)=>seasonId!=='season-2'};
 const headers={'X-Telegram-Init-Data':await validInitData()};
 const get=await handleAdminPrices(new Request('https://example.test/admin/prices',{headers}),deps);
 const body=await get.json();assert(body.seasons.length===5&&body.seasons.find((r:{storyId:string})=>r.storyId==='memory-for-two').saleReady===false,'draft must not be sellable');
 const write=async(body:unknown)=>handleAdminPrices(new Request('https://example.test/admin/prices',{method:'PUT',headers,body:JSON.stringify(body)}),deps);
 const request={storyId:'memory-for-two',seasonId:'season-1',priceStars:199,version:1};
 const saved=await write(request);const result=await saved.json();
 assert(saved.status===200&&result.season.priceStars===199&&result.season.saleReady===true&&result.season.version===2,'early-sale price save');
 assert((await write(request)).status===409,'stale version must conflict');
 for(const invalid of [-1,0,1.2,10001,'199',null])assert((await write({...request,priceStars:invalid,version:2})).status===400,'invalid price accepted');
 assert((await write({...request,storyId:'unknown',version:2})).status===400,'unknown story accepted');
 assert(updates===1,'invalid or stale request changed pricing');
 // Edge-first rollout must continue serving the five existing rows before the additive migration.
 rows=[...rows,{storyId:'house-of-black-roses',seasonId:'season-2',priceStars:null,version:1}];
 const expanded=await handleAdminPrices(new Request('https://example.test/admin/prices',{headers}),deps);
 const newPrice=(await expanded.json()).seasons?.find((r:SeasonPriceRow)=>r.storyId==='house-of-black-roses'&&r.seasonId==='season-2');
 assert(expanded.status===200&&newPrice?.priceStars===null&&newPrice.saleReady===false,'new S2 must appear unpriced and not sellable');
 const newSaved=await write({storyId:'house-of-black-roses',seasonId:'season-2',priceStars:199,version:1});
 assert(newSaved.status===200&&(await newSaved.json()).season.saleReady===false,'new S2 owner price must not open sale');

 const second=await write({storyId:'last-online',seasonId:'season-2',priceStars:199,version:1});
 assert(second.status===200&&(await second.json()).season.saleReady===false,'S2 price stores but sale closed until E2');
 const pilotInvoice=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'memory-for-two',seasonId:'season-1'})}),{...paymentDependencies(storeMock()),readSeasonPrice:async()=>199});
 assert(pilotInvoice.status===409,'uncompleted first chapter must not create invoice even after price set');
});

Deno.test('already purchased access is not lost when price settings are temporarily unavailable',async()=>{
 const store=storeMock(order({productId:'season:house-of-black-roses:season-1',status:'paid'}));
 const response=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId=house-of-black-roses&seasonId=season-1',{headers:{'X-Telegram-Init-Data':await validInitData()}}),{...paymentDependencies(store),readSeasonPrice:async()=>{throw new Error('pricing offline');}});
 assert(response.status===200&&(await response.json()).season1Owned===true,'paid entitlement must survive a pricing read failure');
});

import {createSeasonPriceStore} from './routes/admin-prices.ts';
Deno.test('pricing REST store reads authoritative scoped row and updates exclusively via audited RPC',async()=>{
 const calls:Request[]=[];
 const fetcher:typeof fetch=async(input,init)=>{
  const request=new Request(input,init);calls.push(request);
  return new Response(JSON.stringify([{story_id:'last-online',season_id:'season-1',price_stars:199,version:2}]),{status:200});
 };
 const store=createSeasonPriceStore('https://db.example.test','server-test-secret',fetcher);
 assert(await store.readPrice('last-online','season-1')===199,'price adapter');
 const query=new URL(calls[0].url);
 assert(query.searchParams.get('story_id')==='eq.last-online'&&query.searchParams.get('season_id')==='eq.season-1','price query not scoped');
 assert(calls[0].headers.get('apikey')==='server-test-secret','missing service authorization');
 const saved=await store.update('last-online','season-1',199,1,555111);
 assert(saved?.version===2&&calls[1].method==='POST'&&calls[1].url.endsWith('/rpc/set_lumi_season_price'),'audit RPC must be used');
 const parameters=await calls[1].json();assert(parameters.p_expected_version===1&&parameters.p_actor===555111&&parameters.p_price_stars===199,'incorrect version/actor');
 const missing=createSeasonPriceStore('https://db.example.test','server-test-secret',async()=>new Response('[]'));
 let rejected=false;try{await missing.readPrice('last-online','season-1');}catch{rejected=true;}
 assert(rejected,'missing current price may not silently fallback for invoices');
});

Deno.test('configured pilot season invoices only after verified first finale and unlocks all paid content',async()=>{
 for(const [storyId,end] of [['memory-for-two','mem_ep1_end'],['midnight-pulse','reveal_end']]){
  const store=storeMock();let quoted=0;
  store.createOrder=async(playerId,productId,amount)=>{quoted=amount;return order({playerId,productId,amount});};
  const deps={...paymentDependencies(store),readSeasonPrice:async()=>199};
  const base=deps.repository.getProgress;let complete=false;
  deps.repository.getProgress=async(playerId)=>({...await base(playerId,'last-online','season-1')!,playerId,storyId,seasonId:'season-1',episodeId:storyId+'-s1-e1',sceneId:complete?end:'not-finished',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{},updatedAt:'now'});
  const request=async()=>handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':await validInitData()},body:JSON.stringify({storyId,seasonId:'season-1'})}),deps);
  assert((await request()).status===409&&quoted===0,'invoice before first finale');
  complete=true;const res=await request();assert(res.status===200&&(await res.json()).priceStars===199&&Number(quoted)===199,'configured pilot invoice must work after first finale');
 }
});
Deno.test('all original seasons also reject a new invoice before the first episode finale',async()=>{
 for(const storyId of ['last-online','house-of-black-roses']){
  const deps=paymentDependencies(storeMock());
  deps.repository.getProgress=async()=>null;
  const r=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':await validInitData()},body:JSON.stringify({storyId,seasonId:'season-1'})}),deps);
  assert(r.status===409,'first episode required for '+storyId);
 }
});
Deno.test('configured pilot purchase settles the scoped product after E1 and survives later price change',async()=>{
 for(const [storyId,end] of [['memory-for-two','mem_ep1_end'],['midnight-pulse','reveal_end']]){
  const productId='season:'+storyId+':season-1';
  const original=order({productId,amount:199});
  const store=storeMock(original);let price=199,approved=false;
  const payment=paymentDependencies(store);
  payment.repository.getProgress=async(playerId)=>({playerId,storyId,seasonId:'season-1',episodeId:storyId+'-s1-e1',sceneId:end,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{},updatedAt:'now'});
  const dependencies={...payment,webhookSecret:'secret',readSeasonPrice:async()=>price,answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
  const headers={'X-Telegram-Bot-Api-Secret-Token':'secret'};
  await handleTelegramWebhook(new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({pre_checkout_query:{id:'query-'+storyId,from:{id:555111},currency:'XTR',total_amount:199,invoice_payload:original.invoicePayload}})}),dependencies);
  assert(approved,'pilot precheckout after first finale must approve');
  price=299;
  const success=await handleTelegramWebhook(new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({message:{from:{id:555111},successful_payment:{currency:'XTR',total_amount:199,invoice_payload:original.invoicePayload,telegram_payment_charge_id:'charge-'+storyId}}})}),dependencies);
  assert(success.status===200&&store.paidCalls===1,'pilot payment fulfillment');
  const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId=season-1',{headers:{'X-Telegram-Init-Data':await validInitData()}}),dependencies);
  const result=await status.json();assert(result.season1Owned===true&&result.priceStars===299,'paid access persists after price update');
 }
});

Deno.test('staged paid continuation rejects pending checkout but settles already approved order without enabling release',async()=>{
 for(const storyId of ['white-noise']){
  const seasonId='season-1',productId='season:'+storyId+':'+seasonId;
  const existing=order({productId,amount:199,invoicePayload:'qa-'+storyId}),store=storeMock(existing);
  let approved:boolean|undefined;
  const deps={...paymentDependencies(store),webhookSecret:'secret',readSeasonPrice:async()=>199,whiteNoiseE2Enabled:false,answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
  const headers={'X-Telegram-Bot-Api-Secret-Token':'secret'};
  const query={id:'q',from:{id:555111},currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload};
  const checkout=()=>handleTelegramWebhook(new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({pre_checkout_query:query})}),deps);
  await checkout();
  assert(approved===false,'staged pending invoice denied');
  const paidStore=storeMock({...existing,status:'approved',preCheckoutQueryId:'q'});
  const settled=await handleTelegramWebhook(new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({message:{from:{id:555111},successful_payment:{currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload,telegram_payment_charge_id:'valid-charge'}}})}),{...deps,store:paidStore,readSeasonPrice:async()=>999});
  assert(settled.status===200&&paidStore.paidCalls===1&&await paidStore.hasPaidProduct(existing.playerId,productId),'approved amount settles after disable');
  assert(!paidStore.ownership,'scoped purchase never grants legacy ownership');
  const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers:{'X-Telegram-Init-Data':await validInitData()}}),{...deps,store:paidStore});
  const body=await status.json();assert(body.season1Owned===true&&body.continuationAvailable===false&&body.seasonSaleAvailable===false,'ownership remains visible when gate disabled');
 }
});

Deno.test('existing WN E1 rewind must use atomic scoped preapproval, never generic fallback',async()=>{
 const existing=order({productId:'episode-rewind:white-noise-s1-e1',amount:49,invoicePayload:'qa-wn-e1-rewind'});
 const store=storeMock(existing);let generic=0;store.approveOrder=async()=>{generic++;throw Error('GENERIC_REWIND_APPROVAL_FORBIDDEN');};
 let approved:boolean|undefined,scoped=0;
 const deps={...paymentDependencies(store),webhookSecret:'secret',answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
 const query={id:'q',from:{id:555111},currency:'XTR',total_amount:49,invoice_payload:existing.invoicePayload};
 const req=()=>new Request('https://example.test/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'secret'},body:JSON.stringify({pre_checkout_query:query})});
 await handleTelegramWebhook(req(),deps);assert(approved===false&&generic===0,'missing scoped callback fails closed');
 await handleTelegramWebhook(req(),{...deps,approveWhiteNoiseE1Rewind:async(o,id)=>{scoped++;assert(o.id===existing.id&&id==='q','exact order and query');return false;}});
 assert(approved===false&&scoped===1&&generic===0,'stale callback denies');
 await handleTelegramWebhook(req(),{...deps,approveWhiteNoiseE1Rewind:async()=>true});
 assert(Boolean(approved)&&generic===0,'only scoped RPC can approve');
});

Deno.test('WN invoice requires verified E1 final and release gate; Roses S2 staged independently',async()=>{
 const store=storeMock(order({productId:'season:white-noise:season-1',amount:199}));let created=0;
 const deps=paymentDependencies(store);
 deps.repository.getProgress=async(playerId,storyId,seasonId)=>({playerId,storyId,seasonId,episodeId:'white-noise-s1-e1',sceneId:'wn_end',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{wn_c1:'A',wn_c2:'A',wn_c3:'A',wn_c4:'A',wn_c5:'A'},updatedAt:'now'});
 deps.telegram.createInvoiceLink=async(_payload,amount)=>{created++;assert(amount===199,'owner price');return 'https://t.me/$test';};
 const headers={'X-Telegram-Init-Data':await validInitData()};
 const req=(storyId='white-noise',seasonId='season-1')=>new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId,seasonId})});
 const staged=await handleCreateSeasonInvoice(req(),{...deps,readSeasonPrice:async()=>199,whiteNoiseE2Enabled:false});
 assert(staged.status===409&&created===0,'staged off cannot charge');
 const roses=await handleCreateSeasonInvoice(req('house-of-black-roses','season-2'),{...deps,readSeasonPrice:async()=>199,whiteNoiseE2Enabled:true});
 assert(roses.status===409&&created===0,'staged Roses S2 cannot charge');
 const unpriced=await handleCreateSeasonInvoice(req(),{...deps,readSeasonPrice:async()=>null,whiteNoiseE2Enabled:true});
 assert(unpriced.status===409&&created===0,'unconfigured WN price stays unavailable');
 const good=await handleCreateSeasonInvoice(req(),{...deps,readSeasonPrice:async()=>199,whiteNoiseE2Enabled:true});
 assert(good.status===200&&Number(created)===1,'only verified WN E1 finale opens paid season');
});

Deno.test('Memory E3 rewind keeps existing 49 Stars contract, requires completion and real checkpoint', async()=>{
 const episodeId='memory-for-two-s1-e3';
 const store=storeMock(order({productId:'episode-rewind:'+episodeId,amount:49}));
 const deps=paymentDependencies(store);
 const flags={mem2_registry:'masked',mem_disclosure:'private'};
 let completed=false,checkpoint=false,saves=0;
 deps.repository.getProgress=async(playerId,storyId,seasonId)=>({playerId,storyId,seasonId,episodeId,sceneId:completed?'mem_ep3_29':'mem_ep3_03',junhoScore:9,taeyunScore:8,truthScore:7,riskScore:1,flags:{...flags,mem3_limit:'catalog'},updatedAt:''});
 deps.repository.getEpisodeCheckpoint=async(playerId,storyId,seasonId,id)=>checkpoint?{playerId,storyId,seasonId,episodeId:id,sceneId:'mem_ep3_01',junhoScore:3,taeyunScore:2,truthScore:1,riskScore:0,flags,updatedAt:''}:null;
 deps.repository.saveProgress=async(playerId,input)=>{saves++;return {playerId,...input,updatedAt:''}};
 const invoice=async()=>handleCreateEpisodeRewindInvoice(new Request('https://example.test/payments/rewind/invoice',{method:'POST',headers:{'X-Telegram-Init-Data':await validInitData(),'Content-Type':'application/json'},body:JSON.stringify({episodeId})}),deps);
 assert((await invoice()).status===409,'uncompleted E3 cannot rewind');completed=true;
 assert((await invoice()).status===409,'missing E3 checkpoint must fail closed');checkpoint=true;
 const quote=await invoice();assert(quote.status===200,'completed E3 can request rewind');
 const data=await quote.json();assert(data.priceStars===49&&data.invoiceUrl&&!data.applied&&saves===0,'separate paid rewind, no mutation on invoice creation');
 const restored=await episodeRewindInput('player-555111',episodeId,deps.repository);
 assert(restored.sceneId==='mem_ep3_01'&&restored.episodeId===episodeId&&JSON.stringify(restored.flags)===JSON.stringify(flags)&&restored.junhoScore===3,'trusted checkpoint restored exactly');
});

Deno.test('Roses S2 invoice/status require independent release and exact E1 completion; no default price or S1 referral/free grant',async()=>{
 const existing=order({productId:'season:house-of-black-roses:season-2',amount:199});const store=storeMock(existing);let created=0,complete=false;
 const deps=paymentDependencies(store);deps.repository.getOrCreatePlayer=async(id)=>({id:'player-'+id,telegramUserId:id,season1Owned:true,createdAt:''});
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=()=>new Request('https://test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-2'})});
 const status=()=>new Request('https://test/payments/status?storyId=house-of-black-roses&seasonId=season-2',{headers});
 deps.telegram.createInvoiceLink=async(_payload,price)=>{created++;assert(price===199,'exact owner quote');return 'https://t.me/$test';};
 const base={...deps,seasonFree:true,hasReferralReward:async()=>true,readSeasonPrice:async()=>199,hasCompletedRosesS2Preview:async()=>complete};
 const stage=await handlePaymentStatus(status(),base);assert(stage.status===200,'status request');const stageBody=await stage.json();assert(stageBody.seasonSaleAvailable===false&&!stageBody.season1Owned&&!stageBody.continuationAvailable,'stage false or S1 entitlement leak');
 assert((await handleCreateSeasonInvoice(req(),base)).status===409,'stage off');
 const enabled={...base,rosesS2E2Enabled:true};assert((await handleCreateSeasonInvoice(req(),enabled)).status===409,'incomplete E1');
 const incomplete=await(await handlePaymentStatus(status(),enabled)).json();assert(incomplete.seasonSaleAvailable===false&&incomplete.continuationAvailable===true,'E1 incomplete no sale');
 complete=true;assert((await handleCreateSeasonInvoice(req(),{...enabled,readSeasonPrice:async()=>null})).status===409,'unset price');
 assert((await handleCreateSeasonInvoice(req(),{...enabled,readSeasonPrice:undefined})).status===409,'no legacy 149 fallback');
 assert(created===0,'no invoice from blocked situations');
 const good=await handleCreateSeasonInvoice(req(),enabled);assert(good.status===200&&Number(created)===1,'exact verified E1 opens scoped paid order');
 const body=await good.json();assert(body.storyId==='house-of-black-roses'&&body.seasonId==='season-2'&&body.priceStars===199,'exact product and quote');
});
Deno.test('Roses S2 preapproval uses atomic scoped callback, preserves approved quote after stage/price change, rejects pending success',async()=>{
 const existing=order({productId:'season:house-of-black-roses:season-2',amount:199});
 const store=storeMock(existing);let approval=false,scoped=0;const actualApprove=store.approveOrder.bind(store);store.approveOrder=async()=>{throw Error('generic approval forbidden');};
 const deps:TelegramWebhookDependencies={webhookSecret:'s',seasonPriceStars:149,rewindPriceStars:49,repository:paymentDependencies(store).repository,store,readSeasonPrice:async()=>199,seasonFree:true,hasReferralReward:async()=>true,answerPreCheckout:async(_id,ok)=>{approval=ok;},sendMessage:async()=>{}};
 const req=(body:unknown)=>new Request('https://test/telegram/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'s'},body:JSON.stringify(body)});
 const pre=()=>req({pre_checkout_query:{id:'q',from:{id:555111},currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload}});
 const success=(id='charge')=>req({message:{from:{id:555111},successful_payment:{currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload,telegram_payment_charge_id:id,provider_payment_charge_id:''}}});
 await handleTelegramWebhook(pre(),deps);assert(!approval&&scoped===0,'stage off');
 const pending=await handleTelegramWebhook(success(),deps);assert(pending.status===409&&store.paidCalls===0,'pending cannot settle');
 const on={...deps,rosesS2E2Enabled:true,approveRosesS2Season:async(o:StarPaymentOrder,q:string)=>{scoped++;assert(o.id===existing.id&&q==='q','exact scoped callback');await actualApprove(o,q);return true;}};
 await handleTelegramWebhook(pre(),{...on,readSeasonPrice:async()=>200});assert(!approval&&scoped===0,'stale quote');
 await handleTelegramWebhook(pre(),on);assert(Boolean(approval)&&Number(scoped)===1,'one scoped approval');
 await handleTelegramWebhook(pre(),{...deps,readSeasonPrice:async()=>200});assert(Boolean(approval)&&Number(scoped)===1,'approved same query idempotent even stage off/new price');
 const paid=await handleTelegramWebhook(success(),deps);assert(paid.status===200&&Number(store.paidCalls)===1&&!store.ownership,'honor approved stored quote, no legacy S1 ownership');
 assert((await handleTelegramWebhook(success(),deps)).status===200&&Number(store.paidCalls)===1,'idempotent paid replay');
 assert((await handleTelegramWebhook(success('wrong-charge'),deps)).status===409&&Number(store.paidCalls)===1,'wrong charge conflict');
});

Deno.test('Last Online second-season payment requires verified premiere; legacy S1 owner, public promotion and referral do not grant paid S2',async()=>{
 const existing=order({productId:'season:last-online:season-2',amount:199}),store=storeMock(existing);let created=0;
 const deps=paymentDependencies(store);
 deps.repository.getOrCreatePlayer=async id=>({id:'player-'+id,telegramUserId:id,season1Owned:true,createdAt:'now'});
 deps.telegram.createInvoiceLink=async(_payload,amount)=>{created++;assert(amount===199,'exact owner quote');return 'https://t.me/$test';};
 const headers={'X-Telegram-Init-Data':await validInitData()};
 const req=()=>new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'last-online',seasonId:'season-2'})});
 const common={...deps,seasonFree:true,hasReferralReward:async()=>true,readSeasonPrice:async()=>199};
 assert((await handleCreateSeasonInvoice(req(),{...common,lastOnlineS2E2Enabled:false,hasCompletedLastOnlineS2Preview:async()=>true})).status===409&&created===0,'staged off');
 assert((await handleCreateSeasonInvoice(req(),{...common,lastOnlineS2E2Enabled:true,hasCompletedLastOnlineS2Preview:async()=>false})).status===409&&created===0,'verified S2E1 only');
 assert((await handleCreateSeasonInvoice(req(),{...common,lastOnlineS2E2Enabled:true,hasCompletedLastOnlineS2Preview:async()=>true,readSeasonPrice:async()=>null})).status===409&&created===0,'no S2 fallback price');
 const paid=await handleCreateSeasonInvoice(req(),{...common,lastOnlineS2E2Enabled:true,hasCompletedLastOnlineS2Preview:async()=>true});
 assert(paid.status===200&&Number(created)===1,'new scope invoice only after preview');
 const body=await paid.json();assert(body.storyId==='last-online'&&body.seasonId==='season-2'&&body.season1Owned===false,'scoped entitlement not legacy S1');
});
Deno.test('approved Last Online S2 order settles after release disable, pending order does not approve',async()=>{
 const productId='season:last-online:season-2',existing=order({productId,amount:199,invoicePayload:'qa-lo-s2'}),store=storeMock(existing);let approved=false;
 const deps={...paymentDependencies(store),webhookSecret:'secret',readSeasonPrice:async()=>199,hasCompletedLastOnlineS2Preview:async()=>true,lastOnlineS2E2Enabled:false,approveLastOnlineS2Season:async(o:StarPaymentOrder,id:string)=>Boolean(await store.approveOrder(o,id)),answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
 const headers={'X-Telegram-Bot-Api-Secret-Token':'secret'};
 const query={id:'q',from:{id:555111},currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload};
 const req=()=>new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({pre_checkout_query:query})});
 await handleTelegramWebhook(req(),deps);assert(!approved,'disabled pending denied');
 await handleTelegramWebhook(req(),{...deps,lastOnlineS2E2Enabled:true,hasCompletedLastOnlineS2Preview:async()=>false});assert(!approved,'incomplete preview denied');
 await handleTelegramWebhook(req(),{...deps,lastOnlineS2E2Enabled:true,hasCompletedLastOnlineS2Preview:async()=>true});assert(approved,'exact preview and scope approve');
 const paidStore=storeMock({...existing,status:'approved',preCheckoutQueryId:'q'});
 const message=()=>new Request('https://example.test/webhook',{method:'POST',headers,body:JSON.stringify({message:{from:{id:555111},successful_payment:{currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload,telegram_payment_charge_id:'valid-lo-charge'}}})});
 const pendingStore=storeMock(existing);
 assert((await handleTelegramWebhook(message(),{...deps,store:pendingStore})).status===409&&pendingStore.paidCalls===0,'pending LO scoped success cannot settle');
 const settled=await handleTelegramWebhook(message(),{...deps,store:paidStore,readSeasonPrice:async()=>999});
 assert(settled.status===200&&await paidStore.hasPaidProduct(existing.playerId,productId),'accepted order amount settles even disabled');
 assert(!paidStore.ownership,'S2 settlement must never set S1 legacy ownership');
 const status=await handlePaymentStatus(new Request('https://example.test/payments/status?storyId=last-online&seasonId=season-2',{headers:{'X-Telegram-Init-Data':await validInitData()}}),{...deps,store:paidStore});
 const body=await status.json();assert(body.season1Owned===true&&body.continuationAvailable===false&&body.seasonSaleAvailable===false,'disabled ownership preserved');
});

Deno.test('Last Online S2 precheckout fails closed without scoped atomic approval',async()=>{
 const existing=order({productId:'season:last-online:season-2',amount:199,invoicePayload:'qa-lo-atomic'}),store=storeMock(existing);let generic=0,approved=false;
 store.approveOrder=async()=>{generic++;throw Error('GENERIC_APPROVAL_FORBIDDEN');};
 const deps={...paymentDependencies(store),webhookSecret:'secret',readSeasonPrice:async()=>199,hasCompletedLastOnlineS2Preview:async()=>true,lastOnlineS2E2Enabled:true,answerPreCheckout:async(_id:string,ok:boolean)=>{approved=ok;},sendMessage:async()=>{}};
 const req=()=>new Request('https://example.test/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'secret'},body:JSON.stringify({pre_checkout_query:{id:'q',from:{id:555111},currency:'XTR',total_amount:199,invoice_payload:existing.invoicePayload}})});
 await handleTelegramWebhook(req(),deps);assert(!approved&&generic===0,'missing callback denied');
 await handleTelegramWebhook(req(),{...deps,approveLastOnlineS2Season:async(o,id)=>o.id===existing.id&&id==='q'});assert(approved&&generic===0,'only scoped callback approves');
});

Deno.test('Roses E3 status is informational and scoped; E2 entitlement/price/offer unchanged, no E3 product',async()=>{
 const store=storeMock(order({productId:'season:house-of-black-roses:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedRosesS2Preview:async()=>true,rosesS2E2Enabled:true};
 const off=await (await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E3Enabled:false})).json();
 const on=await (await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E3Enabled:true})).json();
 assert(off.episode3ContinuationAvailable===false&&on.episode3ContinuationAvailable===true,'independent E3 switch');
 assert(off.season1Owned===on.season1Owned&&off.season1Owned===true&&off.priceStars===on.priceStars&&off.seasonSaleAvailable===on.seasonSaleAvailable&&on.continuationAvailable===true,'E2 purchase unchanged');
 const e2off=await (await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E2Enabled:false,rosesS2E3Enabled:true})).json();
 assert(e2off.episode3ContinuationAvailable===false&&e2off.season1Owned===true&&e2off.seasonSaleAvailable===false,'parent gate and preserved entitlement');
 const other=await (await handlePaymentStatus(req('last-online','season-1'),{...scoped,rosesS2E3Enabled:true})).json();
 assert(!Object.hasOwn(other,'episode3ContinuationAvailable'),'E3 flag must not leak other scopes');
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-2',episodeId:'house-of-black-roses-s2-e3'})}),{...scoped,rosesS2E3Enabled:true});
 const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});

Deno.test('Roses E4 informational signed scope requires E2 and E3; no price, purchase product, E5 availability or other story change',async()=>{
 const store=storeMock(order({productId:'season:house-of-black-roses:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedRosesS2Preview:async()=>true};
 for(let i=0;i<8;i++){const e2=!!(i&1),e3=!!(i&2),e4=!!(i&4);const res=await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E2Enabled:e2,rosesS2E3Enabled:e3,rosesS2E4Enabled:e4});const value=await res.json();const prior=await (await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E2Enabled:e2,rosesS2E3Enabled:e3})).json();assert(res.status===200&&value.season1Owned===true&&value.season1Owned===prior.season1Owned&&value.priceStars===prior.priceStars&&value.seasonSaleAvailable===prior.seasonSaleAvailable,'existing season entitlement and price unaffected');assert(value.episode3ContinuationAvailable===(e2&&e3),'E3 gate unchanged');assert(value.episode4ContinuationAvailable===(e2&&e3&&e4),'all predecessor gates');assert(value.episode5ContinuationAvailable===false,'E5 default off');}
 for(const scope of [['house-of-black-roses','season-1'],['last-online','season-1']] as const){const value=await (await handlePaymentStatus(req(scope[0],scope[1]),{...scoped,rosesS2E2Enabled:true,rosesS2E3Enabled:true,rosesS2E4Enabled:true})).json();assert(!Object.hasOwn(value,'episode4ContinuationAvailable'),'other scope cannot see capability');}
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-2',episodeId:'house-of-black-roses-s2-e4'})}),{...scoped,rosesS2E2Enabled:true,rosesS2E3Enabled:true,rosesS2E4Enabled:true});const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});

Deno.test('Roses E5 scope requires E2–E4; no changes to price, entitlement or invoices',async()=>{
 const store=storeMock(order({productId:'season:house-of-black-roses:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedRosesS2Preview:async()=>true};
 for(let i=0;i<16;i++){const e2=!!(i&1),e3=!!(i&2),e4=!!(i&4),e5=!!(i&8);const res=await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E2Enabled:e2,rosesS2E3Enabled:e3,rosesS2E4Enabled:e4,rosesS2E5Enabled:e5});const value=await res.json();const prior=await (await handlePaymentStatus(req('house-of-black-roses','season-2'),{...scoped,rosesS2E2Enabled:e2,rosesS2E3Enabled:e3})).json();assert(res.status===200&&value.season1Owned===true&&value.season1Owned===prior.season1Owned&&value.priceStars===prior.priceStars&&value.seasonSaleAvailable===prior.seasonSaleAvailable,'existing season entitlement and price unaffected');assert(value.episode3ContinuationAvailable===(e2&&e3),'E3 gate unchanged');assert(value.episode4ContinuationAvailable===(e2&&e3&&e4),'all predecessor gates');assert(value.episode5ContinuationAvailable===(e2&&e3&&e4&&e5),'E5 inherited gates');}
 for(const scope of [['house-of-black-roses','season-1'],['last-online','season-1']] as const){const value=await (await handlePaymentStatus(req(scope[0],scope[1]),{...scoped,rosesS2E2Enabled:true,rosesS2E3Enabled:true,rosesS2E4Enabled:true})).json();assert(!Object.hasOwn(value,'episode5ContinuationAvailable'),'other scope cannot see capability');}
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'house-of-black-roses',seasonId:'season-2',episodeId:'house-of-black-roses-s2-e5'})}),{...scoped,rosesS2E2Enabled:true,rosesS2E3Enabled:true,rosesS2E4Enabled:true});const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});

Deno.test('Last Online E3 status is informational and scoped; E2 entitlement/price/offer unchanged, no E3 product',async()=>{
 const store=storeMock(order({productId:'season:last-online:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedLastOnlineS2Preview:async()=>true,lastOnlineS2E2Enabled:true};
 const off=await (await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E3Enabled:false})).json();
 const on=await (await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E3Enabled:true})).json();
 assert(off.episode3ContinuationAvailable===false&&on.episode3ContinuationAvailable===true,'independent E3 switch');
 assert(off.season1Owned===on.season1Owned&&off.season1Owned===true&&off.priceStars===on.priceStars&&off.seasonSaleAvailable===on.seasonSaleAvailable&&on.continuationAvailable===true,'E2 purchase unchanged');
 const e2off=await (await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E2Enabled:false,lastOnlineS2E3Enabled:true})).json();
 assert(e2off.episode3ContinuationAvailable===false&&e2off.season1Owned===true&&e2off.seasonSaleAvailable===false,'parent gate and preserved entitlement');
 const other=await (await handlePaymentStatus(req('last-online','season-1'),{...scoped,lastOnlineS2E3Enabled:true})).json();
 assert(!Object.hasOwn(other,'episode3ContinuationAvailable'),'E3 flag must not leak other scopes');
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e3'})}),{...scoped,lastOnlineS2E3Enabled:true});
 const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});

Deno.test('Last Online E4 informational signed scope requires E2 and E3; no price, purchase product, E5 availability or other story change',async()=>{
 const store=storeMock(order({productId:'season:last-online:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedLastOnlineS2Preview:async()=>true};
 for(let i=0;i<8;i++){const e2=!!(i&1),e3=!!(i&2),e4=!!(i&4);const res=await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E2Enabled:e2,lastOnlineS2E3Enabled:e3,lastOnlineS2E4Enabled:e4});const value=await res.json();const prior=await (await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E2Enabled:e2,lastOnlineS2E3Enabled:e3})).json();assert(res.status===200&&value.season1Owned===true&&value.season1Owned===prior.season1Owned&&value.priceStars===prior.priceStars&&value.seasonSaleAvailable===prior.seasonSaleAvailable,'existing season entitlement and price unaffected');assert(value.episode3ContinuationAvailable===(e2&&e3),'E3 gate unchanged');assert(value.episode4ContinuationAvailable===(e2&&e3&&e4),'all predecessor gates');assert(value.episode5ContinuationAvailable===false,'E5 default off');}
 for(const scope of [['last-online','season-1'],['white-noise','season-1']] as const){const value=await (await handlePaymentStatus(req(scope[0],scope[1]),{...scoped,lastOnlineS2E2Enabled:true,lastOnlineS2E3Enabled:true,lastOnlineS2E4Enabled:true})).json();assert(!Object.hasOwn(value,'episode4ContinuationAvailable'),'other scope cannot see capability');}
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e4'})}),{...scoped,lastOnlineS2E2Enabled:true,lastOnlineS2E3Enabled:true,lastOnlineS2E4Enabled:true});const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});

Deno.test('Last Online E5 scope requires E2–E4; no changes to price, entitlement or invoices',async()=>{
 const store=storeMock(order({productId:'season:last-online:season-2',status:'paid'}));const deps=paymentDependencies(store);
 const headers={'X-Telegram-Init-Data':await validInitData()};const req=(storyId:string,seasonId:string)=>new Request('https://example.test/payments/status?storyId='+storyId+'&seasonId='+seasonId,{headers});
 const scoped={...deps,readSeasonPrice:async()=>199,hasCompletedLastOnlineS2Preview:async()=>true};
 for(let i=0;i<16;i++){const e2=!!(i&1),e3=!!(i&2),e4=!!(i&4),e5=!!(i&8);const res=await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E2Enabled:e2,lastOnlineS2E3Enabled:e3,lastOnlineS2E4Enabled:e4,lastOnlineS2E5Enabled:e5});const value=await res.json();const prior=await (await handlePaymentStatus(req('last-online','season-2'),{...scoped,lastOnlineS2E2Enabled:e2,lastOnlineS2E3Enabled:e3})).json();assert(res.status===200&&value.season1Owned===true&&value.season1Owned===prior.season1Owned&&value.priceStars===prior.priceStars&&value.seasonSaleAvailable===prior.seasonSaleAvailable,'existing season entitlement and price unaffected');assert(value.episode3ContinuationAvailable===(e2&&e3),'E3 gate unchanged');assert(value.episode4ContinuationAvailable===(e2&&e3&&e4),'all predecessor gates');assert(value.episode5ContinuationAvailable===(e2&&e3&&e4&&e5),'E5 inherited gates');}
 for(const scope of [['last-online','season-1'],['white-noise','season-1']] as const){const value=await (await handlePaymentStatus(req(scope[0],scope[1]),{...scoped,lastOnlineS2E2Enabled:true,lastOnlineS2E3Enabled:true,lastOnlineS2E4Enabled:true})).json();assert(!Object.hasOwn(value,'episode5ContinuationAvailable'),'other scope cannot see capability');}
 const invalid=await handleCreateSeasonInvoice(new Request('https://example.test/payments/invoice',{method:'POST',headers,body:JSON.stringify({storyId:'last-online',seasonId:'season-2',episodeId:'last-online-s2-e5'})}),{...scoped,lastOnlineS2E2Enabled:true,lastOnlineS2E3Enabled:true,lastOnlineS2E4Enabled:true});const already=await invalid.json();assert(invalid.status===200&&already.season1Owned===true&&!already.invoiceUrl,'episode hint creates no new invoice for owned S2');
});
