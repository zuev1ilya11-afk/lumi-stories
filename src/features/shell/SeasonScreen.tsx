import { tr, useLanguage } from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import { localizedStory } from '../../i18n/catalog';
import { publicAsset } from '../../publicAsset';
import { getStoryCatalogEntry } from '../../story/catalog';
import { getEpisodeNumber } from '../../story/episodes';
import { getStoryRuntime } from '../../story/stories';
import { ChapterSubscription } from '../story/ChapterSubscription';
import { StoryShareControl } from './StoryShareControl';
import { Season2Gate } from './Season2Gate';
import { hasPlannedSeason2, PlannedSeason2 } from './PlannedSeason2';
import {plannedEpisodeLabel,upcomingRelease} from '../../story/releaseSchedule';

type SeasonScreenProps = {
  storyId?: string;
  hasProgress: boolean;
  currentEpisodeId?: string;
  episodeCompleted?: boolean;
  season1Owned?: boolean;
  season1PriceStars?: number;
  seasonSaleAvailable?:boolean;
  continuationAvailable?:boolean;
  whiteNoiseE3Available?:boolean;
  whiteNoiseE4Available?:boolean;
  onPlay(): void;
  onOpenSeason2?():void;
  season2InitData?:string;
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

export function SeasonScreen({ storyId = 'last-online', hasProgress, currentEpisodeId, episodeCompleted = false, season1Owned = false, season1PriceStars = 149, seasonSaleAvailable=true, continuationAvailable=true, whiteNoiseE3Available=false, whiteNoiseE4Available=false, onPlay, onOpenSeason2, season2InitData, onOpenRecap, onReread, onBack }: SeasonScreenProps) {
  const language = useLanguage();
  const story = localizedStory(getStoryCatalogEntry(storyId), language);
  const runtime = getStoryRuntime(storyId);
  const activeEpisodeId = currentEpisodeId ?? runtime.firstEpisode.id;
  const currentEpisode = getEpisodeNumber(activeEpisodeId);
  const activeRuntime=runtime.episodes.find(e=>e.id===activeEpisodeId)??runtime.firstEpisode;
  const textStatus=episodeTextVariant(activeRuntime,language).status;
  const completed = story.episodes.filter(({number,id}) => id && (Number(number) < currentEpisode || (Number(number) === currentEpisode && episodeCompleted))).length;
  const continuationClosed=storyId==='white-noise'&&!continuationAvailable;
  const e3Closed=storyId==='white-noise'&&(!whiteNoiseE3Available||continuationClosed);
  const hiddenE3=e3Closed&&currentEpisode<3;
  const e4Closed=storyId==='white-noise'&&(!whiteNoiseE4Available||e3Closed);
  const hiddenE4=e4Closed&&currentEpisode<4;
  const hiddenContinuation=continuationClosed&&currentEpisode<2;
  const published = story.episodes.filter(({id}) => id && !(hiddenContinuation&&id==='white-noise-s1-e2') && !(hiddenE3&&id==='white-noise-s1-e3') && !(hiddenE4&&id==='white-noise-s1-e4') && runtime.episodes.some(episode=>episode.id===id)).length;
  const access = season1Owned || (season1PriceStars === 0 && seasonSaleAvailable);

  function episodeStatus(number: number, episodeId?: string): { state: EpisodeState; label: string } {
    if(storyId==='white-noise'&&episodeId==='white-noise-s1-e4'&&currentEpisode===4&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(e4Closed&&episodeId==='white-noise-s1-e4')return hiddenE4?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='white-noise'&&episodeId==='white-noise-s1-e3'&&currentEpisode===3&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(e3Closed&&episodeId==='white-noise-s1-e3')return hiddenE3?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(continuationClosed&&episodeId==='white-noise-s1-e2')return hiddenContinuation?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    const published = Boolean(episodeId && runtime.episodes.some(episode => episode.id === episodeId));
    if (!published) return {state:'planned',label:plannedEpisodeLabel(storyId,1,number,language)};
    if (number < currentEpisode || (number === currentEpisode && episodeCompleted)) return {state:'completed',label:tr("Завершён")};
    if (number === currentEpisode) return hasProgress ? {state:'current',label:tr("Текущий эпизод")} : {state:'available',label:tr("Бесплатно")};
    if (number === currentEpisode + 1 && episodeCompleted) return access ? {state:'available',label:tr("Доступно")} : seasonSaleAvailable ? {state:'paid',label:`${season1PriceStars} ⭐`} : {state:'locked',label:tr('Покупка скоро')};
    return {state:'locked',label:tr("После Эпизода {0}",number-1)};
  }

  return (
    <main className="lumi-season" data-story-id={storyId} data-can-reread={Boolean(onReread)}>
      <header className="lumi-topbar lumi-season__topbar">
        <button className="lumi-icon-button" type="button" onClick={onBack} aria-label={tr("Назад")}>‹</button>
        <strong>LUMI</strong>
        <StoryShareControl storyId={storyId} />
      </header>
      <section className="lumi-season__hero">
        {hasPlannedSeason2(storyId)?<PlannedSeason2/>:onOpenSeason2&&season2InitData&&<Season2Gate key={`${storyId}:${activeEpisodeId}:${episodeCompleted}:${season2InitData}`} storyId={storyId} initData={season2InitData} onOpen={onOpenSeason2}/>}
        <div className="lumi-season__feature">
          {story.coverAsset && <img className="lumi-season__cover" alt="" src={publicAsset(story.coverAsset)} />}
          <div className="lumi-season__identity">
            <p className="lumi-eyebrow">{tr("История {0}",String(story.order).padStart(2,"0"))}</p>
            <h1 aria-label={story.contentRating ? story.title : undefined} aria-describedby={story.contentRating ? "lumi-season-rating" : undefined}>{story.title} {story.contentRating && <span id="lumi-season-rating" className="lumi-content-rating" aria-label={`${tr("Возрастная категория")} ${story.contentRating}`}>{story.contentRating}</span>}</h1>
            {story.genre && <p className="lumi-season__genre">{story.genre}</p>}
            <p className="lumi-season__meta">{story.seasonLabel} · {tr(published%100>=11&&published%100<=14?"{0} эпизодов":published%10===1?"{0} эпизод":published%10>=2&&published%10<=4?"{0} эпизода":"{0} эпизодов", published)}</p>
          </div>
        </div>
        <p className="lumi-season__description">{story.description}</p>{(textStatus==="fallback"||textStatus==="preview") && <p className="lumi-settings__note" role="status">{tr(textStatus==="preview"?"Черновой перевод · предпросмотр":"Текст эпизода пока на русском языке.")}</p>}
        <div className="lumi-season__access" aria-label={tr("Доступ к истории")}>
          <div><small>{tr("Доступ")}</small><strong>{access ? tr("Сезон открыт для вашего аккаунта.") : tr("Эпизод 1 — бесплатно")}</strong></div>
          {!access && <span>{seasonSaleAvailable?tr("Полный сезон · {0} ⭐",season1PriceStars):tr("Покупка скоро")}</span>}
        </div>
        <button className="lumi-primary lumi-season__play" type="button" onClick={onPlay}>
          <span>{(continuationClosed&&currentEpisode>=2||(e3Closed||!season1Owned&&storyId==='white-noise')&&currentEpisode>=3||e4Closed&&currentEpisode>=4)?tr("Проверить доступ"):hasProgress ? tr("Продолжить") : tr("Начать")}</span><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 10 7-10 7z"/></svg>
        </button>
        <StoryShareControl storyId={storyId} promoOnly />
        {onReread && <section className="lumi-reread-entry" aria-label={tr("Повторное чтение")}>
          <button className="lumi-reread-action" type="button" onClick={onReread} aria-label={tr("Перечитать с начала")}><span>{tr("Перечитать с начала · бесплатно")}</span><span aria-hidden="true">↻</span></button>
          <p>{tr("Бесплатно, по сохранённому маршруту. Другие варианты закрыты.")}</p>
        </section>}
      </section>
      <section className="lumi-episodes" aria-label={tr("Эпизоды сезона")}>
        <header className="lumi-episodes__heading">
          <div><p className="lumi-eyebrow">{story.seasonLabel}</p><h2>{tr("Эпизоды")}</h2></div>
          <p>{tr("{0} из {1} прочитано",completed,published)}</p>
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
            data-episode-id={(hiddenContinuation&&episodeId==='white-noise-s1-e2'||hiddenE3&&episodeId==='white-noise-s1-e3'||hiddenE4&&episodeId==='white-noise-s1-e4')?undefined:episodeId}
            data-release-at={state==='planned'?upcomingRelease(storyId,1,episodeNumber)?.at:undefined}
            role={selectable ? 'button' : undefined}
            tabIndex={selectable ? 0 : undefined}
            aria-label={selectable ? tr("Эпизод {0}: {1}. {2}",episodeNumber,title,recap ? tr("Краткая сводка") : hasProgress ? tr("Продолжить") : tr("Начать")) : undefined}
            onClick={activate}
            onKeyDown={event => {
              if (!selectable || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              activate();
            }}
          >
            <span className="lumi-episode__number">{number}</span>
            <div><strong>{title}</strong><small>{state==='completed' && onOpenRecap ? tr("{0} · Краткая сводка",label) : label}</small></div>
            <span className="lumi-episode__icon"><EpisodeIcon state={state} selectable={selectable}/></span>
          </article>
          );
        })}
      </section>
      <div className="lumi-season__notice"><ChapterSubscription storyId={storyId}/></div>
    </main>
  );
}
