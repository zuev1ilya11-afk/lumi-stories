import {WHITE_NOISE_S2_E2_ENABLED} from '../../api/whiteNoiseSeason2Episode2';
import {WHITE_NOISE_S2_ENABLED} from '../../api/whiteNoiseSeason2';
import {SoundSettings} from '../audio/SoundControl';
import {useReaderAudio} from '../audio/useReaderAudio';
import { HomeWaterSurface } from './homeArt/HomeWaterSurface';
import { PaperCurl } from './PaperCurl';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { LANGUAGES, getLanguage, setLanguage, tr, useLanguage } from '../../i18n/language';
import { localizedStory } from '../../i18n/catalog';
import { useReducedMotion } from '../story/useReducedMotion';
import { useInterfacePreference } from '../../interfacePreferences';
import { publicAsset } from '../../publicAsset';
import { STORY_CATALOG, getStoryCatalogEntry } from '../../story/catalog';
import { getEpisodeNumber } from '../../story/episodes';
import { isCompleted, recentStory, type ReaderProgress } from '../../progress/readerProgress';

type StartScreenProps = {
  onStart(): void;
  onHomeStart?(): void;
  initialTab?: StartTab;
  onOpenStory?(storyId: string, season?: 2): void;
  onOpenBook?(book: OpeningBook, animate: boolean): void;
  userDisplayName?: string;
  hasProgress?: boolean;
  currentStoryId?: string;
  currentEpisodeId?: string;
  currentEpisodeCompleted?: boolean;
  storyProgress?: ReaderProgress;
  season1Owned?: boolean;
  season1PriceStars?: number;
  seasonSaleAvailable?:boolean;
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
  onOpenAdmin?():void;
};

type StartTab = 'home' | 'stories' | 'profile' | 'settings';

const FEATURES = [
  "Погружайся в новые миры",
  "Герои, которые трогают",
  "Твой путь, твои решения",
] as const;

function Icon({ name }: { name: 'home' | 'book' | 'heart' | 'spark' | 'people' | 'profile' | 'settings' | 'play' | 'arrow' }) {
  const paths = {
    home: 'm3 10 9-7 9 7v11h-7v-7h-4v7H3Z',
    play: 'm8 4 13 8-13 8Z',
    arrow: 'M4 12h15m-6-6 6 6-6 6',
    book: 'M12 5C8 2 4 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-2-1-6-2-10 1Zm0 0v15',
    heart: 'M20.5 5.5c-2-2-5.5-2-8.5 1-3-3-6.5-3-8.5-1s-2 5.5 0 8L12 21l8.5-7.5c2-2.5 2-6 0-8Z',
    spark: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
    people: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 21v-3a7 7 0 0 1 14 0v3M20 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 2 4M4 5a3 3 0 0 0 0 6m-1 3a5 5 0 0 0-2 4',
    profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 22v-2a8 8 0 0 1 16 0v2',
    settings: 'm9 3 1-2h4l1 2 3 2 2 1 2 3-1 3v3l-2 3-3 1-2 2h-4l-2-2-3-1-2-3v-3L1 9l2-3 2-1 4-2ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function avatarInitial(displayName: string): string {
  const name = displayName.trim();
  if (!name) return 'L';
  const first = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name)[Symbol.iterator]().next().value?.segment
    : Array.from(name)[0];
  return (first || 'L').toUpperCase();
}

function episodeLabel(id?: string): string {
  return tr("Эпизод {0}", getEpisodeNumber(id));
}

function Navigation({ tab, onTab }: { tab: StartTab; onTab(tab: StartTab): void }) {
  return (
    <nav className="lumi-start__nav" aria-label={tr("Навигация LUMI")}>
      <button type="button" className={tab === 'home' ? 'is-active' : ''} aria-current={tab === 'home' ? 'page' : undefined} onClick={() => onTab('home')}>
        <Icon name="home" />
        {tr("Главная")}
      </button>
      <button type="button" className={tab === 'stories' ? 'is-active' : ''} aria-current={tab === 'stories' ? 'page' : undefined} onClick={() => onTab('stories')}>
        <Icon name="book" />
        {tr("Истории")}
      </button>
      <button type="button" className={tab === 'profile' ? 'is-active' : ''} aria-current={tab === 'profile' ? 'page' : undefined} onClick={() => onTab('profile')}>
        <Icon name="profile" />
        {tr("Профиль")}
      </button>
      <button type="button" className={tab === 'settings' ? 'is-active' : ''} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => onTab('settings')}>
        <Icon name="settings" />
        {tr("Настройки")}
      </button>
    </nav>
  );
}

function countLabel(count: number, forms: [string, string, string]): string {
  const last = count % 10, lastTwo = count % 100;
  const form = getLanguage() !== "ru" ? (count === 1 ? forms[0] : forms[2]) : lastTwo >= 11 && lastTwo <= 14 ? forms[2] : last === 1 ? forms[0] : last >= 2 && last <= 4 ? forms[1] : forms[2];
  return tr(`{0} ${form}`, count);
}

function season2Published(story:(typeof STORY_CATALOG)[number],lastOnlineS2E3Available:boolean,lastOnlineS2E4Available:boolean,lastOnlineS2E5Available:boolean):number {
 if(story.id==='white-noise')return WHITE_NOISE_S2_E2_ENABLED?2:WHITE_NOISE_S2_ENABLED?1:0;
 const count=story.additionalPublishedEpisodes??0;
 return story.id==='last-online'?Math.min(count,!lastOnlineS2E3Available?2:!lastOnlineS2E4Available?3:!lastOnlineS2E5Available?4:5):count;
}
function publishedCount(story: (typeof STORY_CATALOG)[number],whiteNoiseE3Available:boolean,whiteNoiseE4Available:boolean,whiteNoiseE5Available:boolean,whiteNoiseE6Available:boolean,whiteNoiseE7Available:boolean,lastOnlineS2E3Available:boolean,lastOnlineS2E4Available:boolean,lastOnlineS2E5Available:boolean,pulseE4Available:boolean,memoryE4Available:boolean,memoryE5Available:boolean,pulseE5Available:boolean): number {
  return story.episodes.filter(episode => Boolean(episode.id)&&!(episode.id==='white-noise-s1-e3'&&!whiteNoiseE3Available)&&!(episode.id==='white-noise-s1-e4'&&(!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e5'&&(!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e6'&&(!whiteNoiseE6Available||!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e7'&&(!whiteNoiseE7Available||!whiteNoiseE6Available||!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='midnight-pulse-s1-e4'&&!pulseE4Available)&&!(episode.id==='midnight-pulse-s1-e5'&&(!pulseE5Available||!pulseE4Available))&&!(episode.id==='memory-for-two-s1-e4'&&!memoryE4Available)&&!(episode.id==='memory-for-two-s1-e5'&&(!memoryE5Available||!memoryE4Available))).length + season2Published(story,lastOnlineS2E3Available,lastOnlineS2E4Available,lastOnlineS2E5Available);
}

function episodeCount(count: number): string {
  return countLabel(count, ['эпизод', 'эпизода', 'эпизодов']);
}

// These are published S2 illustrations, not additional catalog entries.
const season2Covers: Record<string, string> = {
  'white-noise': 'assets/white-noise/season-2/ep1/room-box-close.webp',
  'last-online': 'assets/last-online/season-2/ep1/screening.webp',
  'house-of-black-roses': 'assets/house-of-black-roses/season-2/ep1/ash-rose.webp',
};
export const bookOpenDuration = 580;
export type OpeningBook = { storyId: string; season: 1 | 2; title: string; cover?: string };

function BookCover({ title, season, cover }: { title: string; season: 1 | 2; cover?: string }) {
  return <span className="lumi-book__cover" aria-hidden="true">
    {cover ? <img src={publicAsset(cover)} alt="" /> : <span className="lumi-book__ornament"><Icon name="spark" /></span>}
    <span className="lumi-book__foil" data-title={title}><span>{season === 1 ? 'I' : 'II'}</span></span>
  </span>;
}

export function BookOpening({book,persistent=false,animate=true,exiting=false}: {book: OpeningBook;persistent?:boolean;animate?:boolean;exiting?:boolean}) {
  return <div className={`lumi-book-opening${persistent?" lumi-book-opening--persistent":""}${!animate?" is-static":""}${exiting?" is-exiting":""}`} style={persistent?{'--book-photo':`url("${publicAsset("assets/ui/lumi-antique-book.webp")}")`} as CSSProperties:undefined} role={persistent?"status":undefined} aria-label={persistent?tr("Загружаем историю…"):undefined} aria-hidden={persistent?undefined:true}>
    <div className="lumi-book-opening__halo" />
    <div className="lumi-book-opening__glints" />
    <div className="lumi-book-opening__volume">
      <div className="lumi-book-opening__paper">{!persistent&&<span><Icon name="spark" /><strong>{book.title}</strong><small>{book.season === 1 ? "I" : "II"}</small></span>}</div>
      {persistent&&<PaperCurl animate={animate}/>}
      <div className="lumi-book-opening__front">
        <BookCover title={book.title} season={book.season} cover={book.cover} />
        <span className="lumi-book-opening__inside" />
      </div>
    </div>
    {persistent&&<div className="lumi-book-opening__caption" aria-hidden="true"><strong>{book.title}</strong><small>{book.season===1?"I":"II"}</small></div>}
  </div>;
}

// The SVG shares the exact background image coordinate system. Its water mask
// follows the canal banks in the original 941 × 1672 illustration.
function HomeWaterAtmosphere() {
  const id = useId();
  return (
    <svg className="lumi-start__water-atmosphere" viewBox="0 0 941 1672" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}-water`}>
          <path d="M206 779 Q255 759 352 761 L729 763 Q819 763 867 785 L844 881 803 983 754 1105 687 1194 601 1302 534 1360 459 1325 371 1222 293 1115 233 987 209 875Z" />
        </clipPath>
        <linearGradient id={`${id}-tail`} x1="100%" x2="0%">
          <stop stopColor="#ffde9a" stopOpacity="0" />
          <stop offset=".76" stopColor="#ffe4b2" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff9df" />
        </linearGradient>
        <linearGradient id={`${id}-water-light`} gradientUnits="userSpaceOnUse" x1="825" y1="1181" x2="735" y2="1126">
          <stop stopColor="#e9b86f" stopOpacity="0" />
          <stop offset=".35" stopColor="#ffdc9a" stopOpacity=".43" />
          <stop offset=".78" stopColor="#fff0bd" stopOpacity=".82" />
          <stop offset="1" stopColor="#fff7df" />
        </linearGradient>
        <radialGradient id={`${id}-fog`}>
          <stop stopColor="#d6d5e8" stopOpacity=".53" />
          <stop offset=".46" stopColor="#bfc6dc" stopOpacity=".30" />
          <stop offset="1" stopColor="#a8b7d2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="lumi-start__bank-fog lumi-start__bank-fog--left" fill={`url(#${id}-fog)`}>
        <ellipse cx="81" cy="746" rx="143" ry="46" opacity=".67" />
        <ellipse cx="146" cy="769" rx="128" ry="30" opacity=".73" />
        <g className="lumi-start__fog-wisp lumi-start__fog-wisp--left">
          <ellipse cx="132" cy="748" rx="52" ry="28" opacity=".56" />
          <ellipse cx="195" cy="768" rx="112" ry="22" opacity=".66" />
          <ellipse cx="242" cy="785" rx="102" ry="15" opacity=".52" />
        </g>
      </g>
      <g className="lumi-start__bank-fog lumi-start__bank-fog--right" fill={`url(#${id}-fog)`}>
        <ellipse cx="853" cy="755" rx="154" ry="43" opacity=".70" />
        <ellipse cx="770" cy="775" rx="116" ry="29" opacity=".74" />
        <g className="lumi-start__fog-wisp lumi-start__fog-wisp--right">
          <ellipse cx="825" cy="751" rx="63" ry="23" opacity=".57" />
          <ellipse cx="738" cy="781" rx="120" ry="22" opacity=".68" />
          <ellipse cx="686" cy="795" rx="108" ry="15" opacity=".55" />
        </g>
      </g>
      <g clipPath={`url(#${id}-water)`}>
        {/* Actual mirrored trajectory about the horizon y=723, with three
            small breaks caused by ripples, and a distinct leading light. */}
        <g className="lumi-start__meteor-reflection" fill="none" strokeLinecap="round">
          <path d="M735 1126 L754 1138 M758 1141 L779 1154 M785 1156 L801 1167 M807 1170 L825 1181" stroke={`url(#${id}-water-light)`} strokeWidth="3.1" />
          <path d="M735 1126 L746 1133 M752 1136 L761 1142" stroke="#fff1cd" strokeWidth="1.25" opacity=".58" />
          <circle cx="735" cy="1126" r="5.6" fill="#ffe1a6" opacity=".10" />
          <circle cx="735" cy="1126" r="2.8" fill="#fff5df" />
        </g>
      </g>
      <g className="lumi-start__meteor">
        <path d="M825 265 735 320" stroke={`url(#${id}-tail)`} strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="735" cy="320" r="10" fill="#ffe1a6" opacity=".18" />
        <circle cx="735" cy="320" r="4.5" fill="#fff9df" />
      </g>
    </svg>
  );
}

export function StartScreen({
  onStart,
  onHomeStart = onStart,
  initialTab = 'home',
  onOpenStory,
  onOpenBook,
  userDisplayName = tr("Игрок LUMI"),
  hasProgress = false,
  currentStoryId = 'last-online',
  currentEpisodeId = 'last-online-s1-e1',
  currentEpisodeCompleted = false,
  storyProgress,
  season1Owned = false,
  season1PriceStars = 149,
  seasonSaleAvailable=true,
  whiteNoiseE3Available=false,
  whiteNoiseE4Available=false,
  whiteNoiseE5Available=false,
  whiteNoiseE6Available=false,
  whiteNoiseE7Available=false,
  pulseE4Available=false,
  memoryE4Available=false,memoryE5Available=false,pulseE5Available=false,
  lastOnlineS2E3Available=false,lastOnlineS2E4Available=false,lastOnlineS2E5Available=false,
  onOpenAdmin,
}: StartScreenProps) {
  const language = useLanguage();
  const [tab, setTab] = useState<StartTab>(initialTab);
  const [openingBook, setOpeningBook] = useState<OpeningBook>();
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (openTimer.current !== null) clearTimeout(openTimer.current); }, []);
  const menuAudio = useReaderAudio();
  useEffect(() => {
    menuAudio.setCue({music: 'home'});
    return () => menuAudio.setCue(undefined);
  }, [menuAudio]);
  useEffect(()=>{if(tab==='stories'){const preload=new Image();preload.src=publicAsset('assets/ui/lumi-antique-book.webp');}},[tab]);
  const [motionEnabled, toggleMotion] = useInterfacePreference('motion');
  const systemReduced = useReducedMotion();
  const [hapticsEnabled, toggleHaptics] = useInterfacePreference('haptics');
  const startLabel = storyProgress !== undefined && currentEpisodeCompleted ? tr("Открыть историю") : hasProgress ? tr("Продолжить историю") : tr("Начать историю");
  const currentStory = localizedStory(getStoryCatalogEntry(currentStoryId), language);
  const recentId = recentStory(storyProgress);
  const homeCheckpoint = recentId ? storyProgress?.[recentId] : undefined;
  const homeStory = recentId ? localizedStory(getStoryCatalogEntry(recentId), language) : currentStory;
  const homeFinished = homeCheckpoint ? isCompleted(homeCheckpoint) : currentEpisodeCompleted;
  const homeLabel = homeCheckpoint ? (homeFinished ? tr('Открыть историю') : tr('Продолжить историю')) : startLabel;
  const homeEpisodeId = homeCheckpoint?.episodeId ?? currentEpisodeId;

  function openStory(storyId: string, season?: 2) {
    if (!STORY_CATALOG.some(story => story.id === storyId && story.available)) return;
    if (onOpenStory) {
      if(season===2)onOpenStory(storyId,2); else onOpenStory(storyId);
      return;
    }
    if (storyId === currentStoryId) onStart();
  }

  function changeTab(next: StartTab) {
    if (openTimer.current !== null) clearTimeout(openTimer.current);
    openTimer.current = null;
    setOpeningBook(undefined);
    setTab(next);
  }

  function openVolume(book: OpeningBook) {
    if (openTimer.current !== null) return;
    if(onOpenBook){onOpenBook(book,motionEnabled&&!systemReduced);return;}
    if (!motionEnabled || systemReduced) {
      openStory(book.storyId,book.season===2?2:undefined);
      return;
    }
    setOpeningBook(book);
    openTimer.current = setTimeout(() => {
      openTimer.current = null;
      setOpeningBook(undefined);
      openStory(book.storyId,book.season===2?2:undefined);
    }, bookOpenDuration);
  }

  return (
    <main className={`lumi-start${motionEnabled ? '' : ' is-calm'}`} data-tab={tab} aria-label="LUMI">
      <div
        className="lumi-start__hero-art"
        aria-hidden="true"
        style={{ backgroundImage: `url(${publicAsset('assets/ui/lumi-home-bg-v2.webp')})` }}
      >
        {tab === 'home' && motionEnabled && !systemReduced && <>
          <HomeWaterSurface />
          <HomeWaterAtmosphere />
        </>}
      </div>
      <div className="lumi-start__stars" aria-hidden="true" />
      <div className="lumi-start__mist" aria-hidden="true">
        <span /><span />
      </div>

      {tab === 'home' ? (
        <section className="lumi-start__minimal-content">
          <div className="lumi-start__home-scroll" role="region" aria-label={tr("Главный экран LUMI")} tabIndex={0}>
            <div className="lumi-start__brand-block">
              <h1 className="lumi-logo lumi-logo--minimal">LUMI</h1>
              <p className="lumi-start__subtitle">{tr("Больше, чем истории")}</p>
            </div>

            <div className="lumi-start__features" aria-hidden="true">
              {FEATURES.map(phrase => (
                <p className="lumi-start__feature" key={phrase}>{tr(phrase)}</p>
              ))}
            </div>
          </div>

          <button className="lumi-start__cta" type="button" aria-label={homeLabel} onClick={onHomeStart}>
            <span className="lumi-start__cta-play" aria-hidden="true"><Icon name="play" /></span>
            <span className="lumi-start__cta-copy"><strong>{homeLabel}</strong><small>{homeStory.title}{storyProgress !== undefined && homeFinished ? ' · '+episodeLabel(homeEpisodeId)+' '+tr('завершён') : ''}</small></span>
            <Icon name="arrow" />
          </button>
        </section>
      ) : null}

      {tab !== 'home' ? (
        <header className="lumi-start__panel-header">
          <button type="button" aria-label={tr("На главный экран")} onClick={() => changeTab('home')}>‹</button>
          <span>LUMI</span>
        </header>
      ) : null}

      {tab === 'stories' ? (
        <section className="lumi-start__panel lumi-stories-library" aria-label={tr("Истории")}>
          <div className="lumi-library__heading">
            <h1>{tr("Библиотека")}</h1>
            <p>{countLabel(STORY_CATALOG.filter(story => story.available).length, ['история', 'истории', 'историй'])} · {episodeCount(STORY_CATALOG.filter(story => story.available).reduce((sum, story) => sum + publishedCount(story,whiteNoiseE3Available,whiteNoiseE4Available,whiteNoiseE5Available,whiteNoiseE6Available,whiteNoiseE7Available,lastOnlineS2E3Available,lastOnlineS2E4Available,lastOnlineS2E5Available,pulseE4Available,memoryE4Available,memoryE5Available,pulseE5Available), 0))}</p>
          </div>
          <div className="lumi-story-catalog">
            {STORY_CATALOG.map(source => {
              const story = localizedStory(source, language);
              const checkpoint = storyProgress?.[story.id];
              const reading = story.available && (Boolean(checkpoint) || (story.id === currentStoryId && hasProgress));
              const readEpisodeId = checkpoint?.episodeId ?? currentEpisodeId;
              const finished = checkpoint ? isCompleted(checkpoint) : currentEpisodeCompleted;
              const count = story.episodes.filter(episode => Boolean(episode.id)&&!(episode.id==='white-noise-s1-e3'&&!whiteNoiseE3Available)&&!(episode.id==='white-noise-s1-e4'&&(!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e5'&&(!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e6'&&(!whiteNoiseE6Available||!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='white-noise-s1-e7'&&(!whiteNoiseE7Available||!whiteNoiseE6Available||!whiteNoiseE5Available||!whiteNoiseE4Available||!whiteNoiseE3Available))&&!(episode.id==='midnight-pulse-s1-e4'&&!pulseE4Available)&&!(episode.id==='midnight-pulse-s1-e5'&&(!pulseE5Available||!pulseE4Available))&&!(episode.id==='memory-for-two-s1-e4'&&!memoryE4Available)&&!(episode.id==='memory-for-two-s1-e5'&&(!memoryE5Available||!memoryE4Available))).length;
              const s2Count = season2Published(story,lastOnlineS2E3Available,lastOnlineS2E4Available,lastOnlineS2E5Available);
              const s2Available = story.available && s2Count > 0;
              return (
                <article className="lumi-bookshelf" key={story.id} data-shelf-id={story.id}>
                  <header className="lumi-bookshelf__heading">
                    <div><h2 aria-label={story.contentRating ? story.title : undefined} aria-describedby={story.contentRating ? `lumi-shelf-rating-${story.id}` : undefined}>{story.title} {story.contentRating && <span id={`lumi-shelf-rating-${story.id}`} className="lumi-content-rating" aria-label={`${tr("Возрастная категория")} ${story.contentRating}`}>{story.contentRating}</span>}</h2><p>{story.genre ?? story.seasonLabel}</p></div>
                    <span>{episodeCount(publishedCount(story,whiteNoiseE3Available,whiteNoiseE4Available,whiteNoiseE5Available,whiteNoiseE6Available,whiteNoiseE7Available,lastOnlineS2E3Available,lastOnlineS2E4Available,lastOnlineS2E5Available,pulseE4Available,memoryE4Available,memoryE5Available,pulseE5Available))}</span>
                  </header>
                  <div className="lumi-bookshelf__books">
                    <button className="lumi-story-card lumi-book"
                      type="button" data-reading={reading} data-story-id={story.id} disabled={!story.available}
                      aria-label={story.available ? tr("Открыть историю «{0}»", story.title) : tr("История «{0}» скоро", story.title)}
                      onClick={() => openVolume({storyId: story.id, season: 1, title: story.title, cover: story.coverAsset})}>
                      <BookCover title={story.title} season={1} cover={story.coverAsset} />
                      <span className="lumi-book__title">{tr("Сезон 1")}</span>
                      <span className="lumi-book__status">{story.available ? episodeCount(count) : tr("Скоро")}</span>
                      {reading && <span className="lumi-book__progress">{episodeLabel(readEpisodeId)}{finished ? " "+tr("завершён") : ""}</span>}
                      {story.available && <span className="lumi-book__action">{reading && !finished ? tr("Продолжить") : tr("Открыть")} <Icon name="arrow" /></span>}
                    </button>
                    <button className="lumi-book lumi-book--second"
                      type="button" disabled={!s2Available} aria-label={`${story.title} · ${tr("Сезон 2")}`}
                      onClick={() => openVolume({storyId: story.id, season: 2, title: story.title, cover: season2Covers[story.id]})}>
                      <BookCover title={story.title} season={2} cover={s2Available ? season2Covers[story.id] : undefined} />
                      <span className="lumi-book__title">{tr("Сезон 2")}</span>
                      <span className="lumi-book__status">{s2Available ? episodeCount(s2Count) : tr("В разработке")}</span>
                      {s2Available && <span className="lumi-book__progress">{tr("После завершения первого сезона")}</span>}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === 'profile' ? (
        <section className="lumi-start__panel" aria-label={tr("Профиль")}>
          <p className="lumi-eyebrow">{tr("Профиль")}</p>
          <div className="lumi-profile__avatar" aria-hidden="true">{avatarInitial(userDisplayName)}</div>
          <h1>{userDisplayName}</h1>
          <p className="lumi-start__panel-muted">{tr("Твои истории и прогресс LUMI")}</p>

          <div className="lumi-start__cards">
            <article className="lumi-start__card">
              <small>{tr("Текущая история")}</small>
              <strong>{currentStory.title}</strong>
              <span>{episodeLabel(currentEpisodeId)} · {currentEpisodeCompleted ? tr("завершён") : hasProgress ? tr("в процессе") : tr("не начато")}</span>
            </article>
            <article className="lumi-start__card">
              <small>{tr("Доступ к сезону")}</small>
              <strong>{!season1Owned&&!seasonSaleAvailable?tr("Эпизод 1 — бесплатно"):season1PriceStars===0?tr("Бесплатный доступ"):season1Owned?tr("Полный сезон открыт"):`${season1PriceStars} ⭐`}</strong>
              <span>{!season1Owned&&!seasonSaleAvailable?tr("Покупка продолжения пока недоступна"):season1PriceStars === 0 ? (currentStoryId === 'last-online' ? tr("Эпизоды 1–5 бесплатно") : tr("Эпизоды сезона доступны бесплатно")) : season1Owned ? tr("Покупка подтверждена") : tr("Эпизод 1 доступен бесплатно")}</span>
            </article>
          </div>

          <button className="lumi-start__panel-action" type="button" onClick={onStart}>
            {startLabel}
          </button>
        </section>
      ) : null}

      {tab === 'settings' ? (
        <section className="lumi-start__panel" aria-label={tr("Настройки")}>
          <p className="lumi-eyebrow">{tr("Настройки")}</p>
          <h1>{tr("Настройки LUMI")}</h1>
          <p className="lumi-start__panel-muted">{tr("Интерфейс и ощущения от истории")}</p>

          <div className="lumi-settings">
            {onOpenAdmin ? <button className="lumi-settings__row" type="button" onClick={onOpenAdmin}><span><strong>{tr("Статистика LUMI")}</strong><small>{tr("Только для владельца")}</small></span><b>›</b></button> : null}
            <section className="lumi-language" aria-label={tr("Язык интерфейса")}>
              <strong>{tr("Язык")}</strong>
              <div className="lumi-language__options">{LANGUAGES.map(item => <button key={item.code} type="button" lang={item.code} aria-pressed={language===item.code} onClick={()=>setLanguage(item.code)}>{item.label}</button>)}</div>
            </section>
            <button type="button" className="lumi-settings__row" aria-pressed={motionEnabled} onClick={toggleMotion}>
              <span><strong>{tr("Анимации интерфейса")}</strong><small>{tr("Плавные переходы на главном экране")}</small></span>
              <b>{motionEnabled ? tr("Вкл") : tr("Выкл")}</b>
            </button>
            <section className="lumi-sound-inline" aria-label={tr("Настройки звука")}><SoundSettings mixer={menuAudio}/></section>
            <button type="button" className="lumi-settings__row" aria-pressed={hapticsEnabled} onClick={toggleHaptics}>
              <span><strong>{tr("Тактильная отдача")}</strong><small>{tr("Отклик при действиях в Telegram")}</small></span>
              <b>{hapticsEnabled ? tr("Вкл") : tr("Выкл")}</b>
            </button>
          </div>

          {systemReduced && <p className="lumi-settings__note" role="status">{tr("Анимации приостановлены настройкой устройства.")}</p>}
          <p className="lumi-settings__note">{tr("Настройки применяются в текущем сеансе LUMI.")}</p>
        </section>
      ) : null}

      <Navigation tab={tab} onTab={changeTab} />
      {openingBook && <BookOpening book={openingBook} />}
    </main>
  );
}
