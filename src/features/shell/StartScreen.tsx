import { useState } from 'react';
import { LANGUAGES, getLanguage, setLanguage, tr, useLanguage } from '../../i18n/language';
import { localizedStory } from '../../i18n/catalog';
import { useReducedMotion } from '../story/useReducedMotion';
import { useInterfacePreference } from '../../interfacePreferences';
import { publicAsset } from '../../publicAsset';
import { STORY_CATALOG, getStoryCatalogEntry } from '../../story/catalog';
import { getEpisodeNumber } from '../../story/episodes';

type StartScreenProps = {
  onStart(): void;
  initialTab?: StartTab;
  onOpenStory?(storyId: string): void;
  userDisplayName?: string;
  hasProgress?: boolean;
  currentStoryId?: string;
  currentEpisodeId?: string;
  currentEpisodeCompleted?: boolean;
  season1Owned?: boolean;
  season1PriceStars?: number;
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

function publishedCount(story: (typeof STORY_CATALOG)[number]): number {
  return story.episodes.filter(episode => Boolean(episode.id)).length;
}

function episodeCount(count: number): string {
  return countLabel(count, ['эпизод', 'эпизода', 'эпизодов']);
}

export function StartScreen({
  onStart,
  initialTab = 'home',
  onOpenStory,
  userDisplayName = tr("Игрок LUMI"),
  hasProgress = false,
  currentStoryId = 'last-online',
  currentEpisodeId = 'last-online-s1-e1',
  currentEpisodeCompleted = false,
  season1Owned = false,
  season1PriceStars = 149,
  onOpenAdmin,
}: StartScreenProps) {
  const language = useLanguage();
  const [tab, setTab] = useState<StartTab>(initialTab);
  const [motionEnabled, toggleMotion] = useInterfacePreference('motion');
  const systemReduced = useReducedMotion();
  const [hapticsEnabled, toggleHaptics] = useInterfacePreference('haptics');
  const currentStory = localizedStory(getStoryCatalogEntry(currentStoryId), language);

  function openStory(storyId: string) {
    if (!STORY_CATALOG.some(story => story.id === storyId && story.available)) return;
    if (onOpenStory) {
      onOpenStory(storyId);
      return;
    }
    if (storyId === currentStoryId) onStart();
  }

  return (
    <main className={`lumi-start${motionEnabled ? '' : ' is-calm'}`} data-tab={tab} aria-label="LUMI">
      <div
        className="lumi-start__hero-art"
        aria-hidden="true"
        style={{ backgroundImage: `url(${publicAsset('assets/ui/lumi-home-bg-v2.webp')})` }}
      />
      <div className="lumi-start__stars" aria-hidden="true" />
      <div className="lumi-start__shooting-stars" aria-hidden="true">
        <i /><i /><i />
      </div>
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

          <button className="lumi-start__cta" type="button" aria-label={hasProgress ? tr("Продолжить историю") : tr("Начать историю")} onClick={onStart}>
            <span className="lumi-start__cta-play" aria-hidden="true"><Icon name="play" /></span>
            <span className="lumi-start__cta-copy"><strong>{hasProgress ? tr("Продолжить историю") : tr("Начать историю")}</strong><small>{currentStory.title}</small></span>
            <Icon name="arrow" />
          </button>
        </section>
      ) : null}

      {tab !== 'home' ? (
        <header className="lumi-start__panel-header">
          <button type="button" aria-label={tr("На главный экран")} onClick={() => setTab('home')}>‹</button>
          <span>LUMI</span>
        </header>
      ) : null}

      {tab === 'stories' ? (
        <section className="lumi-start__panel lumi-stories-library" aria-label={tr("Истории")}>
          <div className="lumi-library__heading">
            <h1>{tr("Библиотека")}</h1>
            <p>{countLabel(STORY_CATALOG.filter(story => story.available).length, ['история', 'истории', 'историй'])} · {episodeCount(STORY_CATALOG.filter(story => story.available).reduce((sum, story) => sum + publishedCount(story), 0))}</p>
          </div>
          <div className="lumi-story-catalog">
            {STORY_CATALOG.map(source => {
              const story = localizedStory(source, language);
              const reading = story.available && story.id === currentStoryId && hasProgress;
              const count = publishedCount(story);
              return (
                <button
                  className={`lumi-story-card${story.available ? '' : ' is-coming'}`}
                  type="button"
                  key={story.id}
                  data-reading={reading}
                  data-story-id={story.id}
                  disabled={!story.available}
                  aria-label={story.available ? tr("Открыть историю «{0}»", story.title) : tr("История «{0}» скоро", story.title)}
                  onClick={() => openStory(story.id)}
                >
                  <span className="lumi-story-card__cover" aria-hidden="true">
                    {story.coverAsset ? <img src={publicAsset(story.coverAsset)} alt="" /> : <Icon name="book" />}
                  </span>
                  <span className="lumi-story-card__body">
                    <span className="lumi-story-card__meta">{story.genre ?? story.seasonLabel}</span>
                    <strong>{story.title}</strong>
                    <span className="lumi-story-card__description">{story.description}</span>
                    <span className="lumi-story-card__footer">
                      <span className="lumi-story-card__status">
                        <span>{story.available ? episodeCount(count) : tr("Скоро")}</span>
                        {reading ? <span className="lumi-story-card__reading">{episodeLabel(currentEpisodeId)}{currentEpisodeCompleted ? " "+tr("завершён") : ""}</span> : story.available && count > 0 ? <span className="lumi-story-card__premiere">{story.pilot ? tr("Премьера · бесплатно") : tr("1-й бесплатно")}</span> : null}
                      </span>
                      {story.available && <span className="lumi-story-card__open">{reading && !currentEpisodeCompleted ? tr("Продолжить") : tr("Открыть")} <Icon name="arrow" /></span>}
                    </span>
                  </span>
                </button>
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
              <strong>{currentStory.pilot ? tr("Первый эпизод бесплатно") : season1PriceStars === 0 ? tr("Бесплатный доступ") : season1Owned ? tr("Полный сезон открыт") : `${season1PriceStars} ⭐`}</strong>
              <span>{currentStory.pilot ? tr("Продолжение в разработке") : season1PriceStars === 0 ? (currentStoryId === 'last-online' ? tr("Эпизоды 1–5 бесплатно") : tr("Эпизоды сезона доступны бесплатно")) : season1Owned ? tr("Покупка подтверждена") : tr("Эпизод 1 доступен бесплатно")}</span>
            </article>
          </div>

          <button className="lumi-start__panel-action" type="button" onClick={onStart}>
            {hasProgress ? tr("Продолжить историю") : tr("Начать историю")}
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
            <button type="button" className="lumi-settings__row" aria-pressed={hapticsEnabled} onClick={toggleHaptics}>
              <span><strong>{tr("Тактильная отдача")}</strong><small>{tr("Отклик при действиях в Telegram")}</small></span>
              <b>{hapticsEnabled ? tr("Вкл") : tr("Выкл")}</b>
            </button>
          </div>

          {systemReduced && <p className="lumi-settings__note" role="status">{tr("Анимации приостановлены настройкой устройства.")}</p>}
          <p className="lumi-settings__note">{tr("Настройки применяются в текущем сеансе LUMI.")}</p>
        </section>
      ) : null}

      <Navigation tab={tab} onTab={setTab} />
    </main>
  );
}
