import { useState } from 'react';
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
};

type StartTab = 'home' | 'stories' | 'profile' | 'settings';

const FEATURES = [
  'Погружайся в новые миры',
  'Герои, которые трогают',
  'Твой путь, твои решения',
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

function episodeLabel(id?: string): string {
  return `Эпизод ${getEpisodeNumber(id)}`;
}

function Navigation({ tab, onTab }: { tab: StartTab; onTab(tab: StartTab): void }) {
  return (
    <nav className="lumi-start__nav" aria-label="Навигация LUMI">
      <button type="button" className={tab === 'home' ? 'is-active' : ''} aria-current={tab === 'home' ? 'page' : undefined} onClick={() => onTab('home')}>
        <Icon name="home" />
        Главная
      </button>
      <button type="button" className={tab === 'stories' ? 'is-active' : ''} aria-current={tab === 'stories' ? 'page' : undefined} onClick={() => onTab('stories')}>
        <Icon name="book" />
        Истории
      </button>
      <button type="button" className={tab === 'profile' ? 'is-active' : ''} aria-current={tab === 'profile' ? 'page' : undefined} onClick={() => onTab('profile')}>
        <Icon name="profile" />
        Профиль
      </button>
      <button type="button" className={tab === 'settings' ? 'is-active' : ''} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => onTab('settings')}>
        <Icon name="settings" />
        Настройки
      </button>
    </nav>
  );
}

function countLabel(count: number, forms: [string, string, string]): string {
  const last = count % 10, lastTwo = count % 100;
  const form = lastTwo >= 11 && lastTwo <= 14 ? forms[2] : last === 1 ? forms[0] : last >= 2 && last <= 4 ? forms[1] : forms[2];
  return `${count} ${form}`;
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
  userDisplayName = 'Игрок LUMI',
  hasProgress = false,
  currentStoryId = 'last-online',
  currentEpisodeId = 'last-online-s1-e1',
  currentEpisodeCompleted = false,
  season1Owned = false,
  season1PriceStars = 149,
}: StartScreenProps) {
  const [tab, setTab] = useState<StartTab>(initialTab);
  const [motionEnabled, toggleMotion] = useInterfacePreference('motion');
  const systemReduced = useReducedMotion();
  const [hapticsEnabled, toggleHaptics] = useInterfacePreference('haptics');
  const currentStory = getStoryCatalogEntry(currentStoryId);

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
          <div className="lumi-start__home-scroll" role="region" aria-label="Главный экран LUMI" tabIndex={0}>
            <div className="lumi-start__brand-block">
              <h1 className="lumi-logo lumi-logo--minimal">LUMI</h1>
              <p className="lumi-start__subtitle">Больше, чем истории</p>
            </div>

            <div className="lumi-start__features" aria-hidden="true">
              {FEATURES.map(phrase => (
                <p className="lumi-start__feature" key={phrase}>{phrase}</p>
              ))}
            </div>
          </div>

          <button className="lumi-start__cta" type="button" aria-label={hasProgress ? 'Продолжить историю' : 'Начать историю'} onClick={onStart}>
            <span className="lumi-start__cta-play" aria-hidden="true"><Icon name="play" /></span>
            <span className="lumi-start__cta-copy"><strong>{hasProgress ? 'Продолжить историю' : 'Начать историю'}</strong><small>{currentStory.title}</small></span>
            <Icon name="arrow" />
          </button>
        </section>
      ) : null}

      {tab !== 'home' ? (
        <header className="lumi-start__panel-header">
          <button type="button" aria-label="На главный экран" onClick={() => setTab('home')}>‹</button>
          <span>LUMI</span>
        </header>
      ) : null}

      {tab === 'stories' ? (
        <section className="lumi-start__panel lumi-stories-library" aria-label="Истории">
          <div className="lumi-library__heading">
            <h1>Библиотека</h1>
            <p>{countLabel(STORY_CATALOG.filter(story => story.available).length, ['история', 'истории', 'историй'])} · {episodeCount(STORY_CATALOG.filter(story => story.available).reduce((sum, story) => sum + publishedCount(story), 0))}</p>
          </div>
          <div className="lumi-story-catalog">
            {STORY_CATALOG.map(story => {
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
                  aria-label={story.available ? `Открыть историю «${story.title}»` : `История «${story.title}» скоро`}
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
                        <span>{story.available ? episodeCount(count) : 'Скоро'}</span>
                        {reading ? <span className="lumi-story-card__reading">{episodeLabel(currentEpisodeId)}{currentEpisodeCompleted ? ' завершён' : ''}</span> : story.available && count > 0 ? <span className="lumi-story-card__premiere">{story.pilot ? 'Премьера · бесплатно' : '1-й бесплатно'}</span> : null}
                      </span>
                      {story.available && <span className="lumi-story-card__open">{reading && !currentEpisodeCompleted ? 'Продолжить' : 'Открыть'} <Icon name="arrow" /></span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === 'profile' ? (
        <section className="lumi-start__panel" aria-label="Профиль">
          <p className="lumi-eyebrow">Профиль</p>
          <div className="lumi-profile__avatar" aria-hidden="true">{userDisplayName.slice(0, 1).toUpperCase()}</div>
          <h1>{userDisplayName}</h1>
          <p className="lumi-start__panel-muted">Твои истории и прогресс LUMI</p>

          <div className="lumi-start__cards">
            <article className="lumi-start__card">
              <small>Текущая история</small>
              <strong>{currentStory.title}</strong>
              <span>{episodeLabel(currentEpisodeId)} · {currentEpisodeCompleted ? 'завершён' : hasProgress ? 'в процессе' : 'не начато'}</span>
            </article>
            <article className="lumi-start__card">
              <small>Доступ к сезону</small>
              <strong>{currentStory.pilot ? 'Первый эпизод бесплатно' : season1PriceStars === 0 ? 'Бесплатный доступ' : season1Owned ? 'Полный сезон открыт' : `${season1PriceStars} ⭐`}</strong>
              <span>{currentStory.pilot ? 'Продолжение в разработке' : season1PriceStars === 0 ? (currentStoryId === 'last-online' ? 'Эпизоды 1–5 бесплатно' : 'Эпизоды сезона доступны бесплатно') : season1Owned ? 'Покупка подтверждена' : 'Эпизод 1 доступен бесплатно'}</span>
            </article>
          </div>

          <button className="lumi-start__panel-action" type="button" onClick={onStart}>
            {hasProgress ? 'Продолжить историю' : 'Начать историю'}
          </button>
        </section>
      ) : null}

      {tab === 'settings' ? (
        <section className="lumi-start__panel" aria-label="Настройки">
          <p className="lumi-eyebrow">Настройки</p>
          <h1>Настройки LUMI</h1>
          <p className="lumi-start__panel-muted">Интерфейс и ощущения от истории</p>

          <div className="lumi-settings">
            <button type="button" className="lumi-settings__row" aria-pressed={motionEnabled} onClick={toggleMotion}>
              <span><strong>Анимации интерфейса</strong><small>Плавные переходы на главном экране</small></span>
              <b>{motionEnabled ? 'Вкл' : 'Выкл'}</b>
            </button>
            <button type="button" className="lumi-settings__row" aria-pressed={hapticsEnabled} onClick={toggleHaptics}>
              <span><strong>Тактильная отдача</strong><small>Отклик при действиях в Telegram</small></span>
              <b>{hapticsEnabled ? 'Вкл' : 'Выкл'}</b>
            </button>
          </div>

          {systemReduced && <p className="lumi-settings__note" role="status">Анимации приостановлены настройкой устройства.</p>}
          <p className="lumi-settings__note">Настройки применяются в текущем сеансе LUMI.</p>
        </section>
      ) : null}

      <Navigation tab={tab} onTab={setTab} />
    </main>
  );
}
