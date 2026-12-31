import {useState} from 'react';
import {createRereadSession} from '../../progress/reread';
import type {ProgressState} from '../../progress/model';
import type {StoryRuntime} from '../../story/stories';
import {tr,useLanguage} from '../../i18n/language';
import {StoryScreen} from './StoryScreen';

export function RereadScreen({story,canonical,origin,startEpisodeId,onExit}:{story:StoryRuntime;canonical:ProgressState;origin?:ProgressState;startEpisodeId?:string;onExit():void}){
  useLanguage();
  const [session]=useState(()=>{try{return createRereadSession(story,canonical,origin,startEpisodeId);}catch{return null;}});
  const [progress,setProgress]=useState(session?.machine.current());
  const [acknowledged,acknowledge]=useState(false);
  if(!session||!progress||session.limited&&!acknowledged)return <main className="lumi-season" data-reread-blocked={!session} data-reread-limited={Boolean(session?.limited)}>
    <header className="lumi-topbar lumi-season__topbar"><button className="lumi-icon-button" type="button" onClick={onExit} aria-label={tr("Назад")}>‹</button><strong>LUMI</strong><span/></header>
    <section className="lumi-season__hero">
      <h1>{tr("Перечитывание")}</h1>
      {session?.limited?<><p role="status">{tr("Подтверждённые главы: {0}. Остальные выбранные решения не удалось восстановить.",session.episodes.length)}</p><button className="lumi-primary lumi-season__play" type="button" onClick={()=>acknowledge(true)}>{tr("Перечитать подтверждённые главы")}</button></>:<><p role="status">{tr("Не удалось восстановить выбранные решения.")}</p><p>{tr("Сохранённый прогресс не изменён. Другие варианты закрыты.")}</p></>}
      <button className="lumi-reread-action" type="button" onClick={onExit}>{tr("К основному сюжету")}</button>
    </section>
  </main>;
  const index=session.episodes.findIndex(e=>e.id===progress.episodeId);
  const episode=session.episodes[index], nextEpisode=session.episodes[index+1];
  return <StoryScreen
    storyId={story.id} seasonId={story.seasonId}
    episode={episode} sceneId={progress.sceneId} state={progress.storyState}
    onChoose={async id=>{setProgress(await session.machine.choose(id));}}
    onAdvance={async()=>{setProgress(await session.machine.advance());}}
    nextEpisode={nextEpisode}
    onNextEpisode={nextEpisode?async()=>{setProgress(await session.machine.nextEpisode());}:undefined}
    onMenu={onExit} replay replayChoiceId={session.chosenChoiceId(progress)} replayLimited={session.limited} season1Owned analytics={false}
  />;
}
