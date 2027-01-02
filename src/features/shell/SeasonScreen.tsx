import { EpisodeRow, SeasonHeader, type EpisodeState } from './SeasonLayout';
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
  pulseE4Available?:boolean;
  memoryE4Available?:boolean;
  whiteNoiseE5Available?:boolean;
  pulseE5Available?:boolean;
  whiteNoiseE6Available?:boolean;
  whiteNoiseE7Available?:boolean;
  memoryE5Available?:boolean;
  onPlay(): void;
  onOpenSeason2?():void;
  season2InitData?:string;
  onOpenRecap?(episodeId: string): void;
  onReread?(): void;
  verifiedIds?: ReadonlySet<string>;
  onReplayEpisode?(episodeId: string): void;
  onBack(): void;
};

export function SeasonScreen({ storyId = 'last-online', hasProgress, currentEpisodeId, episodeCompleted = false, season1Owned = false, season1PriceStars = 149, seasonSaleAvailable=true, continuationAvailable=true, whiteNoiseE3Available=false, whiteNoiseE4Available=false, whiteNoiseE5Available=false, whiteNoiseE6Available=false, whiteNoiseE7Available=false, pulseE4Available=false, memoryE4Available=false,memoryE5Available=false, pulseE5Available=false, onPlay, onOpenSeason2, season2InitData, onOpenRecap, onReread, verifiedIds, onReplayEpisode, onBack }: SeasonScreenProps) {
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
  const e5Closed=storyId==='white-noise'&&(!whiteNoiseE5Available||e4Closed);
  const hiddenE5=e5Closed&&currentEpisode<5;
  const pulse4Closed=storyId==='midnight-pulse'&&!pulseE4Available;
  const memory4Closed=storyId==='memory-for-two'&&!memoryE4Available;
  const memory5Closed=storyId==='memory-for-two'&&(!memoryE5Available||memory4Closed);
  const hiddenPulse4=pulse4Closed&&currentEpisode<4;
  const hiddenMemory4=memory4Closed&&currentEpisode<4;
  const pulse5Closed=storyId==='midnight-pulse'&&(!pulseE5Available||pulse4Closed);
  const hiddenPulse5=pulse5Closed&&currentEpisode<5;
  const e6Closed=storyId==='white-noise'&&(!whiteNoiseE6Available||e5Closed);
  const hiddenE6=e6Closed&&currentEpisode<6;
  const e7Closed=storyId==='white-noise'&&(!whiteNoiseE7Available||e6Closed);
  const hiddenE7=e7Closed&&currentEpisode<7;
  const hiddenMemory5=memory5Closed&&currentEpisode<5;
  const hiddenContinuation=continuationClosed&&currentEpisode<2;
  const published = story.episodes.filter(({id}) => id && !(hiddenContinuation&&id==='white-noise-s1-e2') && !(hiddenE3&&id==='white-noise-s1-e3') && !(hiddenE4&&id==='white-noise-s1-e4') && !(hiddenE5&&id==='white-noise-s1-e5') && !(hiddenE6&&id==='white-noise-s1-e6') && !(hiddenE7&&id==='white-noise-s1-e7') && !(hiddenPulse4&&id==='midnight-pulse-s1-e4') && !(hiddenPulse5&&id==='midnight-pulse-s1-e5') && !(hiddenMemory4&&id==='memory-for-two-s1-e4') && !(memory5Closed&&id==='memory-for-two-s1-e5') && runtime.episodes.some(episode=>episode.id===id)).length;
  const access = season1Owned || (season1PriceStars === 0 && seasonSaleAvailable);

  function episodeStatus(number: number, episodeId?: string): { state: EpisodeState; label: string } {
    if(storyId==='midnight-pulse'&&episodeId==='midnight-pulse-s1-e4'&&currentEpisode===4&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(storyId==='memory-for-two'&&episodeId==='memory-for-two-s1-e4'&&currentEpisode===4&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(pulse4Closed&&episodeId==='midnight-pulse-s1-e4')return hiddenPulse4?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='memory-for-two'&&episodeId==='memory-for-two-s1-e5'&&currentEpisode===5&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(memory5Closed&&episodeId==='memory-for-two-s1-e5')return hiddenMemory5?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(memory4Closed&&episodeId==='memory-for-two-s1-e4')return hiddenMemory4?{state:'planned',label:tr('В разработке')}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='white-noise'&&episodeId==='white-noise-s1-e7'&&currentEpisode===7&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(e7Closed&&episodeId==='white-noise-s1-e7')return hiddenE7?{state:'planned',label:plannedEpisodeLabel(storyId,1,number,language)}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='white-noise'&&episodeId==='white-noise-s1-e6'&&currentEpisode===6&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(e6Closed&&episodeId==='white-noise-s1-e6')return hiddenE6?{state:'planned',label:plannedEpisodeLabel(storyId,1,number,language)}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='white-noise'&&episodeId==='white-noise-s1-e5'&&currentEpisode===5&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(e5Closed&&episodeId==='white-noise-s1-e5')return hiddenE5?{state:'planned',label:plannedEpisodeLabel(storyId,1,number,language)}:{state:'locked',label:tr('Продолжение временно недоступно')};
    if(storyId==='midnight-pulse'&&episodeId==='midnight-pulse-s1-e5'&&currentEpisode===5&&!season1Owned)return {state:'locked',label:tr('Доступ к сезону не подтверждён')};
    if(pulse5Closed&&episodeId==='midnight-pulse-s1-e5')return hiddenPulse5?{state:'planned',label:plannedEpisodeLabel(storyId,1,number,language)}:{state:'locked',label:tr('Продолжение временно недоступно')};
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
      <SeasonHeader onBack={onBack}><StoryShareControl storyId={storyId} /></SeasonHeader>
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
          <span>{(continuationClosed&&currentEpisode>=2||(e3Closed||!season1Owned&&storyId==='white-noise')&&currentEpisode>=3||e4Closed&&currentEpisode>=4||e5Closed&&currentEpisode>=5||e6Closed&&currentEpisode>=6||e7Closed&&currentEpisode>=7||(pulse4Closed||!season1Owned&&storyId==='midnight-pulse')&&currentEpisode>=4||pulse5Closed&&currentEpisode>=5||e6Closed&&currentEpisode>=6||e7Closed&&currentEpisode>=7||(memory4Closed||!season1Owned&&storyId==='memory-for-two')&&currentEpisode>=4||memory5Closed&&currentEpisode>=5)?tr("Проверить доступ"):hasProgress ? tr("Продолжить") : tr("Начать")}</span><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 10 7-10 7z"/></svg>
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
          return <EpisodeRow key={number} number={episodeNumber} title={title} state={state} locked={locked}
            episodeId={(hiddenContinuation&&episodeId==='white-noise-s1-e2'||hiddenE3&&episodeId==='white-noise-s1-e3'||hiddenE4&&episodeId==='white-noise-s1-e4'||hiddenE5&&episodeId==='white-noise-s1-e5'||hiddenE6&&episodeId==='white-noise-s1-e6'||hiddenE7&&episodeId==='white-noise-s1-e7'||hiddenPulse4&&episodeId==='midnight-pulse-s1-e4'||hiddenPulse5&&episodeId==='midnight-pulse-s1-e5'||hiddenMemory4&&episodeId==='memory-for-two-s1-e4'||hiddenMemory5&&episodeId==='memory-for-two-s1-e5')?undefined:episodeId}
            releaseAt={state==='planned'?upcomingRelease(storyId,1,episodeNumber)?.at:undefined}
            label={recap ? tr("{0} · Краткая сводка",label) : label}
            actionLabel={recap ? tr("Краткая сводка") : hasProgress ? tr("Продолжить") : tr("Начать")}
            onOpen={selectable ? activate : undefined}
            onReplay={state==='completed' && episodeId && verifiedIds?.has(episodeId) && onReplayEpisode
              ? () => onReplayEpisode(episodeId) : undefined}
          />;
        })}
      </section>
      <div className="lumi-season__notice"><ChapterSubscription storyId={storyId}/></div>
    </main>
  );
}
