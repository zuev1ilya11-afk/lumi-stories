import {LibraryContext,readLibrary} from './features/shell/libraryState';
import { tr, useLanguage } from './i18n/language';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { trackEvent } from './analytics/events';
import { EpisodeRecap } from './features/shell/EpisodeRecap';
import { Season2Screen } from './features/shell/Season2Screen';
import { WhiteNoiseSeason2Screen } from './features/shell/WhiteNoiseSeason2Screen';
import {WHITE_NOISE_S2_ENABLED} from './api/whiteNoiseSeason2';
const canOpenSeason2=(id:string)=>id==='last-online'||id==='house-of-black-roses'||id==='white-noise'&&WHITE_NOISE_S2_ENABLED;
import { RosesSeason2DraftScreen } from './features/shell/RosesSeason2DraftScreen';
import rosesDraft from './content/house-of-black-roses/season-2/episode-1.json';
import rosesContinuation from './content/house-of-black-roses/season-2/episode-2.json';
import rosesEpisode3 from './content/house-of-black-roses/season-2/episode-3.json';
import rosesEpisode4 from './content/house-of-black-roses/season-2/episode-4.json';
import rosesEpisode5 from './content/house-of-black-roses/season-2/episode-5.json';
import { parseEpisode } from './story/schema';
const rosesPremiereEpisode=parseEpisode(rosesDraft);
const rosesContinuationEpisode=parseEpisode(rosesContinuation);
const rosesThirdEpisode=parseEpisode(rosesEpisode3);
const rosesFourthEpisode=parseEpisode(rosesEpisode4);
const rosesFifthEpisode=parseEpisode(rosesEpisode5);
import { SeasonScreen } from './features/shell/SeasonScreen';
import { BookOpening, bookOpenDuration, StartScreen, type OpeningBook } from './features/shell/StartScreen';
import { AdminAnalyticsScreen } from './features/shell/AdminAnalyticsScreen';
import { StoryScreen } from './features/story/StoryScreen';
import { RereadScreen } from './features/story/RereadScreen';
import { completedEpisodes, createRereadSession } from './progress/reread';
import { useProgress } from './progress/useProgress';
import { isCompleted, recentStory, type ReaderProgress } from './progress/readerProgress';
import { createProgressMachine, progressFromDto, type ProgressState } from './progress/model';
import { getScene } from './story/engine';
import { getNextStoryEpisode, getStoryEpisode, getStoryRuntime } from './story/stories';
import { getTelegramContext, readyTelegramApp, TelegramContextError, type TelegramContext } from './telegram/telegram';
import { resolveSharedStory } from './telegram/sharing';

function isProductionBuild(): boolean {
  return import.meta.env.PROD;
}

type StoryFrameProps = {
  storyId: string;
  progress: ProgressState;
  status?: string;
  season1Owned: boolean;
  season1PriceStars: number;
  seasonSaleAvailable?:boolean;
  continuationAvailable?:boolean;
  whiteNoiseE3Available?:boolean;
  whiteNoiseE4Available?:boolean;
  pulseE4Available?:boolean;
  memoryE4Available?:boolean;
  whiteNoiseE5Available?:boolean;
  pulseE5Available?:boolean;
  whiteNoiseE6Available?:boolean;
  whiteNoiseE7Available?:boolean;
  memoryE5Available?:boolean;
  lastOnlineS2E3Available?:boolean;
  lastOnlineS2E4Available?:boolean;
  lastOnlineS2E5Available?:boolean;
  rewindPending?:boolean;
  pulseE5AncestryRequired?:boolean;
  onReloadContinuation?():Promise<void>;
  episodeRewindPriceStars: number;
  initialScreen?: 'start' | 'season' | 'story' | 'season2';
  storyProgress?: ReaderProgress;
  onOpenStory?(storyId: string, season?:2, book?:OpeningBook): void;
  initialBook?:OpeningBook;
  onBeginBook?(book:OpeningBook,animate:boolean):void;
  onSeason2Ready?():void;
  onRewindComplete?(episodeId: string): Promise<void>;
  onChoose(id: string): Promise<void>;
  onAdvance(): Promise<void>;
  onNextEpisode(): Promise<void>;
  onRefreshOwnership?(): Promise<boolean>;
  onRetry?(): Promise<void>;
  analytics?: boolean;
  userDisplayName?: string;
  adminInitData?:string;
  readerInitData?:string;
};

function StoryFrame(props: StoryFrameProps) {
  const [recapEpisodeId, setRecapEpisodeId] = useState<string>();
  const [libraryResume,setLibraryResume]=useState(props.initialBook?.resume&&props.initialBook.season===2?props.initialBook.chapter:undefined);
  const [startTab, setStartTab] = useState<'home' | 'stories' | 'settings'>('home');
  const story = getStoryRuntime(props.storyId);
  const { sceneId, storyState } = props.progress;
  const episode = getStoryEpisode(props.storyId, props.progress.episodeId);
  const hasProgress = Boolean(props.storyProgress?.[props.storyId]) || episode.id !== story.firstEpisode.id || sceneId !== story.firstEpisode.startSceneId;
  const episodeCompleted = getScene(episode, sceneId).kind === 'terminal';
  const continuationClosed=props.storyId==='white-noise'&&props.continuationAvailable===false;
  const e3Closed=props.storyId==='white-noise'&&props.whiteNoiseE3Available!==true;
  const e4Closed=props.storyId==='white-noise'&&(props.whiteNoiseE4Available!==true||e3Closed);
  const e5Closed=props.storyId==='white-noise'&&(props.whiteNoiseE5Available!==true||e4Closed);
  const e6Closed=props.storyId==='white-noise'&&(props.whiteNoiseE6Available!==true||e5Closed);
  const e7Closed=props.storyId==='white-noise'&&(props.whiteNoiseE7Available!==true||e6Closed);
  const e3EntitlementMissing=props.storyId==='white-noise'&&['white-noise-s1-e3','white-noise-s1-e4','white-noise-s1-e5','white-noise-s1-e6','white-noise-s1-e7'].includes(episode.id)&&!props.season1Owned;
  const pulse4Closed=props.storyId==='midnight-pulse'&&props.pulseE4Available!==true;
  const pulse5Closed=props.storyId==='midnight-pulse'&&(pulse4Closed||props.pulseE5Available!==true);
  const memory4Closed=props.storyId==='memory-for-two'&&props.memoryE4Available!==true;
  const memory5Closed=props.storyId==='memory-for-two'&&(props.memoryE5Available!==true||memory4Closed);
  const pulse4EntitlementMissing=props.storyId==='midnight-pulse'&&['midnight-pulse-s1-e4','midnight-pulse-s1-e5'].includes(episode.id)&&!props.season1Owned;
  const memory4EntitlementMissing=props.storyId==='memory-for-two'&&['memory-for-two-s1-e4','memory-for-two-s1-e5'].includes(episode.id)&&!props.season1Owned;
  const pulseRewriteUnavailable=props.storyId==='midnight-pulse'&&['midnight-pulse-s1-e4','midnight-pulse-s1-e5'].includes(episode.id);
  const memoryRewriteUnavailable=props.storyId==='memory-for-two'&&['memory-for-two-s1-e4','memory-for-two-s1-e5'].includes(episode.id);
  const savedContinuationClosed=(continuationClosed&&episode.id!=='white-noise-s1-e1')||(e3Closed&&episode.id==='white-noise-s1-e3')||(e4Closed&&episode.id==='white-noise-s1-e4')||(e5Closed&&episode.id==='white-noise-s1-e5')||(e6Closed&&episode.id==='white-noise-s1-e6')||(e7Closed&&episode.id==='white-noise-s1-e7')||e3EntitlementMissing||(pulse4Closed&&episode.id==='midnight-pulse-s1-e4')||(pulse5Closed&&episode.id==='midnight-pulse-s1-e5')||pulse4EntitlementMissing||(memory4Closed&&episode.id==='memory-for-two-s1-e4')||(memory5Closed&&episode.id==='memory-for-two-s1-e5')||memory4EntitlementMissing;
  const directResume = !savedContinuationClosed && props.storyProgress !== undefined && hasProgress && !episodeCompleted;
  const [screen, setScreen] = useState<'start' | 'season' | 'story' | 'recap' | 'reread' | 'admin' | 'season2'>(
    props.initialScreen === 'story' && !directResume ? 'season' : props.initialScreen ?? 'start'
  );

  const canReread = !savedContinuationClosed && (props.status === undefined || props.status === 'ready') && completedEpisodes(story, props.progress).length > 0;
  const [rereadEpisodeId, setRereadEpisodeId] = useState<string>();
  const verifiedIds = useMemo(() => {
    if (!canReread || screen !== 'season') return undefined;
    try {
      return new Set(createRereadSession(story, props.progress).episodes.map(e => e.id));
    } catch {
      // Keep the existing whole-season recovery notice available for legacy saves.
      return undefined;
    }
  }, [canReread, screen, story, props.progress]);
  function openReread(episodeId?: string) {
    if (!canReread || (episodeId !== undefined && !verifiedIds?.has(episodeId))) return;
    setRereadEpisodeId(episodeId);
    setScreen('reread');
  }
  const rereadFromStart = canReread ? () => openReread() : undefined;

  function openSavedEpisode() {
    setScreen('story');
    if (savedContinuationClosed) return;
    if (props.analytics) void trackEvent('episode_started', { episodeId: episode.id, sceneId });
  }

  // A direct catalog resume enters the same reader as opening a saved episode.
  useEffect(() => {
    if (props.initialScreen === 'story' && directResume && props.analytics) {
      void trackEvent('episode_started', { episodeId: episode.id, sceneId });
    }
  }, []);

  function openHomeStory() {
    const recentId = recentStory(props.storyProgress);
    if (recentId && recentId !== props.storyId) props.onOpenStory?.(recentId);
    else if (directResume) openSavedEpisode();
    else setScreen('season');
  }

  function openStory(storyId: string, season?:2, book?:OpeningBook) {
    if(book && props.onOpenStory){props.onOpenStory(storyId,season,book);return;}
    if (storyId === props.storyId) {
      // The selected second volume opens its existing signed season screen,
      // never resumes S1; that screen still requires server-attested eligibility.
      if(season===2){
        setScreen(canOpenSeason2(storyId)&&props.readerInitData?'season2':'season');
        return;
      }
      if (directResume) openSavedEpisode();
      else setScreen('season');
      return;
    }
    if(season===2)props.onOpenStory?.(storyId,2); else props.onOpenStory?.(storyId);
  }

  function openRecap(episodeId: string) {
    const selectedIndex = story.episodes.findIndex(candidate => candidate.id === episodeId);
    const currentIndex = story.episodes.findIndex(candidate => candidate.id === episode.id);
    const completed = selectedIndex >= 0 && (selectedIndex < currentIndex || (selectedIndex === currentIndex && episodeCompleted));
    if (!completed) return;
    setRecapEpisodeId(episodeId);
    setScreen('recap');
  }

  if (screen === 'reread' && canReread) return <RereadScreen story={story} canonical={props.progress} startEpisodeId={rereadEpisodeId} onExit={() => setScreen('season')} />;
  if (screen === 'admin' && props.adminInitData) return <AdminAnalyticsScreen initData={props.adminInitData} onBack={()=>{setStartTab('settings');setScreen('start');}} />;
  if (screen === 'start') return <StartScreen
    initialTab={startTab}
    readerInitData={props.readerInitData}
    onStart={() => directResume ? openSavedEpisode() : setScreen('season')}
    onHomeStart={openHomeStory}
    storyProgress={props.storyProgress}
    onOpenStory={openStory}
    onOpenBook={props.onBeginBook?(book,animate)=>{props.onBeginBook?.(book,animate);openStory(book.storyId,book.season===2?2:undefined,book);}:undefined}
    userDisplayName={props.userDisplayName}
    onOpenAdmin={props.adminInitData ? ()=>setScreen('admin') : undefined}
    hasProgress={hasProgress}
    currentStoryId={props.storyId}
    currentEpisodeId={episode.id}
    currentEpisodeCompleted={episodeCompleted}
    season1Owned={props.season1Owned}
    season1PriceStars={props.season1PriceStars}
    seasonSaleAvailable={props.seasonSaleAvailable}
    whiteNoiseE3Available={props.whiteNoiseE3Available}
    whiteNoiseE4Available={props.whiteNoiseE4Available}
    pulseE4Available={props.pulseE4Available}
    memoryE4Available={props.memoryE4Available}
    whiteNoiseE5Available={props.whiteNoiseE5Available}
    pulseE5Available={props.pulseE5Available}
    whiteNoiseE6Available={props.whiteNoiseE6Available}
    whiteNoiseE7Available={props.whiteNoiseE7Available}
    memoryE5Available={props.memoryE5Available}
    lastOnlineS2E3Available={props.lastOnlineS2E3Available}
    lastOnlineS2E4Available={props.lastOnlineS2E4Available}
    lastOnlineS2E5Available={props.lastOnlineS2E5Available}
  />;
  if(screen==='season2'&&props.storyId==='white-noise'&&WHITE_NOISE_S2_ENABLED&&props.readerInitData)return <WhiteNoiseSeason2Screen key={props.readerInitData} initData={props.readerInitData} resumeChapter={libraryResume} onInitialReady={props.onSeason2Ready} onBack={()=>{setLibraryResume(undefined);setScreen('season')}} onOpenLibrary={()=>{setLibraryResume(undefined);setStartTab('stories');setScreen('start');}}/>;
  if(screen==='season2'&&props.storyId==='house-of-black-roses'&&props.readerInitData&&rosesPremiereEpisode)return <RosesSeason2DraftScreen key={props.readerInitData} initData={props.readerInitData} premiere={rosesPremiereEpisode} continuation={rosesContinuationEpisode} third={rosesThirdEpisode} fourth={rosesFourthEpisode} fifth={rosesFifthEpisode} resumeChapter={libraryResume} onInitialReady={props.onSeason2Ready} onBack={()=>{setLibraryResume(undefined);setScreen('season')}} onOpenLibrary={()=>{setLibraryResume(undefined);setStartTab('stories');setScreen('start');}}/>;
  if(screen==='season2'&&props.storyId==='last-online'&&props.readerInitData)return <Season2Screen key={props.readerInitData} initData={props.readerInitData} episode3Available={props.lastOnlineS2E3Available} episode4Available={props.lastOnlineS2E4Available} episode5Available={props.lastOnlineS2E5Available} resumeChapter={libraryResume} onInitialReady={props.onSeason2Ready} onBack={()=>{setLibraryResume(undefined);setScreen('season')}} onOpenLibrary={()=>{setLibraryResume(undefined);setStartTab('stories');setScreen('start');}}/>;
  if (screen === 'season') return <SeasonScreen
    storyId={props.storyId}
    hasProgress={hasProgress}
    currentEpisodeId={episode.id}
    episodeCompleted={episodeCompleted}
    season1Owned={props.season1Owned}
    season1PriceStars={props.season1PriceStars}
    seasonSaleAvailable={props.seasonSaleAvailable}
    continuationAvailable={props.continuationAvailable}
    whiteNoiseE3Available={props.whiteNoiseE3Available}
    whiteNoiseE4Available={props.whiteNoiseE4Available}
    pulseE4Available={props.pulseE4Available}
    memoryE4Available={props.memoryE4Available}
    whiteNoiseE5Available={props.whiteNoiseE5Available}
    pulseE5Available={props.pulseE5Available}
    whiteNoiseE6Available={props.whiteNoiseE6Available}
    whiteNoiseE7Available={props.whiteNoiseE7Available}
    memoryE5Available={props.memoryE5Available}
    onPlay={openSavedEpisode}
    onOpenSeason2={canOpenSeason2(props.storyId)&&props.readerInitData&&props.status==='ready'?()=>setScreen('season2'):undefined}
    season2InitData={props.readerInitData}
    onOpenRecap={openRecap}
    onReread={rereadFromStart}
    verifiedIds={verifiedIds}
    onReplayEpisode={verifiedIds ? openReread : undefined}
    onBack={() => { setStartTab('stories'); setScreen('start'); }}
  />;
  if (screen === 'recap' && recapEpisodeId) return <EpisodeRecap
    episodeId={recapEpisodeId}
    rewindPriceStars={props.episodeRewindPriceStars}
    onReread={rereadFromStart}
    rewindUnavailable={memoryRewriteUnavailable||pulseRewriteUnavailable||(props.storyId==='white-noise'&&episode.id!=='white-noise-s1-e1')}
    onRewindComplete={props.onRewindComplete && !pulseRewriteUnavailable && !memoryRewriteUnavailable && !(props.storyId==='white-noise'&&episode.id!=='white-noise-s1-e1') ? async (episodeId) => {
      await props.onRewindComplete?.(episodeId);
      setRecapEpisodeId(undefined);
      setScreen('story');
    } : undefined}
    onBack={() => setScreen('season')}
  />;
  if(savedContinuationClosed)return <main className="lumi-shell lumi-shell--error"><p role="status">{tr(e3EntitlementMissing||pulse4EntitlementMissing||memory4EntitlementMissing?'Доступ к сезону не подтверждён. Ваш прогресс сохранён.':'Продолжение временно недоступно. Ваш прогресс сохранён.')}</p><button className="lumi-primary" type="button" onClick={()=>void props.onReloadContinuation?.().catch(()=>undefined)}>{tr('Проверить доступ')}</button><button type="button" className="lumi-primary" onClick={()=>setScreen('season')}>{tr('К сезону')}</button></main>;
  return (
    <>
      <StoryScreen
        storyId={props.storyId}
        seasonId={story.seasonId}
        episode={episode}
        sceneId={sceneId}
        state={storyState}
        onChoose={props.onChoose}
        onAdvance={props.onAdvance}
        nextEpisode={continuationClosed||(e3Closed&&episode.id==='white-noise-s1-e2')||(e4Closed&&episode.id==='white-noise-s1-e3')||(e5Closed&&episode.id==='white-noise-s1-e4')||(e6Closed&&episode.id==='white-noise-s1-e5')||(e7Closed&&episode.id==='white-noise-s1-e6')||(pulse4Closed&&episode.id==='midnight-pulse-s1-e3')||(pulse5Closed&&episode.id==='midnight-pulse-s1-e4')||(memory4Closed&&episode.id==='memory-for-two-s1-e3')||(memory5Closed&&episode.id==='memory-for-two-s1-e4')?undefined:getNextStoryEpisode(props.storyId, episode.id)}
        onNextEpisode={props.onNextEpisode}
        onMenu={() => setScreen('season')}
        season2InitData={props.readerInitData}
        onOpenSeason2={canOpenSeason2(props.storyId)&&props.readerInitData&&props.status==='ready'?()=>setScreen('season2'):undefined}
        onOpenLibrary={() => {setStartTab('stories');setScreen('start');}}
        disabled={props.status === 'loading' || props.status === 'saving' || props.status === 'error'}
        analytics={props.analytics}
        season1Owned={props.season1Owned}
        season1PriceStars={props.season1PriceStars}
    seasonSaleAvailable={props.seasonSaleAvailable}
        onRefreshOwnership={props.onRefreshOwnership}
      />
      {props.status === 'error' && props.onRetry ? (
        <aside className="lumi-save-error" role="alert">{props.pulseE5AncestryRequired ? <>{tr("Не удалось подтвердить предыдущий выбор. Ваш прогресс сохранён.")}<button type="button" onClick={()=>void props.onReloadContinuation?.().catch(()=>undefined)}>{tr("Проверить")}</button></> : props.rewindPending ? <>{tr((props.storyId==='midnight-pulse'||props.storyId==='memory-for-two')?"Дождитесь подтверждения изменения прошлой главы, затем обновите историю.":"Дождитесь подтверждения изменения первой главы, затем обновите историю.")}<button type="button" onClick={()=>void props.onReloadContinuation?.().catch(()=>undefined)}>{tr("Проверить")}</button></> : <>{tr("Не удалось сохранить.")}<button type="button" onClick={() => void props.onRetry?.().catch(() => undefined)}>{tr("Повторить")}</button></>}</aside>
      ) : null}
    </>
  );
}

function ConnectedPrototype({ context }: { context: TelegramContext }) {
  const [sharedStoryId] = useState(() => resolveSharedStory(context.initData));
  const [selectedStoryId, setStoryId] = useState<string | null>(sharedStoryId ?? null);
  const [selectionRevision, setSelectionRevision] = useState(0);
  const [initialScreen, setInitialScreen] = useState<'start' | 'season' | 'story' | 'season2'>(sharedStoryId ? 'season' : 'start');
  const progress = useProgress(context.initData, selectedStoryId);
  const storyId = progress.activeStoryId;
  const [initialBook,setInitialBook]=useState<OpeningBook>();
  const library=useMemo(()=>readLibrary(progress.libraryAccount),[progress.libraryAccount]);
  const [opening,setOpening]=useState<{book:OpeningBook;animate:boolean;elapsed:boolean;seasonReady:boolean;exiting:boolean}>();
  const openingBook=opening?.book;
  const beginBook=useCallback((book:OpeningBook,animate:boolean)=>{
    setOpening({book,animate,elapsed:!animate,seasonReady:false,exiting:false});
  },[]);
  const seasonReady=useCallback(()=>setOpening(current=>current&&!current.seasonReady?{...current,seasonReady:true}:current),[]);
  useEffect(()=>{
    if(!openingBook||!opening?.animate)return;
    const timer=setTimeout(()=>setOpening(current=>current?.book===openingBook?{...current,elapsed:true}:current),bookOpenDuration);
    return ()=>clearTimeout(timer);
  },[openingBook,opening?.animate]);
  const loadFailed=progress.status==='error'&&!progress.state;
  const loaded=Boolean(progress.state&&storyId===openingBook?.storyId&&progress.status==='ready');
  const ready=loadFailed||(loaded&&(openingBook?.season!==2||opening?.seasonReady));
  useEffect(()=>{
    if(!opening||!opening.elapsed||!ready||opening.exiting)return;
    if(!opening.animate){setOpening(undefined);return;}
    setOpening(current=>current?.book===opening.book?{...current,exiting:true}:current);
  },[opening,ready]);
  useEffect(()=>{
    if(!opening?.exiting)return;
    const timer=setTimeout(()=>setOpening(current=>current?.book===opening.book?undefined:current),180);
    return ()=>clearTimeout(timer);
  },[opening]);

  useEffect(() => {
    readyTelegramApp();
    void trackEvent('app_opened');
  }, []);

  function selectStory(nextStoryId: string, season?:2, book?:OpeningBook) {
    setInitialBook(book);
    setStoryId(nextStoryId);
    const checkpoint = progress.storyProgress?.[nextStoryId];
    setInitialScreen(season===2?(canOpenSeason2(nextStoryId)?'season2':'season'):(!book||book.resume) && checkpoint && !isCompleted(checkpoint) ? 'story' : 'season');
    setSelectionRevision(revision => revision + 1);
  }

  const content=loadFailed?<main className="lumi-shell lumi-shell--error"><p role="alert">{tr("Не удалось загрузить историю.")}</p><button className="lumi-primary" type="button" onClick={() => void progress.retry().catch(() => undefined)}>{tr("Повторить")}</button></main> :!progress.state||!storyId ? <main className="lumi-shell">{!opening&&<p>{tr("Загружаем историю…")}</p>}</main> : <StoryFrame
    key={`${storyId}:${selectionRevision}`}
    storyId={storyId}
    initialScreen={initialScreen}
    initialBook={initialBook}
    progress={progress.state}
    storyProgress={progress.storyProgress}
    status={progress.status}
    season1Owned={progress.season1Owned}
    season1PriceStars={progress.season1PriceStars}
    seasonSaleAvailable={progress.seasonSaleAvailable}
    continuationAvailable={progress.continuationAvailable}
    whiteNoiseE3Available={progress.whiteNoiseE3Available}
    whiteNoiseE4Available={progress.whiteNoiseE4Available}
    pulseE4Available={progress.pulseE4Available}
    memoryE4Available={progress.memoryE4Available}
    whiteNoiseE5Available={progress.whiteNoiseE5Available}
    pulseE5Available={progress.pulseE5Available}
    whiteNoiseE6Available={progress.whiteNoiseE6Available}
    whiteNoiseE7Available={progress.whiteNoiseE7Available}
    memoryE5Available={progress.memoryE5Available}
    lastOnlineS2E3Available={progress.lastOnlineS2E3Available}
    lastOnlineS2E4Available={progress.lastOnlineS2E4Available}
    lastOnlineS2E5Available={progress.lastOnlineS2E5Available}
    rewindPending={progress.rewindPending}
    pulseE5AncestryRequired={progress.pulseE5AncestryRequired}
    onReloadContinuation={progress.reload}
    episodeRewindPriceStars={progress.episodeRewindPriceStars}
    userDisplayName={context.userDisplayName}
    adminInitData={progress.adminAnalytics ? context.initData : undefined}
    readerInitData={context.initData}
    onOpenStory={selectStory}
    onBeginBook={beginBook}
    onSeason2Ready={seasonReady}
    onRewindComplete={async () => { await progress.reload(); }}
    onChoose={progress.choose}
    onAdvance={progress.advance}
    onNextEpisode={progress.nextEpisode}
    onRefreshOwnership={progress.refreshOwnership}
    onRetry={progress.retry}
    analytics
  />;
  return <LibraryContext.Provider value={library}>{content}{opening&&<BookOpening book={opening.book} persistent animate={opening.animate} exiting={opening.exiting}/>}</LibraryContext.Provider>;
}

function LocalStoryPrototype({ storyId, initialScreen, onOpenStory }: { storyId: string; initialScreen: 'start' | 'season'; onOpenStory(storyId: string): void }) {
  const story = getStoryRuntime(storyId);
  const [machine] = useState(() => createProgressMachine({
    episode: story.firstEpisode,
    episodes: story.episodes,
    storyId: story.id,
    seasonId: story.seasonId,
    initial: progressFromDto(null, story.firstEpisode),
    save: async progress => progress,
  }));
  const [progress, setProgress] = useState(machine.current());
  return <StoryFrame
    storyId={storyId}
    initialScreen={initialScreen}
    progress={progress}
    whiteNoiseE3Available={true}
    whiteNoiseE4Available={true}
    pulseE4Available={true}
    memoryE4Available={true}
    whiteNoiseE5Available={true}
    pulseE5Available={true}
    whiteNoiseE6Available={true}
    whiteNoiseE7Available={true}
    memoryE5Available={true}
    season1Owned
    season1PriceStars={story.free ? 0 : story.id === 'house-of-black-roses' ? 249 : 149}
    episodeRewindPriceStars={49}
    userDisplayName={tr("Игрок LUMI")}
    onOpenStory={onOpenStory}
    onChoose={async id => { setProgress(await machine.choose(id)); }}
    onAdvance={async () => { setProgress(await machine.advance()); }}
    onNextEpisode={async () => { setProgress(await machine.nextEpisode()); }}
  />;
}

function LocalPrototype() {
  const [storyId, setStoryId] = useState('last-online');
  const [revision, setRevision] = useState(0);
  const [initialScreen, setInitialScreen] = useState<'start' | 'season'>('start');
  function selectStory(nextStoryId: string) {
    setStoryId(nextStoryId);
    setInitialScreen('season');
    setRevision(value => value + 1);
  }
  return <LocalStoryPrototype key={`${storyId}:${revision}`} storyId={storyId} initialScreen={initialScreen} onOpenStory={selectStory} />;
}

export function App({ production = isProductionBuild() }: { production?: boolean } = {}) {
  const language = useLanguage();
  useEffect(()=>{document.documentElement.lang=language;},[language]);
  let context: TelegramContext | null = null;
  try {
    context = getTelegramContext({ production });
  } catch (error) {
    if (!production && error instanceof TelegramContextError && error.code === 'TELEGRAM_DEV_CONTEXT_NOT_CONFIGURED') {
      return <LocalPrototype />;
    }
    if (error instanceof TelegramContextError && error.code === 'TELEGRAM_CONTEXT_REQUIRED') {
      return <main className="lumi-shell lumi-shell--error" aria-label="LUMI"><h1>LUMI</h1><p>{tr("Откройте LUMI из Telegram")}</p></main>;
    }
    throw error;
  }
  return context ? <ConnectedPrototype key={context.initData} context={context} /> : <LocalPrototype />;
}
