import { useCallback, useEffect, useRef, useState } from 'react';
import { bootstrap, getPaymentStatus, loadProgress, saveProgress } from '../api/client';
import { trackEvent } from '../analytics/events';
import { getStoryEpisode, getStoryRuntime } from '../story/stories';
import { createProgressMachine, progressFromDto, type ProgressState } from './model';
import { normalizeEpisode2Progress } from './legacyEpisode2';
import { recentStory, toReaderProgress, type ReaderProgress } from './readerProgress';
import { LumiApiError, type ProgressDto } from '../api/types';

type ProgressStatus = 'loading' | 'ready' | 'saving' | 'error';
type Operation = 'advance' | 'choose' | 'nextEpisode';

export function useProgress(initData: string, storyId: string | null = 'last-online'): {
  status: ProgressStatus;
  state: ProgressState | null;
  activeStoryId: string | null;
  libraryAccount?:string;
  storyProgress?: ReaderProgress;
  season1Owned: boolean;
  season1PriceStars: number;
  seasonSaleAvailable:boolean;
  continuationAvailable:boolean;
  whiteNoiseE3Available:boolean;
  whiteNoiseE4Available:boolean;
  pulseE4Available:boolean;
  memoryE4Available:boolean;
  whiteNoiseE5Available:boolean;
  pulseE5Available:boolean;
  whiteNoiseE6Available:boolean;
  whiteNoiseE7Available:boolean;
  memoryE5Available:boolean;
  lastOnlineS2E3Available:boolean;
  lastOnlineS2E4Available:boolean;
  lastOnlineS2E5Available:boolean;
  rewindPending:boolean;
  pulseE5AncestryRequired:boolean;
  episodeRewindPriceStars: number;
  adminAnalytics:boolean;
  reload(): Promise<void>;
  choose(choiceId: string): Promise<void>;
  advance(): Promise<void>;
  nextEpisode(): Promise<void>;
  retry(): Promise<void>;
  refreshOwnership(): Promise<boolean>;
} {
  const [status, setStatus] = useState<ProgressStatus>('loading');
  const [state, setState] = useState<ProgressState | null>(null);
  const [loadedStoryId, setLoadedStoryId] = useState<string | null>(null);
  const [libraryAccount,setLibraryAccount]=useState<string>();
  const [loadedIdentity, setLoadedIdentity] = useState<string | null>(null);
  const [storyProgress, setStoryProgress] = useState<ReaderProgress>();
  const story = getStoryRuntime(storyId ?? loadedStoryId ?? 'last-online');
  const [season1Owned, setSeason1Owned] = useState(false);
  const [season1PriceStars, setSeason1PriceStars] = useState(149);
  const [seasonSaleAvailable,setSeasonSaleAvailable]=useState(true);
  const [continuationAvailable,setContinuationAvailable]=useState(false);
  const [whiteNoiseE3Available,setWhiteNoiseE3Available]=useState(false);
  const [lastOnlineS2E3Available,setLastOnlineS2E3Available]=useState(false);
  const [lastOnlineS2E4Available,setLastOnlineS2E4Available]=useState(false);
  const [lastOnlineS2E5Available,setLastOnlineS2E5Available]=useState(false);
  const wnE3ReadyRef=useRef(false);
  const wnE4ReadyRef=useRef(false);
  const pulseE4ReadyRef=useRef(false);
  const memoryE4ReadyRef=useRef(false);
  const memoryE5ReadyRef=useRef(false);
  const [pulseE4Available,setPulseE4Available]=useState(false);
  const [memoryE4Available,setMemoryE4Available]=useState(false);
  const wnE5ReadyRef=useRef(false);
  const wnE6ReadyRef=useRef(false);
  const wnE7ReadyRef=useRef(false);
  const [whiteNoiseE7Available,setWhiteNoiseE7Available]=useState(false);
  const [whiteNoiseE6Available,setWhiteNoiseE6Available]=useState(false);
  const [whiteNoiseE5Available,setWhiteNoiseE5Available]=useState(false);
  const pulseE5ReadyRef=useRef(false);
  const [pulseE5Available,setPulseE5Available]=useState(false);
  const [memoryE5Available,setMemoryE5Available]=useState(false);
  const [whiteNoiseE4Available,setWhiteNoiseE4Available]=useState(false);
  const [rewindPending,setRewindPending]=useState(false);
  const [pulseE5AncestryRequired,setPulseE5AncestryRequired]=useState(false);
  const rewindPendingRef=useRef(false);
  const continuationReadyRef=useRef(false);
  const [episodeRewindPriceStars, setEpisodeRewindPriceStars] = useState(49);
  const [adminAnalytics,setAdminAnalytics]=useState(false);
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);
  const machineRef = useRef<ReturnType<typeof createProgressMachine> | null>(null);
  const bootstrapBusy = useRef(true);
  const generationRef = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const pendingAnalyticsRef = useRef<{ operation: Operation; episodeId: string; sceneId: string; choiceId?: string } | null>(null);

  function configureAccess(payload: { season1Owned: boolean; season1PriceStars?: number; priceStars?: number; seasonSaleAvailable?:boolean; continuationAvailable?:boolean; whiteNoiseE3Available?:boolean; whiteNoiseE4Available?:boolean; whiteNoiseE5Available?:boolean; whiteNoiseE6Available?:boolean; whiteNoiseE7Available?:boolean; pulseE4Available?:boolean; memoryE4Available?:boolean; memoryE5Available?:boolean; pulseE5Available?:boolean; episodeRewindPriceStars?: number }, id:string) {
    setSeason1Owned(payload.season1Owned);
    setSeason1PriceStars(payload.season1PriceStars ?? payload.priceStars ?? 149);
    setSeasonSaleAvailable(payload.seasonSaleAvailable!==false);
    const ready=id!=='white-noise'||payload.continuationAvailable===true;
    continuationReadyRef.current=ready;setContinuationAvailable(ready);
    const e3Ready=payload.whiteNoiseE3Available===true&&(id!=='white-noise'||ready);wnE3ReadyRef.current=e3Ready;setWhiteNoiseE3Available(e3Ready);
    const e4Ready=payload.whiteNoiseE4Available===true&&e3Ready;wnE4ReadyRef.current=e4Ready;setWhiteNoiseE4Available(e4Ready);
    const pulse4Ready=payload.pulseE4Available===true;pulseE4ReadyRef.current=pulse4Ready;setPulseE4Available(pulse4Ready);
    const memory4Ready=payload.memoryE4Available===true;memoryE4ReadyRef.current=memory4Ready;setMemoryE4Available(memory4Ready);const memory5Ready=memory4Ready&&payload.memoryE5Available===true;memoryE5ReadyRef.current=memory5Ready;setMemoryE5Available(memory5Ready);
    const e5Ready=payload.whiteNoiseE5Available===true&&e4Ready;wnE5ReadyRef.current=e5Ready;setWhiteNoiseE5Available(e5Ready);
    const pulse5Ready=pulse4Ready&&payload.pulseE5Available===true;pulseE5ReadyRef.current=pulse5Ready;setPulseE5Available(pulse5Ready);
    const e6Ready=payload.whiteNoiseE6Available===true&&e5Ready;wnE6ReadyRef.current=e6Ready;setWhiteNoiseE6Available(e6Ready);
    const e7Ready=payload.whiteNoiseE7Available===true&&e6Ready;wnE7ReadyRef.current=e7Ready;setWhiteNoiseE7Available(e7Ready);
    setEpisodeRewindPriceStars(payload.episodeRewindPriceStars ?? 49);
  }

  function normalizeProgress(progress: Awaited<ReturnType<typeof loadProgress>> | null, episode: ReturnType<typeof getStoryEpisode>, story: ReturnType<typeof getStoryRuntime>) {
    if (progress && (progress.storyId !== story.id || progress.seasonId !== story.seasonId)) {
      throw new Error('Progress identity mismatch');
    }
    return story.id === 'last-online' ? normalizeEpisode2Progress(progress, episode) : progress;
  }

  function updateSummary(summary: ReaderProgress | undefined, id: string, raw: ProgressDto | null): ReaderProgress | undefined {
    if (summary === undefined) return undefined;
    const updated = {...summary};
    delete updated[id];
    return raw ? {...updated,...toReaderProgress([raw])} : updated;
  }

  function saveCheckpoint(progress: ProgressDto) {
    const generation = generationRef.current;
    return saveProgress(initData, progress).then(saved => {
      if (generation === generationRef.current && saved.storyId === progress.storyId && saved.seasonId === progress.seasonId && saved.episodeId === progress.episodeId) {
        setStoryProgress(previous => updateSummary(previous, saved.storyId, saved));
      }
      return saved;
    });
  }

  useEffect(() => {
    let active = true;
    generationRef.current += 1;
    bootstrapBusy.current = true;
    machineRef.current = null;
    pendingAnalyticsRef.current = null;
    setLoadedStoryId(null);
    setStoryProgress(undefined);
    setState(null);
    setStatus('loading');
    continuationReadyRef.current=false;setContinuationAvailable(false);wnE3ReadyRef.current=false;setWhiteNoiseE3Available(false);wnE4ReadyRef.current=false;setWhiteNoiseE4Available(false);wnE5ReadyRef.current=false;setWhiteNoiseE5Available(false);wnE6ReadyRef.current=false;setWhiteNoiseE6Available(false);wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);pulseE4ReadyRef.current=false;setPulseE4Available(false);pulseE5ReadyRef.current=false;setPulseE5Available(false);memoryE4ReadyRef.current=false;setMemoryE4Available(false);memoryE5ReadyRef.current=false;setMemoryE5Available(false);setLastOnlineS2E3Available(false);setLastOnlineS2E4Available(false);setLastOnlineS2E5Available(false);
    rewindPendingRef.current=false;setRewindPending(false);setPulseE5AncestryRequired(false);

    void (async () => {
      try {
        // A round trip must read after the previous story's scene-boundary write.
        // Failed writes leave the server's last committed checkpoint authoritative.
        if (inFlight.current) await inFlight.current.catch(() => undefined);
        if (!active) return;
        const payload = await bootstrap(initData);
        const summary = Array.isArray(payload.storyProgress) ? toReaderProgress(payload.storyProgress) : undefined;
        const story = getStoryRuntime(storyId ?? recentStory(summary) ?? 'last-online');
        const [rawProgress, access] = story.id === 'last-online'
          ? [payload.progress, payload] as const
          : await Promise.all([
              loadProgress(initData, story.id, story.seasonId),
              getPaymentStatus(initData, story.id, story.seasonId),
            ]);
        if (!active) return;
        const episode = getStoryEpisode(story.id, rawProgress?.episodeId);
        const initial = progressFromDto(normalizeProgress(rawProgress, episode, story), episode);
        machineRef.current = createProgressMachine({
          episode: story.firstEpisode,
          episodes: story.episodes,
          storyId: story.id,
          seasonId: story.seasonId,
          initial,
          save: saveCheckpoint,
        });
        configureAccess({...access,whiteNoiseE3Available:story.id==='white-noise'?access.whiteNoiseE3Available:payload.whiteNoiseE3Available,whiteNoiseE4Available:story.id==='white-noise'?access.whiteNoiseE4Available:payload.whiteNoiseE4Available,whiteNoiseE5Available:story.id==='white-noise'?access.whiteNoiseE5Available:payload.whiteNoiseE5Available,whiteNoiseE6Available:story.id==='white-noise'?access.whiteNoiseE6Available:payload.whiteNoiseE6Available,whiteNoiseE7Available:story.id==='white-noise'?access.whiteNoiseE7Available:payload.whiteNoiseE7Available,pulseE4Available:story.id==='midnight-pulse'?access.pulseE4Available:payload.pulseE4Available,pulseE5Available:story.id==='midnight-pulse'?access.pulseE5Available:payload.pulseE5Available,memoryE4Available:story.id==='memory-for-two'?access.memoryE4Available:payload.memoryE4Available,memoryE5Available:story.id==='memory-for-two'?access.memoryE5Available:payload.memoryE5Available},story.id);
        setAdminAnalytics(payload.adminAnalytics===true);
        setLastOnlineS2E3Available(payload.lastOnlineS2E3Available===true);setLastOnlineS2E4Available(payload.lastOnlineS2E3Available===true&&payload.lastOnlineS2E4Available===true);setLastOnlineS2E5Available(payload.lastOnlineS2E3Available===true&&payload.lastOnlineS2E4Available===true&&payload.lastOnlineS2E5Available===true);
        setState(initial);
        setStoryProgress(updateSummary(summary, story.id, rawProgress));
        setLoadedStoryId(story.id);
        setLibraryAccount(payload.playerId);setLoadedIdentity(initData);
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      } finally {
        if (active) bootstrapBusy.current = false;
      }
    })();

    return () => { active = false; generationRef.current += 1; };
  }, [initData, storyId, bootstrapAttempt]);

  const refreshOwnership = useCallback(async (): Promise<boolean> => {
    const generation = generationRef.current;
    const payment = await getPaymentStatus(initData, story.id, story.seasonId);
    if (generation !== generationRef.current) return false;
    setSeason1Owned(payment.season1Owned);
    setSeason1PriceStars(payment.priceStars);
    setSeasonSaleAvailable(payment.seasonSaleAvailable!==false);
    const ready=story.id!=='white-noise'||payment.continuationAvailable===true;
    continuationReadyRef.current=ready;setContinuationAvailable(ready);
    if(story.id==='white-noise'){const e3=payment.whiteNoiseE3Available===true&&ready;wnE3ReadyRef.current=e3;setWhiteNoiseE3Available(e3);const e4=payment.whiteNoiseE4Available===true&&e3;wnE4ReadyRef.current=e4;setWhiteNoiseE4Available(e4);const e5=payment.whiteNoiseE5Available===true&&e4;wnE5ReadyRef.current=e5;setWhiteNoiseE5Available(e5);const e6=payment.whiteNoiseE6Available===true&&e5;wnE6ReadyRef.current=e6;setWhiteNoiseE6Available(e6);const e7=payment.whiteNoiseE7Available===true&&e6;wnE7ReadyRef.current=e7;setWhiteNoiseE7Available(e7);}
    if(story.id==='midnight-pulse'){const pulse4=payment.pulseE4Available===true;pulseE4ReadyRef.current=pulse4;setPulseE4Available(pulse4);const pulse5=pulse4&&payment.pulseE5Available===true;pulseE5ReadyRef.current=pulse5;setPulseE5Available(pulse5);}
    if(story.id==='memory-for-two'){const memory4=payment.memoryE4Available===true;memoryE4ReadyRef.current=memory4;setMemoryE4Available(memory4);const memory5=memory4&&payment.memoryE5Available===true;memoryE5ReadyRef.current=memory5;setMemoryE5Available(memory5);}
    setEpisodeRewindPriceStars(payment.episodeRewindPriceStars ?? 49);
    return payment.season1Owned&&ready;
  }, [initData, story.id]);

  const run = useCallback((operation: Operation | 'retry', choiceId?: string): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    const machine = machineRef.current;
    if (!machine) {
      if (operation === 'retry' && !bootstrapBusy.current) {
        bootstrapBusy.current = true;
        setBootstrapAttempt(attempt => attempt + 1);
      }
      return Promise.resolve();
    }
    if(rewindPendingRef.current)return Promise.reject(new Error(story.id==='midnight-pulse'?'PULSE_E4_REWIND_PENDING':story.id==='memory-for-two'?'MEMORY_E4_REWIND_PENDING':'WHITE_NOISE_E1_REWIND_PENDING'));
    if(story.id==='white-noise'&&!continuationReadyRef.current&&(operation==='nextEpisode'||machine.current().episodeId!=='white-noise-s1-e1'||(machine.pending()&&machine.pending()?.episodeId!=='white-noise-s1-e1')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='white-noise'&&!wnE3ReadyRef.current&&(machine.current().episodeId==='white-noise-s1-e3'||machine.pending()?.episodeId==='white-noise-s1-e3'||(operation==='nextEpisode'&&machine.current().episodeId==='white-noise-s1-e2')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='white-noise'&&!wnE4ReadyRef.current&&(machine.current().episodeId==='white-noise-s1-e4'||machine.pending()?.episodeId==='white-noise-s1-e4'||(operation==='nextEpisode'&&machine.current().episodeId==='white-noise-s1-e3')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='midnight-pulse'&&!pulseE4ReadyRef.current&&(machine.current().episodeId==='midnight-pulse-s1-e4'||machine.pending()?.episodeId==='midnight-pulse-s1-e4'||(operation==='nextEpisode'&&machine.current().episodeId==='midnight-pulse-s1-e3')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='memory-for-two'&&!memoryE5ReadyRef.current&&(machine.current().episodeId==='memory-for-two-s1-e5'||machine.pending()?.episodeId==='memory-for-two-s1-e5'||(operation==='nextEpisode'&&machine.current().episodeId==='memory-for-two-s1-e4')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='memory-for-two'&&!memoryE4ReadyRef.current&&(machine.current().episodeId==='memory-for-two-s1-e4'||machine.pending()?.episodeId==='memory-for-two-s1-e4'||(operation==='nextEpisode'&&machine.current().episodeId==='memory-for-two-s1-e3')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='white-noise'&&!wnE5ReadyRef.current&&(machine.current().episodeId==='white-noise-s1-e5'||machine.pending()?.episodeId==='white-noise-s1-e5'||(operation==='nextEpisode'&&machine.current().episodeId==='white-noise-s1-e4')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='midnight-pulse'&&(!pulseE5ReadyRef.current||!pulseE4ReadyRef.current)&&(machine.current().episodeId==='midnight-pulse-s1-e5'||machine.pending()?.episodeId==='midnight-pulse-s1-e5'||(operation==='nextEpisode'&&machine.current().episodeId==='midnight-pulse-s1-e4')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='white-noise'&&!wnE6ReadyRef.current&&(machine.current().episodeId==='white-noise-s1-e6'||machine.pending()?.episodeId==='white-noise-s1-e6'||(operation==='nextEpisode'&&machine.current().episodeId==='white-noise-s1-e5')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if(story.id==='white-noise'&&!wnE7ReadyRef.current&&(machine.current().episodeId==='white-noise-s1-e7'||machine.pending()?.episodeId==='white-noise-s1-e7'||(operation==='nextEpisode'&&machine.current().episodeId==='white-noise-s1-e6')))return Promise.reject(new Error('CONTINUATION_UNAVAILABLE'));
    if (operation !== 'retry' && machine.pending()) return Promise.reject(new Error('Retry the pending save before continuing'));
    if (operation === 'retry' && !machine.pending()) return Promise.resolve();
    if (operation !== 'retry') {
      const current = machine.current();
      pendingAnalyticsRef.current = { operation, episodeId: current.episodeId ?? story.firstEpisode.id, sceneId: current.sceneId, ...(choiceId ? { choiceId } : {}) };
    }
    setStatus('saving');
    inFlight.current = (async () => {
      try {
        const before = machine.current();
        const next = operation === 'choose'
          ? await machine.choose(choiceId ?? '')
          : operation === 'advance'
            ? await machine.advance()
            : operation === 'nextEpisode'
              ? await machine.nextEpisode()
              : await machine.retry();
        if (machineRef.current !== machine) return;
        setState(next);
        setStatus('ready');
        const pending = pendingAnalyticsRef.current;
        const episodeId = next.episodeId ?? story.firstEpisode.id;
        if (pending && next !== before) {
          if (pending.operation === 'choose') void trackEvent('choice_selected', { episodeId: pending.episodeId, sceneId: pending.sceneId, choiceId: pending.choiceId });
          if (pending.operation === 'nextEpisode') void trackEvent('episode_started', { episodeId, sceneId: next.sceneId });
          void trackEvent('scene_reached', { episodeId, sceneId: next.sceneId });
        }
        pendingAnalyticsRef.current = null;
      } catch (error) {
        if (machineRef.current === machine) {
          if(error instanceof LumiApiError&&error.status===409&&((story.id==='white-noise'&&error.message==='WHITE_NOISE_E1_REWIND_PENDING')||(story.id==='midnight-pulse'&&(error.message==='PULSE_E4_REWIND_PENDING'||error.message==='PULSE_E5_REWIND_PENDING'))||(story.id==='memory-for-two'&&error.message==='MEMORY_E4_REWIND_PENDING'))){rewindPendingRef.current=true;setRewindPending(true);}
          setStatus(machine.pending() ? 'error' : 'ready');
          if(story.id==='white-noise'&&error instanceof LumiApiError&&error.status===409&&error.message==='WHITE_NOISE_E3_NOT_RELEASED'){wnE3ReadyRef.current=false;setWhiteNoiseE3Available(false);wnE4ReadyRef.current=false;setWhiteNoiseE4Available(false);wnE5ReadyRef.current=false;setWhiteNoiseE5Available(false);wnE6ReadyRef.current=false;setWhiteNoiseE6Available(false);wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);}
          if(story.id==='white-noise'&&error instanceof LumiApiError&&error.status===409&&error.message==='WHITE_NOISE_E4_NOT_RELEASED'){wnE4ReadyRef.current=false;setWhiteNoiseE4Available(false);wnE5ReadyRef.current=false;setWhiteNoiseE5Available(false);wnE6ReadyRef.current=false;setWhiteNoiseE6Available(false);wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);}
          if(story.id==='white-noise'&&error instanceof LumiApiError&&error.status===409&&error.message==='WHITE_NOISE_E5_NOT_RELEASED'){wnE5ReadyRef.current=false;setWhiteNoiseE5Available(false);wnE6ReadyRef.current=false;setWhiteNoiseE6Available(false);wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);}
          if(story.id==='white-noise'&&error instanceof LumiApiError&&error.status===409&&error.message==='WHITE_NOISE_E6_NOT_RELEASED'){wnE6ReadyRef.current=false;setWhiteNoiseE6Available(false);wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);}
          if(story.id==='white-noise'&&error instanceof LumiApiError&&error.status===409&&error.message==='WHITE_NOISE_E7_NOT_RELEASED'){wnE7ReadyRef.current=false;setWhiteNoiseE7Available(false);}
          if(story.id==='midnight-pulse'&&error instanceof LumiApiError&&error.status===409&&error.message==='PULSE_E4_NOT_RELEASED'){pulseE4ReadyRef.current=false;setPulseE4Available(false);}
          if(story.id==='memory-for-two'&&error instanceof LumiApiError&&error.status===409&&error.message==='MEMORY_E4_NOT_RELEASED'){memoryE4ReadyRef.current=false;setMemoryE4Available(false);memoryE5ReadyRef.current=false;setMemoryE5Available(false);}
          if(story.id==='memory-for-two'&&error instanceof LumiApiError&&error.status===409&&error.message==='MEMORY_E5_NOT_RELEASED'){memoryE5ReadyRef.current=false;setMemoryE5Available(false);}
          if(story.id==='midnight-pulse'&&error instanceof LumiApiError&&error.status===409&&error.message==='PULSE_E5_NOT_RELEASED'){pulseE5ReadyRef.current=false;setPulseE5Available(false);}
          if(story.id==='midnight-pulse'&&error instanceof LumiApiError&&error.status===409&&error.message==='PULSE_E5_ANCESTRY_REQUIRED')setPulseE5AncestryRequired(true);
          if (!machine.pending()) pendingAnalyticsRef.current = null;
        }
        throw error;
      } finally {
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, [story.id]);

  const reload = useCallback(async (): Promise<void> => {
    const generation = generationRef.current;
    if (inFlight.current) await inFlight.current;
    if (generation !== generationRef.current) return;
    setStatus('loading');
    try {
      const payload = await bootstrap(initData);
      const summary = Array.isArray(payload.storyProgress) ? toReaderProgress(payload.storyProgress) : undefined;
      const [rawProgress, access] = story.id === 'last-online'
        ? [payload.progress, payload] as const
        : await Promise.all([
            loadProgress(initData, story.id, story.seasonId),
            getPaymentStatus(initData, story.id, story.seasonId),
          ]);
      if (generation !== generationRef.current) return;
      const episode = getStoryEpisode(story.id, rawProgress?.episodeId);
      const initial = progressFromDto(normalizeProgress(rawProgress, episode, story), episode);
      machineRef.current = createProgressMachine({
        episode: story.firstEpisode,
        episodes: story.episodes,
        storyId: story.id,
        seasonId: story.seasonId,
        initial,
        save: saveCheckpoint,
      });
      pendingAnalyticsRef.current = null;
      rewindPendingRef.current=false;setRewindPending(false);setPulseE5AncestryRequired(false);
      configureAccess({...access,whiteNoiseE3Available:story.id==='white-noise'?access.whiteNoiseE3Available:payload.whiteNoiseE3Available,whiteNoiseE4Available:story.id==='white-noise'?access.whiteNoiseE4Available:payload.whiteNoiseE4Available,whiteNoiseE5Available:story.id==='white-noise'?access.whiteNoiseE5Available:payload.whiteNoiseE5Available,whiteNoiseE6Available:story.id==='white-noise'?access.whiteNoiseE6Available:payload.whiteNoiseE6Available,whiteNoiseE7Available:story.id==='white-noise'?access.whiteNoiseE7Available:payload.whiteNoiseE7Available,pulseE4Available:story.id==='midnight-pulse'?access.pulseE4Available:payload.pulseE4Available,pulseE5Available:story.id==='midnight-pulse'?access.pulseE5Available:payload.pulseE5Available,memoryE4Available:story.id==='memory-for-two'?access.memoryE4Available:payload.memoryE4Available,memoryE5Available:story.id==='memory-for-two'?access.memoryE5Available:payload.memoryE5Available},story.id);
      setAdminAnalytics(payload.adminAnalytics===true);
      setLastOnlineS2E3Available(payload.lastOnlineS2E3Available===true);setLastOnlineS2E4Available(payload.lastOnlineS2E3Available===true&&payload.lastOnlineS2E4Available===true);setLastOnlineS2E5Available(payload.lastOnlineS2E3Available===true&&payload.lastOnlineS2E4Available===true&&payload.lastOnlineS2E5Available===true);
      setState(initial);
      setStoryProgress(updateSummary(summary, story.id, rawProgress));
      setLoadedStoryId(story.id);
      setLibraryAccount(payload.playerId);setLoadedIdentity(initData);
      setStatus('ready');
    } catch (error) {
      if (generation !== generationRef.current) return;
      setStatus('error');
      throw error;
    }
  }, [initData, story.id]);

  return {
    status,
    state: loadedIdentity === initData && loadedStoryId && (storyId === null || loadedStoryId === storyId) ? state : null,
    activeStoryId: loadedStoryId,
    libraryAccount:loadedIdentity===initData?libraryAccount:undefined,
    storyProgress: loadedIdentity === initData ? storyProgress : undefined,
    season1Owned,
    adminAnalytics,
    season1PriceStars,
    seasonSaleAvailable,
    continuationAvailable,
    whiteNoiseE3Available,whiteNoiseE4Available,whiteNoiseE5Available,whiteNoiseE6Available,whiteNoiseE7Available,pulseE4Available,memoryE4Available,memoryE5Available,pulseE5Available,lastOnlineS2E3Available,lastOnlineS2E4Available,lastOnlineS2E5Available,
    rewindPending,pulseE5AncestryRequired,
    episodeRewindPriceStars,
    reload,
    choose: choiceId => run('choose', choiceId),
    advance: () => run('advance'),
    nextEpisode: () => run('nextEpisode'),
    retry: () => run('retry'),
    refreshOwnership,
  };
}
