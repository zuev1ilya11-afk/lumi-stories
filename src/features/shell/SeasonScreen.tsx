import { publicAsset } from '../../publicAsset';
import { getStoryCatalogEntry } from '../../story/catalog';
import { getEpisodeNumber } from '../../story/episodes';
import { getStoryRuntime } from '../../story/stories';
import { StoryShareControl } from './StoryShareControl';

type SeasonScreenProps = {
  storyId?: string;
  hasProgress: boolean;
  currentEpisodeId?: string;
  episodeCompleted?: boolean;
  season1Owned?: boolean;
  season1PriceStars?: number;
  onPlay(): void;
  onOpenRecap?(episodeId: string): void;
  onReread?(): void;
  onBack(): void;
};

type EpisodeState = 'completed' | 'current' | 'available' | 'locked' | 'paid' | 'planned';

function EpisodeIcon({ state, selectable }: { state: EpisodeState; selectable: boolean }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {selectable ? <path d="m9 6 6 6-6 6"/> :
      state === 'completed' ? <path d="m5 12 4 4L19 6"/> :
      state === 'current' || state === 'available' ? <><path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/></> :
      state === 'planned' ? <><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></> :
      <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>}
  </svg>;
}

export function SeasonScreen({ storyId = 'last-online', hasProgress, currentEpisodeId, episodeCompleted = false, season1Owned = false, season1PriceStars = 149, onPlay, onOpenRecap, onReread, onBack }: SeasonScreenProps) {
  const story = getStoryCatalogEntry(storyId);
  const runtime = getStoryRuntime(storyId);
  const activeEpisodeId = currentEpisodeId ?? runtime.firstEpisode.id;
  const currentEpisode = getEpisodeNumber(activeEpisodeId);
  const completed = story.episodes.filter(({number,id}) => id && (Number(number) < currentEpisode || (Number(number) === currentEpisode && episodeCompleted))).length;
  const published = story.episodes.filter(({id}) => id && runtime.episodes.some(episode=>episode.id===id)).length;
  const access = season1PriceStars === 0 || season1Owned;

  function episodeStatus(number: number, episodeId?: string): { state: EpisodeState; label: string } {
    const published = Boolean(episodeId && runtime.episodes.some(episode => episode.id === episodeId));
    if (!published) return {state:'planned',label:'В разработке'};
    if (number < currentEpisode || (number === currentEpisode && episodeCompleted)) return {state:'completed',label:'Завершён'};
    if (number === currentEpisode) return hasProgress ? {state:'current',label:'Текущий эпизод'} : {state:'available',label:'Бесплатно'};
    if (number === currentEpisode + 1 && episodeCompleted) return access ? {state:'available',label:'Доступно'} : {state:'paid',label:`${season1PriceStars} ⭐`};
    return {state:'locked',label:`После Эпизода ${number - 1}`};
  }

  return (
    <main className="lumi-season" data-story-id={storyId} data-can-reread={Boolean(onReread)}>
      <header className="lumi-topbar lumi-season__topbar">
        <button className="lumi-icon-button" type="button" onClick={onBack} aria-label="Назад">‹</button>
        <strong>LUMI</strong>
        <StoryShareControl storyId={storyId} />
      </header>
      <section className="lumi-season__hero">
        <div className="lumi-season__feature">
          {story.coverAsset && <img className="lumi-season__cover" alt="" src={publicAsset(story.coverAsset)} />}
          <div className="lumi-season__identity">
            <p className="lumi-eyebrow">История {String(story.order).padStart(2,'0')}</p>
            <h1>{story.title}</h1>
            {story.genre && <p className="lumi-season__genre">{story.genre}</p>}
            <p className="lumi-season__meta">{story.seasonLabel} · {story.pilot ? 'Пилот' : `${published} эпизодов`}</p>
          </div>
        </div>
        <p className="lumi-season__description">{story.description}</p>
        <div className="lumi-season__access" aria-label="Доступ к истории">
          <div><small>Доступ</small><strong>{story.pilot ? 'Эпизод 1 — бесплатно. Следующие эпизоды в разработке.' : access ? 'Сезон открыт для вашего аккаунта.' : 'Эпизод 1 — бесплатно'}</strong></div>
          {!story.pilot && !access && <span>Полный сезон · {season1PriceStars} ⭐</span>}
        </div>
        <button className="lumi-primary lumi-season__play" type="button" onClick={onPlay}>
          <span>{hasProgress ? 'Продолжить' : 'Начать'}</span><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 10 7-10 7z"/></svg>
        </button>
        {onReread && <section className="lumi-reread-entry" aria-label="Повторное чтение">
          <button className="lumi-reread-action" type="button" onClick={onReread} aria-label="Перечитать с начала"><span>Перечитать с начала · бесплатно</span><span aria-hidden="true">↻</span></button>
          <p>С начала до последнего завершённого эпизода. Основной сюжет останется прежним.</p>
        </section>}
      </section>
      <section className="lumi-episodes" aria-label="Эпизоды сезона">
        <header className="lumi-episodes__heading">
          <div><p className="lumi-eyebrow">{story.seasonLabel}</p><h2>Эпизоды</h2></div>
          <p>{completed} из {published} прочитано</p>
        </header>
        <div className="lumi-episodes__progress" aria-hidden="true">{Array.from({length:published},(_,i)=><span key={i} data-completed={i<completed}/>)}</div>
        {story.episodes.map(({ number, id: episodeId, title }) => {
          const episodeNumber = Number(number);
          const {state,label} = episodeStatus(episodeNumber, episodeId);
          const locked = state==='planned'||state==='paid'||state==='locked';
          const recap = Boolean(episodeId && onOpenRecap && state==='completed');
          const playable = Boolean(episodeId && episodeNumber === currentEpisode && !episodeCompleted && !locked);
          const selectable = recap || playable;
          const activate = () => {
            if (recap && episodeId) onOpenRecap?.(episodeId);
            else if (playable) onPlay();
          };
          return (
          <article
            className={`lumi-episode${locked ? ' lumi-episode--locked' : ''}`}
            key={number}
            data-state={state}
            data-episode-id={episodeId}
            role={selectable ? 'button' : undefined}
            tabIndex={selectable ? 0 : undefined}
            aria-label={selectable ? `Эпизод ${episodeNumber}: ${title}. ${recap ? 'Краткая сводка' : hasProgress ? 'Продолжить' : 'Начать'}` : undefined}
            onClick={activate}
            onKeyDown={event => {
              if (!selectable || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              activate();
            }}
          >
            <span className="lumi-episode__number">{number}</span>
            <div><strong>{title}</strong><small>{state==='completed' && onOpenRecap ? `${label} · Краткая сводка` : label}</small></div>
            <span className="lumi-episode__icon"><EpisodeIcon state={state} selectable={selectable}/></span>
          </article>
          );
        })}
      </section>
    </main>
  );
}
