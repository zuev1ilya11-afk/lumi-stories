export type ProgressDto = {
  storyId: string;
  seasonId: string;
  episodeId: string;
  sceneId: string;
  junhoScore: number;
  taeyunScore: number;
  truthScore: number;
  riskScore: number;
  flags: Record<string, unknown>;
  updatedAt?: string;
};

export type BootstrapResponse = {
  continuationAvailable?:boolean;
  lastOnlineS2E3Available?:boolean;
  lastOnlineS2E4Available?:boolean;
  lastOnlineS2E5Available?:boolean;
  whiteNoiseE3Available?:boolean;
  whiteNoiseE4Available?:boolean;
  pulseE4Available?:boolean;
  memoryE4Available?:boolean;
  whiteNoiseE5Available?:boolean;
  pulseE5Available?:boolean;
  whiteNoiseE6Available?:boolean;
  whiteNoiseE7Available?:boolean;
  memoryE5Available?:boolean;
  playerId: string;
  telegramUserId: number;
  adminAnalytics?: boolean;
  season1Owned: boolean;
  season1PriceStars?: number;
  seasonSaleAvailable?:boolean;
  episodeRewindPriceStars?: number;
  progress: ProgressDto | null;
  /** Optional, read-only canonical checkpoints across published stories. */
  storyProgress?: ProgressDto[];
};

export type PaymentInvoiceResponse = {
  season1Owned: boolean;
  priceStars: number;
  invoiceUrl?: string;
};

export type PaymentStatusResponse = {
  season1Owned: boolean;
  /** Optional staged-release capability for selected continuations. */
  continuationAvailable?:boolean;
  episode3ContinuationAvailable?:boolean;
  whiteNoiseE3Available?:boolean;
  whiteNoiseE4Available?:boolean;
  pulseE4Available?:boolean;
  memoryE4Available?:boolean;
  whiteNoiseE5Available?:boolean;
  pulseE5Available?:boolean;
  whiteNoiseE6Available?:boolean;
  whiteNoiseE7Available?:boolean;
  memoryE5Available?:boolean;
  episode4ContinuationAvailable?:boolean;
  episode5ContinuationAvailable?:boolean;
  storyId?:string;
  seasonId?:string;
  seasonSaleAvailable?:boolean;
  priceStars: number;
  episodeRewindPriceStars?: number;
};

export type EpisodeRewindInvoiceResponse = {
  episodeId: string;
  priceStars: number;
  invoiceUrl?: string;
  applied?: boolean;
};

export type EpisodeRewindStatusResponse = {
  episodeId: string;
  priceStars: number;
  applied: boolean;
};

export class LumiApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'LumiApiError';
  }
}

export type AnalyticsPayload = {
  eventName: string;
  episodeId?: string;
  sceneId?: string;
  metadata?: Record<string, unknown>;
};


export type ReaderAnalyticsSummary = { opened:number; startedFirst:number; finishedFirst:number; payingReaders:number; purchases:number; stars:number };
export type RetentionMetric = {eligible:number;returned:number;rate:number|null};
export type AdminAnalyticsReport = {
  updatedAt:string; registered:number; registeredToday:number; excludedTests:number;
  today:ReaderAnalyticsSummary; total:ReaderAnalyticsSummary;
  episodes:{episodeId:string;started:number;finished:number;todayStarted:number;todayFinished:number}[];
  readers:{code:string;lastActivity:string;started:string[];finished:string[]}[];
  readerCount:number;
  retention?:{d1:RetentionMetric;d7:RetentionMetric};
};

export type ReferralOffer = { status:'available'|'rewarded'|'closed'|'ineligible'; remaining?:number; token?:string; rewardStoryId?:string };

export type AdminSeasonPrice={storyId:string;seasonId:string;priceStars:number|null;version:number;publishedEpisodes:number;totalEpisodes:number;saleReady:boolean};
export type AdminPricesResponse={seasons:AdminSeasonPrice[]};
export type AdminPriceUpdate={storyId:string;seasonId:string;priceStars:number;version:number};
