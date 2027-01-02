import { playerAccess, SEASON_1_FREE } from '../_shared/access.ts';
import { corsHeaders, jsonResponse } from '../_shared/http.ts';
import { createStarPaymentStore, type StarPaymentStore } from '../_shared/payments.ts';
import {
  createRepository,
  createSupabaseRestDatabaseAdapter,
  readSupabaseServerSecret,
  type LumiRepository,
} from '../_shared/repository.ts';
import {
  answerTelegramPreCheckout,
  constantTimeTextEqual,
  createStarsInvoiceLink,
  deriveTelegramWebhookSecret,
  ensureTelegramPaymentsWebhook,
  sendTelegramMessage,
} from '../_shared/telegram-bot.ts';
import { handleAnalytics } from './routes/analytics.ts';
import { createSeasonPriceStore,handleAdminPrices } from './routes/admin-prices.ts';
import { handleAdminAnalytics,fetchAnalyticsReport,isAnalyticsAdmin } from './routes/admin-analytics.ts';
import { handleBootstrap } from './routes/bootstrap.ts';
import { handleCreateEpisodeRewindInvoice, handleCreateSeasonInvoice, handleEpisodeRewindStatus, handlePaymentStatus, seasonAccess, seasonEntitlement } from './routes/payments.ts';
import { createReferralStore, handleReferralOffer } from './routes/referral.ts';
import { createChapterDispatchStore, handleChapterDispatch, sendChapterTelegramMessage, verifyReleasedChapter } from './routes/chapter-dispatch.ts';
import { createChapterSubscriptionStore, handleChapterSubscription } from './routes/chapter-subscriptions.ts';
import {createWnSeason2Store,handleWnSeason2} from './routes/white-noise-season2-premiere.ts';
import {createWnS2E2Store,handleWnS2E2,wnS2E2SchemaReady} from './routes/white-noise-season2-episode2.ts';
import { createSeason2Store, handleSeason2 } from './routes/season2.ts';
import { createRosesSeason2Store, handleRosesSeason2 } from './routes/roses-season2-draft.ts';
import { createRosesContinuationStore,handleRosesContinuation,verifiedRosesPremiere,createRosesS2Preapproval } from './routes/roses-season2-continuation.ts';
import {configuredRosesE2,rosesE2SchemaReady} from './roses-continuation-release.ts';
import {configuredRosesE3,rosesE3SchemaReady,effectiveRosesE3} from './roses-episode3-release.ts';
import {configuredRosesE4,rosesE4SchemaReady,effectiveRosesE4} from './roses-episode4-release.ts';
import {handleRosesE4,createRosesE4Store} from './routes/roses-season2-episode4-continuation.ts';
import {configuredRosesE5,rosesE5SchemaReady,effectiveRosesE5} from './roses-episode5-release.ts';
import {handleRosesE5,createRosesE5Store} from './routes/roses-season2-episode5-continuation.ts';
import {handleRosesE3,createRosesE3Store} from './routes/roses-season2-episode3-continuation.ts';
import {configuredContinuations,continuationSchemaReady,effectiveContinuations,memoryE3ReleaseEnabled,pulseE3ReleaseEnabled,whiteNoiseE3Configured,whiteNoiseE3Effective,whiteNoiseE3SchemaReady,whiteNoiseE4Configured,whiteNoiseE4Effective,whiteNoiseE4SchemaReady,whiteNoiseE5Configured,whiteNoiseE5Effective,whiteNoiseE5SchemaReady,whiteNoiseE6Configured,whiteNoiseE6Effective,whiteNoiseE6SchemaReady,whiteNoiseE7Configured,whiteNoiseE7Effective,whiteNoiseE7SchemaReady,pulseE4Configured,pulseE4Effective,pulseE4SchemaReady,memoryE4Configured,memoryE4Effective,memoryE4SchemaReady,memoryE5Configured,memoryE5Effective,memoryE5SchemaReady,pulseE5Configured,pulseE5Effective,pulseE5SchemaReady} from './continuation-release.ts';
import { handleProgress,createWhiteNoiseE2Commit,createWhiteNoiseE3Commit,createWhiteNoiseE4Commit,createWhiteNoiseE5Commit,createWhiteNoiseE6Commit,createWhiteNoiseE7Commit,createPulseE4Commit,createMemoryE4Commit,createMemoryE5Commit,createPulseE5Commit } from './routes/progress.ts';
import {configuredLastOnlineContinuation,lastOnlineContinuationSchemaReady,effectiveLastOnlineContinuation} from './last-online-continuation-release.ts';
import {configuredLastOnlineE3,lastOnlineE3SchemaReady,effectiveLastOnlineE3} from './last-online-episode3-release.ts';
import {handleLastOnlineE3,createLastOnlineE3Store} from './routes/last-online-season2-episode3-continuation.ts';
import {configuredLastOnlineE4,lastOnlineE4SchemaReady,effectiveLastOnlineE4} from './last-online-episode4-release.ts';
import {handleLastOnlineE4,createLastOnlineE4Store} from './routes/last-online-season2-episode4-continuation.ts';
import {configuredLastOnlineE5,lastOnlineE5SchemaReady,effectiveLastOnlineE5} from './last-online-episode5-release.ts';
import {handleLastOnlineE5,createLastOnlineE5Store} from './routes/last-online-season2-episode5-continuation.ts';
import {handleLastOnlineContinuation,createLastOnlineContinuationStore,verifiedLastOnlinePremiere,createLastOnlineS2Preapproval} from './routes/last-online-season2-continuation.ts';
import { handleTelegramWebhook,createWhiteNoiseE1RewindPreapproval,createPulseE4RewindPreapproval,createMemoryE4RewindPreapproval } from './routes/telegram-webhook.ts';

const STORY_ID = 'last-online';
const SEASON_ID = 'season-1';
const PUBLISHED_STORIES = ['last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise'] as const;
// This release contains exactly the separately verified S2E1 premiere.
// An explicit false environment value remains an emergency rollback switch.
const S2_PREMIERE_RELEASED = true;
// Release preparation may deploy an otherwise identical staging copy with this one boolean false.
const ROSES_S2_PREMIERE_RELEASED = true;
const SEASON_1_PRICE_STARS = 149;
const EPISODE_REWIND_PRICE_STARS = 49;
const ACCESS_POLICY = {
  seasonFree: SEASON_1_FREE,
  seasonPriceStars: SEASON_1_PRICE_STARS,
  rewindPriceStars: EPISODE_REWIND_PRICE_STARS,
};
let cachedRepository: LumiRepository | null = null;
let cachedPaymentStore: StarPaymentStore | null = null;

function runtimeCredentials(): { supabaseUrl: string; secretKey: string } {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const secretKey = readSupabaseServerSecret((name) => Deno.env.get(name));
  if (!supabaseUrl || !secretKey) {
    throw new Error('Supabase server credentials are not configured');
  }
  return { supabaseUrl, secretKey };
}

function runtimeRepository(): LumiRepository {
  if (cachedRepository) return cachedRepository;
  const { supabaseUrl, secretKey } = runtimeCredentials();
  cachedRepository = createRepository(
    createSupabaseRestDatabaseAdapter(supabaseUrl, secretKey),
  );
  return cachedRepository;
}

function runtimePaymentStore(): StarPaymentStore {
  if (cachedPaymentStore) return cachedPaymentStore;
  const { supabaseUrl, secretKey } = runtimeCredentials();
  cachedPaymentStore = createStarPaymentStore(supabaseUrl, secretKey);
  return cachedPaymentStore;
}

let continuationMigrationReady=false;
let wnE3SchemaReady=false;
let wnE4SchemaReady=false;
let pulseE4MigrationReady=false;
let memoryE4MigrationReady=false;
let wnE5SchemaReady=false;
let pulseE5MigrationReady=false;
let wnE6SchemaReady=false;
let wnE7SchemaReady=false;
let memoryE5MigrationReady=false;
let rosesMigrationReady=false;
let rosesE3MigrationReady=false;
let rosesE4MigrationReady=false;
let rosesE5MigrationReady=false;
let lastOnlineMigrationReady=false;
let lastOnlineE3MigrationReady=false;
let lastOnlineE4MigrationReady=false;
let lastOnlineE5MigrationReady=false;
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');

  const configuredEarly=configuredContinuations(name=>Deno.env.get(name));
  const memoryE3Enabled=memoryE3ReleaseEnabled(name=>Deno.env.get(name));
  const pulseE3Enabled=pulseE3ReleaseEnabled(name=>Deno.env.get(name));
  const configuredPulse4=pulseE4Configured(name=>Deno.env.get(name));
  const configuredMemory4=memoryE4Configured(name=>Deno.env.get(name));
  const configuredPulse5=pulseE5Configured(name=>Deno.env.get(name));
  const configuredMemory5=memoryE5Configured(name=>Deno.env.get(name));
  const wnE3Configured=whiteNoiseE3Configured(name=>Deno.env.get(name));
  const wnE4Configured=whiteNoiseE4Configured(name=>Deno.env.get(name));
  const wnE5Configured=whiteNoiseE5Configured(name=>Deno.env.get(name));
  const wnE6Configured=whiteNoiseE6Configured(name=>Deno.env.get(name));
  const wnE7Configured=whiteNoiseE7Configured(name=>Deno.env.get(name));
  const configuredRoses=configuredRosesE2(name=>Deno.env.get(name));
  const configuredRoses3=configuredRosesE3(name=>Deno.env.get(name));
  const configuredRoses4=configuredRosesE4(name=>Deno.env.get(name));
  const configuredRoses5=configuredRosesE5(name=>Deno.env.get(name));
  const configuredLastOnline=configuredLastOnlineContinuation(name=>Deno.env.get(name));
  const configuredLastOnline3=configuredLastOnlineE3(name=>Deno.env.get(name));
  const configuredLastOnline4=configuredLastOnlineE4(name=>Deno.env.get(name));
  const configuredLastOnline5=configuredLastOnlineE5(name=>Deno.env.get(name));
  if (url.pathname.endsWith('/health')) {
    let configuredPrice:number|null=null;
    try{const c=runtimeCredentials();[configuredPrice,continuationMigrationReady,wnE3SchemaReady,wnE4SchemaReady,wnE5SchemaReady,wnE6SchemaReady,wnE7SchemaReady,rosesMigrationReady,lastOnlineMigrationReady,rosesE3MigrationReady,rosesE4MigrationReady,rosesE5MigrationReady,lastOnlineE3MigrationReady,pulseE4MigrationReady,lastOnlineE4MigrationReady,memoryE4MigrationReady,memoryE5MigrationReady,lastOnlineE5MigrationReady,pulseE5MigrationReady]=await Promise.all([createSeasonPriceStore(c.supabaseUrl,c.secretKey).readPrice(STORY_ID,SEASON_ID).catch(()=>null),continuationSchemaReady(c.supabaseUrl,c.secretKey),whiteNoiseE3SchemaReady(c.supabaseUrl,c.secretKey),whiteNoiseE4SchemaReady(c.supabaseUrl,c.secretKey),whiteNoiseE5SchemaReady(c.supabaseUrl,c.secretKey),whiteNoiseE6SchemaReady(c.supabaseUrl,c.secretKey),whiteNoiseE7SchemaReady(c.supabaseUrl,c.secretKey),rosesE2SchemaReady(c.supabaseUrl,c.secretKey),lastOnlineContinuationSchemaReady(c.supabaseUrl,c.secretKey),rosesE3SchemaReady(c.supabaseUrl,c.secretKey),rosesE4SchemaReady(c.supabaseUrl,c.secretKey),rosesE5SchemaReady(c.supabaseUrl,c.secretKey),lastOnlineE3SchemaReady(c.supabaseUrl,c.secretKey),pulseE4SchemaReady(c.supabaseUrl,c.secretKey),lastOnlineE4SchemaReady(c.supabaseUrl,c.secretKey),memoryE4SchemaReady(c.supabaseUrl,c.secretKey),memoryE5SchemaReady(c.supabaseUrl,c.secretKey),lastOnlineE5SchemaReady(c.supabaseUrl,c.secretKey),pulseE5SchemaReady(c.supabaseUrl,c.secretKey)]);}catch{/* health remains responsive when pricing is unavailable */}
    return jsonResponse({
      ok: true,
      memoryE3Enabled,pulseE3Enabled,
      pulseE4:{configured:configuredPulse4,migrationReady:pulseE4MigrationReady,enabled:pulseE4Effective(configuredPulse4,pulseE4MigrationReady,pulseE3Enabled)},
      memoryE4:{configured:configuredMemory4,migrationReady:memoryE4MigrationReady,enabled:memoryE4Effective(configuredMemory4,memoryE4MigrationReady,memoryE3Enabled)},
      pulseE5:{configured:configuredPulse5,migrationReady:pulseE5MigrationReady,enabled:pulseE5Effective(configuredPulse5,pulseE5MigrationReady,pulseE4Effective(configuredPulse4,pulseE4MigrationReady,pulseE3Enabled))},
      memoryE5:{configured:configuredMemory5,migrationReady:memoryE5MigrationReady,enabled:memoryE5Effective(configuredMemory5,memoryE5MigrationReady,memoryE4Effective(configuredMemory4,memoryE4MigrationReady,memoryE3Enabled))},
      whiteNoiseE3:{configured:wnE3Configured,migrationReady:wnE3SchemaReady,enabled:whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2)},
      whiteNoiseE4:{configured:wnE4Configured,migrationReady:wnE4SchemaReady,enabled:whiteNoiseE4Effective(wnE4Configured,wnE4SchemaReady,whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2))},
      whiteNoiseE5:{configured:wnE5Configured,migrationReady:wnE5SchemaReady,enabled:whiteNoiseE5Effective(wnE5Configured,wnE5SchemaReady,whiteNoiseE4Effective(wnE4Configured,wnE4SchemaReady,whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2)))},
      whiteNoiseE6:{configured:wnE6Configured,migrationReady:wnE6SchemaReady,enabled:whiteNoiseE6Effective(wnE6Configured,wnE6SchemaReady,whiteNoiseE5Effective(wnE5Configured,wnE5SchemaReady,whiteNoiseE4Effective(wnE4Configured,wnE4SchemaReady,whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2))))},
      whiteNoiseE7:{configured:wnE7Configured,migrationReady:wnE7SchemaReady,enabled:whiteNoiseE7Effective(wnE7Configured,wnE7SchemaReady,whiteNoiseE6Effective(wnE6Configured,wnE6SchemaReady,whiteNoiseE5Effective(wnE5Configured,wnE5SchemaReady,whiteNoiseE4Effective(wnE4Configured,wnE4SchemaReady,whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2)))))},
      rosesContinuation:{migrationReady:rosesMigrationReady,configured:configuredRoses,enabled:configuredRoses&&rosesMigrationReady},
      rosesS2E3:{configured:configuredRoses3,migrationReady:rosesE3MigrationReady,enabled:effectiveRosesE3(configuredRoses3,rosesE3MigrationReady,configuredRoses&&rosesMigrationReady)},
      rosesS2E4:{configured:configuredRoses4,migrationReady:rosesE4MigrationReady,enabled:effectiveRosesE4(configuredRoses4,rosesE4MigrationReady,effectiveRosesE3(configuredRoses3,rosesE3MigrationReady,configuredRoses&&rosesMigrationReady))},
      rosesS2E5:{configured:configuredRoses5,migrationReady:rosesE5MigrationReady,enabled:effectiveRosesE5(configuredRoses5,rosesE5MigrationReady,effectiveRosesE4(configuredRoses4,rosesE4MigrationReady,effectiveRosesE3(configuredRoses3,rosesE3MigrationReady,configuredRoses&&rosesMigrationReady)))},
      earlyContinuations:{migrationReady:continuationMigrationReady,configured:configuredEarly,enabled:effectiveContinuations(configuredEarly,continuationMigrationReady)},
      lastOnlineContinuation:{migrationReady:lastOnlineMigrationReady,configured:configuredLastOnline,enabled:effectiveLastOnlineContinuation(configuredLastOnline,lastOnlineMigrationReady)},
      lastOnlineS2E3:{configured:configuredLastOnline3,migrationReady:lastOnlineE3MigrationReady,enabled:effectiveLastOnlineE3(configuredLastOnline3,lastOnlineE3MigrationReady,effectiveLastOnlineContinuation(configuredLastOnline,lastOnlineMigrationReady))},
      lastOnlineS2E4:{configured:configuredLastOnline4,migrationReady:lastOnlineE4MigrationReady,enabled:effectiveLastOnlineE4(configuredLastOnline4,lastOnlineE4MigrationReady,effectiveLastOnlineE3(configuredLastOnline3,lastOnlineE3MigrationReady,effectiveLastOnlineContinuation(configuredLastOnline,lastOnlineMigrationReady)))},
      lastOnlineS2E5:{configured:configuredLastOnline5,migrationReady:lastOnlineE5MigrationReady,enabled:effectiveLastOnlineE5(configuredLastOnline5,lastOnlineE5MigrationReady,effectiveLastOnlineE4(configuredLastOnline4,lastOnlineE4MigrationReady,effectiveLastOnlineE3(configuredLastOnline3,lastOnlineE3MigrationReady,effectiveLastOnlineContinuation(configuredLastOnline,lastOnlineMigrationReady))))},
      telegramConfigured: Boolean(botToken),
      databaseConfigured: Boolean(
        supabaseUrl &&
          readSupabaseServerSecret((name) => Deno.env.get(name)),
      ),
      paymentsConfigured: Boolean(botToken && supabaseUrl),
      season1PriceStars: SEASON_1_FREE ? 0 : configuredPrice,
      season1Free: SEASON_1_FREE,
      episodeRewindPriceStars: EPISODE_REWIND_PRICE_STARS,
    });
  }

  if (url.pathname.endsWith('/internal/chapter-dispatch')) {
    const enabled=Deno.env.get('LUMI_CHAPTER_DISPATCH_ENABLED')==='true';
    const operatorSecret=Deno.env.get('LUMI_CHAPTER_DISPATCH_SECRET');
    if(!enabled||!operatorSecret||operatorSecret.length<32)return jsonResponse({error:'NOT_FOUND'},404);
    if(!constantTimeTextEqual(request.headers.get('Authorization')??'','Bearer '+operatorSecret))return jsonResponse({error:'UNAUTHORIZED'},401);
    if(!botToken)return jsonResponse({error:'SERVER_NOT_CONFIGURED'},500);
    try{
      const credentials=runtimeCredentials();
      return handleChapterDispatch(request,{
        enabled,operatorSecret,store:createChapterDispatchStore(credentials.supabaseUrl,credentials.secretKey),
        verify:async release=>{
          if(release.chapterId==='midnight-pulse-s1-e4'&&!pulseE4Effective(configuredPulse4,await pulseE4SchemaReady(credentials.supabaseUrl,credentials.secretKey),pulseE3Enabled))return false;
          if(release.chapterId==='memory-for-two-s1-e4'&&!memoryE4Effective(configuredMemory4,await memoryE4SchemaReady(credentials.supabaseUrl,credentials.secretKey),memoryE3Enabled))return false;
          if(release.chapterId==='midnight-pulse-s1-e5'&&!pulseE5Effective(configuredPulse5,await pulseE5SchemaReady(credentials.supabaseUrl,credentials.secretKey),pulseE4Effective(configuredPulse4,await pulseE4SchemaReady(credentials.supabaseUrl,credentials.secretKey),pulseE3Enabled)))return false;
          if(release.chapterId==='memory-for-two-s1-e5'&&!memoryE5Effective(configuredMemory5,await memoryE5SchemaReady(credentials.supabaseUrl,credentials.secretKey),memoryE4Effective(configuredMemory4,await memoryE4SchemaReady(credentials.supabaseUrl,credentials.secretKey),memoryE3Enabled)))return false;
          if(release.chapterId==='house-of-black-roses-s2-e3'){
            if(!configuredRoses3||!configuredRoses)return false;
            const [e2Ready,e3Ready]=await Promise.all([rosesE2SchemaReady(credentials.supabaseUrl,credentials.secretKey),rosesE3SchemaReady(credentials.supabaseUrl,credentials.secretKey)]);
            if(!effectiveRosesE3(configuredRoses3,e3Ready,configuredRoses&&e2Ready))return false;
          }
          // E4 remains unavailable until canonical assets, registry and both prior gates are verified. No draft notification.
          if(release.chapterId==='house-of-black-roses-s2-e4'||release.chapterId==='house-of-black-roses-s2-e5')return false;
          if(release.chapterId==='last-online-s2-e4'||release.chapterId==='last-online-s2-e5')return false; // No notification registry until separately approved.
          if(release.chapterId==='last-online-s2-e3'){
            if(!configuredLastOnline3||!configuredLastOnline)return false;
            const [e2Ready,e3Ready]=await Promise.all([lastOnlineContinuationSchemaReady(credentials.supabaseUrl,credentials.secretKey),lastOnlineE3SchemaReady(credentials.supabaseUrl,credentials.secretKey)]);
            if(!effectiveLastOnlineE3(configuredLastOnline3,e3Ready,effectiveLastOnlineContinuation(configuredLastOnline,e2Ready)))return false;
          }
          return verifyReleasedChapter(release);
        },send:(id,text)=>sendChapterTelegramMessage(botToken,id,text),
      });
    }catch{return jsonResponse({error:'SERVER_NOT_CONFIGURED'},500);}
  }
  if (!botToken) {
    return jsonResponse({ error: 'SERVER_NOT_CONFIGURED' }, 500);
  }

  let repository: LumiRepository;
  let paymentStore: StarPaymentStore;
  try {
    repository = runtimeRepository();
    paymentStore = runtimePaymentStore();
  } catch {
    return jsonResponse({ error: 'SERVER_NOT_CONFIGURED' }, 500);
  }

  const credentials=runtimeCredentials();
  const prices=createSeasonPriceStore(credentials.supabaseUrl,credentials.secretKey);
  const readSeasonPrice=prices.readPrice;
  const referrals=createReferralStore(credentials.supabaseUrl,credentials.secretKey);
  if(!continuationMigrationReady&&configuredEarly.whiteNoiseS1E2)continuationMigrationReady=await continuationSchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE2Enabled=effectiveContinuations(configuredEarly,continuationMigrationReady).whiteNoiseS1E2;
  if(!wnE3SchemaReady&&wnE3Configured)wnE3SchemaReady=await whiteNoiseE3SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE3Enabled=whiteNoiseE3Effective(wnE3Configured,wnE3SchemaReady,whiteNoiseE2Enabled);
  if(!wnE4SchemaReady&&wnE4Configured&&whiteNoiseE3Enabled)wnE4SchemaReady=await whiteNoiseE4SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE4Enabled=whiteNoiseE4Effective(wnE4Configured,wnE4SchemaReady,whiteNoiseE3Enabled);
  if(!pulseE4MigrationReady&&configuredPulse4&&pulseE3Enabled)pulseE4MigrationReady=await pulseE4SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const pulseE4Enabled=pulseE4Effective(configuredPulse4,pulseE4MigrationReady,pulseE3Enabled);
  if(!memoryE4MigrationReady&&configuredMemory4&&memoryE3Enabled)memoryE4MigrationReady=await memoryE4SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const memoryE4Enabled=memoryE4Effective(configuredMemory4,memoryE4MigrationReady,memoryE3Enabled);
  if(!wnE5SchemaReady&&wnE5Configured&&whiteNoiseE4Enabled)wnE5SchemaReady=await whiteNoiseE5SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE5Enabled=whiteNoiseE5Effective(wnE5Configured,wnE5SchemaReady,whiteNoiseE4Enabled);
  if(!pulseE5MigrationReady&&configuredPulse5&&pulseE4Enabled)pulseE5MigrationReady=await pulseE5SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const pulseE5Enabled=pulseE5Effective(configuredPulse5,pulseE5MigrationReady,pulseE4Enabled);
  if(!wnE6SchemaReady&&wnE6Configured&&whiteNoiseE5Enabled)wnE6SchemaReady=await whiteNoiseE6SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE6Enabled=whiteNoiseE6Effective(wnE6Configured,wnE6SchemaReady,whiteNoiseE5Enabled);
  if(!wnE7SchemaReady&&wnE7Configured&&whiteNoiseE6Enabled)wnE7SchemaReady=await whiteNoiseE7SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const whiteNoiseE7Enabled=whiteNoiseE7Effective(wnE7Configured,wnE7SchemaReady,whiteNoiseE6Enabled);
  if(!memoryE5MigrationReady&&configuredMemory5&&memoryE4Enabled)memoryE5MigrationReady=await memoryE5SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const memoryE5Enabled=memoryE5Effective(configuredMemory5,memoryE5MigrationReady,memoryE4Enabled);
  if(!rosesMigrationReady&&configuredRoses)rosesMigrationReady=await rosesE2SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const rosesS2E2Enabled=configuredRoses&&rosesMigrationReady;
  if(!rosesE3MigrationReady&&configuredRoses3&&rosesS2E2Enabled)rosesE3MigrationReady=await rosesE3SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const rosesS2E3Enabled=effectiveRosesE3(configuredRoses3,rosesE3MigrationReady,rosesS2E2Enabled);
  if(!rosesE4MigrationReady&&configuredRoses4&&rosesS2E3Enabled)rosesE4MigrationReady=await rosesE4SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const rosesS2E4Enabled=effectiveRosesE4(configuredRoses4,rosesE4MigrationReady,rosesS2E3Enabled);
  if(!rosesE5MigrationReady&&configuredRoses5&&rosesS2E4Enabled)rosesE5MigrationReady=await rosesE5SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const rosesS2E5Enabled=effectiveRosesE5(configuredRoses5,rosesE5MigrationReady,rosesS2E4Enabled);
  const readRosesPreview=createRosesSeason2Store(credentials.supabaseUrl,credentials.secretKey).get;
  const hasCompletedRosesS2Preview=async(playerId:string)=>verifiedRosesPremiere(await readRosesPreview(playerId));
  const rosesPreapprove=createRosesS2Preapproval(credentials.supabaseUrl,credentials.secretKey);
  if(!lastOnlineMigrationReady&&configuredLastOnline)lastOnlineMigrationReady=await lastOnlineContinuationSchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const lastOnlineS2E2Enabled=effectiveLastOnlineContinuation(configuredLastOnline,lastOnlineMigrationReady);
  if(!lastOnlineE3MigrationReady&&configuredLastOnline3&&lastOnlineS2E2Enabled)lastOnlineE3MigrationReady=await lastOnlineE3SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const lastOnlineS2E3Enabled=effectiveLastOnlineE3(configuredLastOnline3,lastOnlineE3MigrationReady,lastOnlineS2E2Enabled);
  if(!lastOnlineE4MigrationReady&&configuredLastOnline4&&lastOnlineS2E3Enabled)lastOnlineE4MigrationReady=await lastOnlineE4SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const lastOnlineS2E4Enabled=effectiveLastOnlineE4(configuredLastOnline4,lastOnlineE4MigrationReady,lastOnlineS2E3Enabled);
  if(!lastOnlineE5MigrationReady&&configuredLastOnline5&&lastOnlineS2E4Enabled)lastOnlineE5MigrationReady=await lastOnlineE5SchemaReady(credentials.supabaseUrl,credentials.secretKey);
  const lastOnlineS2E5Enabled=effectiveLastOnlineE5(configuredLastOnline5,lastOnlineE5MigrationReady,lastOnlineS2E4Enabled);
  const lastOnlinePreview=createSeason2Store(credentials.supabaseUrl,credentials.secretKey);
  const hasCompletedLastOnlineS2Preview=async(playerId:string)=>lastOnlineS2E2Enabled&&verifiedLastOnlinePremiere(await lastOnlinePreview.get(playerId));

  const releaseEnabled=(story:string,season:string)=>story==='white-noise'&&season==='season-2'?false:story==='white-noise'&&season==='season-1'?whiteNoiseE2Enabled:story==='house-of-black-roses'&&season==='season-2'?rosesS2E2Enabled:story==='last-online'&&season==='season-2'?lastOnlineS2E2Enabled:true;

  if (url.pathname.endsWith('/telegram/webhook')) {
    const webhookSecret = await deriveTelegramWebhookSecret(botToken);
    return handleTelegramWebhook(request, {
      webhookSecret,
      ...ACCESS_POLICY,
      whiteNoiseE2Enabled,
      rosesS2E2Enabled,
      approveRosesS2Season:async(order,queryId)=>{
        if(!rosesS2E2Enabled)return false;
        const preview=await readRosesPreview(order.playerId);
        if(!verifiedRosesPremiere(preview))return false;
        const price=await readSeasonPrice('house-of-black-roses','season-2');
        return price!==null&&await rosesPreapprove(order,queryId,preview,price);
      },
      lastOnlineS2E2Enabled,hasCompletedLastOnlineS2Preview,
      approveLastOnlineS2Season:async(order,queryId)=>{
        // Signed duplicate of a previously accepted checkout stays idempotent.
        if(order.status==='approved'&&order.preCheckoutQueryId===queryId)return true;
        if(!lastOnlineS2E2Enabled)return false;
        const preview=await lastOnlinePreview.get(order.playerId);
        if(!verifiedLastOnlinePremiere(preview))return false;
        const price=await readSeasonPrice('last-online','season-2');
        return price!==null&&createLastOnlineS2Preapproval(credentials.supabaseUrl,credentials.secretKey)(order,queryId,preview,price);
      },
      approveWhiteNoiseE1Rewind:createWhiteNoiseE1RewindPreapproval(credentials.supabaseUrl,credentials.secretKey),
      approvePulseRewind:createPulseE4RewindPreapproval(credentials.supabaseUrl,credentials.secretKey),
      approveMemoryRewind:createMemoryE4RewindPreapproval(credentials.supabaseUrl,credentials.secretKey),
      readSeasonPrice,
      hasReferralReward:referrals.hasReward,
      repository,
      store: paymentStore,
      answerPreCheckout: (queryId, ok, errorMessage) =>
        answerTelegramPreCheckout(botToken, queryId, ok, errorMessage),
      sendMessage: (chatId, text) => sendTelegramMessage(botToken, chatId, text),
    });
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if(url.pathname.endsWith('/roses-season2-episode5-continuation')) {
    return handleRosesE5(request,{enabled:rosesS2E5Enabled,botToken,nowSeconds,repository,readPrevious:createRosesE4Store(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'house-of-black-roses','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createRosesE5Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/roses-season2-episode4-continuation')) {
    return handleRosesE4(request,{enabled:rosesS2E4Enabled,botToken,nowSeconds,repository,readPrevious:createRosesE3Store(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'house-of-black-roses','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createRosesE4Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/roses-season2-episode3-continuation')) {
    return handleRosesE3(request,{enabled:rosesS2E3Enabled,botToken,nowSeconds,repository,readPrevious:createRosesContinuationStore(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'house-of-black-roses','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createRosesE3Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/roses-season2-continuation')) {
    return handleRosesContinuation(request,{enabled:rosesS2E2Enabled,botToken,nowSeconds,repository,readPreview:readRosesPreview,
      canAccess:async(player)=>(await seasonEntitlement(player,'house-of-black-roses','season-2',{store:paymentStore})).owned,
      store:createRosesContinuationStore(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/last-online-season2-episode5-continuation')){
    return handleLastOnlineE5(request,{enabled:lastOnlineS2E5Enabled,botToken,nowSeconds,repository,readPrevious:createLastOnlineE4Store(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'last-online','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createLastOnlineE5Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/last-online-season2-episode4-continuation')){
    return handleLastOnlineE4(request,{enabled:lastOnlineS2E4Enabled,botToken,nowSeconds,repository,readPrevious:createLastOnlineE3Store(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'last-online','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createLastOnlineE4Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/last-online-season2-episode3-continuation')){
    return handleLastOnlineE3(request,{enabled:lastOnlineS2E3Enabled,botToken,nowSeconds,repository,readPrevious:createLastOnlineContinuationStore(credentials.supabaseUrl,credentials.secretKey).read,
      canAccess:async player=>(await seasonEntitlement(player,'last-online','season-2',{store:paymentStore,seasonFree:false})).owned,
      store:createLastOnlineE3Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/last-online-season2-continuation')){
    return handleLastOnlineContinuation(request,{enabled:lastOnlineS2E2Enabled,botToken,nowSeconds,repository,readPreview:lastOnlinePreview.get,store:createLastOnlineContinuationStore(credentials.supabaseUrl,credentials.secretKey),canAccess:async player=>(await seasonEntitlement(player,'last-online','season-2',{store:paymentStore,seasonFree:false})).owned});
  }
  if(url.pathname.endsWith('/roses-season2-premiere')) {
    return handleRosesSeason2(request,{enabled:ROSES_S2_PREMIERE_RELEASED && (Deno.env.get('LUMI_ROSES_S2_PREMIERE_ENABLED') ?? 'true')==='true',botToken,nowSeconds,repository,store:createRosesSeason2Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if(url.pathname.endsWith('/white-noise-season2-episode2')){
    const accessPolicy=Deno.env.get('LUMI_WN_S2_PREMIERE_ACCESS')??'preview';
    // Same eligibility as the premiere; this chapter additionally needs a completed E1, its own schema and can be disabled independently.
    const enabled=whiteNoiseE7Enabled&&(Deno.env.get('LUMI_WN_S2_PREMIERE_ENABLED')??'true')==='true'&&accessPolicy==='preview'&&(Deno.env.get('LUMI_WN_S2_E2_ENABLED')??'true')==='true'&&await wnS2E2SchemaReady(credentials.supabaseUrl,credentials.secretKey);
    return handleWnS2E2(request,{enabled,botToken,nowSeconds,repository,readPrevious:createWnSeason2Store(credentials.supabaseUrl,credentials.secretKey).get,store:createWnS2E2Store(credentials.supabaseUrl,credentials.secretKey),
      canAccessS1:async player=>(await seasonEntitlement(player,'white-noise','season-1',{store:paymentStore,seasonFree:false,hasReferralReward:referrals.hasReward})).owned,
      canAccessPremiere:async player=>accessPolicy==='preview'});
  }
  if(url.pathname.endsWith('/white-noise-season2-premiere')){
    const accessPolicy=Deno.env.get('LUMI_WN_S2_PREMIERE_ACCESS')??'preview';
    const enabled=whiteNoiseE7Enabled&&(Deno.env.get('LUMI_WN_S2_PREMIERE_ENABLED')??'true')==='true'&&accessPolicy==='preview';
    return handleWnSeason2(request,{enabled,botToken,nowSeconds,repository,store:createWnSeason2Store(credentials.supabaseUrl,credentials.secretKey),
      canAccessS1:async player=>(await seasonEntitlement(player,'white-noise','season-1',{store:paymentStore,seasonFree:false,hasReferralReward:referrals.hasReward})).owned,
      canAccessPremiere:async player=>accessPolicy==='preview'});
  }
  if(url.pathname.endsWith('/season2-premiere')) {
    return handleSeason2(request,{enabled:S2_PREMIERE_RELEASED && (Deno.env.get('LUMI_S2_PREMIERE_ENABLED') ?? 'true')==='true',botToken,nowSeconds,repository,store:createSeason2Store(credentials.supabaseUrl,credentials.secretKey)});
  }
  if (url.pathname.endsWith('/chapter-subscription')) {
    return handleChapterSubscription(request,{botToken,nowSeconds,store:createChapterSubscriptionStore(credentials.supabaseUrl,credentials.secretKey)});
  }
  const hasReferralReward=referrals.hasReward;
  if (url.pathname.endsWith('/referral/offer')) {
    return handleReferralOffer(request,{botToken,nowSeconds,offer:referrals.offer});
  }
  const authorizeAnalytics=async (id:number)=>{const {supabaseUrl,secretKey}=runtimeCredentials();return isAnalyticsAdmin(supabaseUrl,secretKey,id);};

  if(url.pathname.endsWith('/admin/prices'))return handleAdminPrices(request,{botToken,nowSeconds,authorize:authorizeAnalytics,store:prices,releaseEnabled});

  if (url.pathname.endsWith('/bootstrap')) {
    return handleBootstrap(request, {
      botToken,
      nowSeconds,
      bindReferral:referrals.bind,
      repository: {
        async bootstrapPlayer(user) {
          const player = await repository.getOrCreatePlayer(user.id);
          // A read-only query scoped to the verified player's canonical rows.
          // Keep the legacy last-online bootstrap available if the optional aggregate fails.
          const checkpoints = await repository.listStoryProgress(player.id, PUBLISHED_STORIES, SEASON_ID).catch(() => undefined);
          const progress = checkpoints ? checkpoints.find(row => row.storyId === STORY_ID) ?? null
            : await repository.getProgress(player.id, STORY_ID, SEASON_ID);
          const access = await seasonAccess(player, STORY_ID, SEASON_ID, {
            seasonFree: SEASON_1_FREE,
            seasonPriceStars: SEASON_1_PRICE_STARS,
            readSeasonPrice,
            store: paymentStore,
            hasReferralReward,
          });
          return {
            playerId: player.id,
            telegramUserId: player.telegramUserId,
            adminAnalytics:await authorizeAnalytics(user.id),
            ...access,
            whiteNoiseE3Available:whiteNoiseE3Enabled,whiteNoiseE4Available:whiteNoiseE4Enabled,whiteNoiseE5Available:whiteNoiseE5Enabled,whiteNoiseE6Available:whiteNoiseE6Enabled,whiteNoiseE7Available:whiteNoiseE7Enabled,pulseE4Available:pulseE4Enabled,memoryE4Available:memoryE4Enabled,memoryE5Available:memoryE5Enabled,pulseE5Available:pulseE5Enabled,
            lastOnlineS2E3Available:lastOnlineS2E3Enabled,lastOnlineS2E4Available:lastOnlineS2E4Enabled,lastOnlineS2E5Available:lastOnlineS2E5Enabled,
            episodeRewindPriceStars: playerAccess(player, ACCESS_POLICY).episodeRewindPriceStars,
            progress,
            ...(checkpoints ? { storyProgress: checkpoints.map(({playerId: _playerId, ...row}) => row) } : {}),
          };
        },
      },
    });
  }

  const paymentDependencies = {
    botToken,
    nowSeconds,
    ...ACCESS_POLICY,
    whiteNoiseE2Enabled,whiteNoiseE3Enabled,whiteNoiseE4Enabled,whiteNoiseE5Enabled,whiteNoiseE6Enabled,whiteNoiseE7Enabled,pulseE4Enabled,memoryE4Enabled,memoryE5Enabled,pulseE5Enabled,
    rosesS2E2Enabled,rosesS2E3Enabled,rosesS2E4Enabled,rosesS2E5Enabled,
    hasCompletedRosesS2Preview,
    lastOnlineS2E2Enabled,lastOnlineS2E3Enabled,lastOnlineS2E4Enabled,lastOnlineS2E5Enabled,hasCompletedLastOnlineS2Preview,
    readSeasonPrice,
    repository,
    store: paymentStore,
    hasReferralReward,
    telegram: {
      ensureWebhook: async () => {
        if (!supabaseUrl) throw new Error('SERVER_NOT_CONFIGURED');
        const webhookUrl = supabaseUrl.replace(/\/$/, '') + '/functions/v1/lumi-api/telegram/webhook';
        await ensureTelegramPaymentsWebhook(botToken, webhookUrl);
      },
      createInvoiceLink: (invoicePayload: string, priceStars: number) =>
        createStarsInvoiceLink(botToken, invoicePayload, priceStars),
    },
  };

  if (url.pathname.endsWith('/payments/invoice')) {
    return handleCreateSeasonInvoice(request, paymentDependencies);
  }

  if (url.pathname.endsWith('/payments/status')) {
    return handlePaymentStatus(request, paymentDependencies);
  }

  if (url.pathname.endsWith('/payments/rewind/invoice')) {
    return handleCreateEpisodeRewindInvoice(request, paymentDependencies);
  }

  if (url.pathname.endsWith('/payments/rewind/status')) {
    return handleEpisodeRewindStatus(request, paymentDependencies);
  }

  if (url.pathname.endsWith('/progress')) {
    return handleProgress(request, {
      botToken,
      nowSeconds,
      repository,
      memoryE3Enabled,memoryE4Enabled,memoryE5Enabled,commitMemoryE5:createMemoryE5Commit(credentials.supabaseUrl,credentials.secretKey),commitMemoryE4:createMemoryE4Commit(credentials.supabaseUrl,credentials.secretKey),pulseE3Enabled,pulseE4Enabled,commitPulseE4:createPulseE4Commit(credentials.supabaseUrl,credentials.secretKey),pulseE5Enabled,commitPulseE5:createPulseE5Commit(credentials.supabaseUrl,credentials.secretKey),whiteNoiseE2Enabled,whiteNoiseE3Enabled,whiteNoiseE4Enabled,whiteNoiseE5Enabled,whiteNoiseE6Enabled,whiteNoiseE7Enabled,commitWhiteNoiseE3:createWhiteNoiseE3Commit(credentials.supabaseUrl,credentials.secretKey),commitWhiteNoiseE4:createWhiteNoiseE4Commit(credentials.supabaseUrl,credentials.secretKey),commitWhiteNoiseE5:createWhiteNoiseE5Commit(credentials.supabaseUrl,credentials.secretKey),commitWhiteNoiseE6:createWhiteNoiseE6Commit(credentials.supabaseUrl,credentials.secretKey),commitWhiteNoiseE7:createWhiteNoiseE7Commit(credentials.supabaseUrl,credentials.secretKey),commitWhiteNoiseE2:createWhiteNoiseE2Commit(credentials.supabaseUrl,credentials.secretKey),
      hasLegacyPilotEpisodeAccess:async(playerId,storyId)=>Boolean(await prices.hasLegacyPilotEpisodeAccess?.(playerId,storyId)),
      canAccessSeason: async (player, storyId, seasonId) => (
        await seasonEntitlement(player, storyId, seasonId, {
          seasonFree: SEASON_1_FREE,
          store: paymentStore,
          hasReferralReward,
        })
      ).owned,
    });
  }

  if (url.pathname.endsWith('/admin/analytics')) {
    return handleAdminAnalytics(request,{
      botToken,nowSeconds,authorize:authorizeAnalytics,
      readReport:()=>{const {supabaseUrl,secretKey}=runtimeCredentials();return fetchAnalyticsReport(supabaseUrl,secretKey,new Date().toISOString());},
    });
  }

  if (url.pathname.endsWith('/analytics')) {
    return handleAnalytics(request, { botToken, nowSeconds, repository, bindReferral:referrals.bind });
  }

  return jsonResponse({ error: 'NOT_FOUND' }, 404);
});
