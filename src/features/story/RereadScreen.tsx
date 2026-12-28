import {useState} from 'react';
import {createRereadSession} from '../../progress/reread';
import type {ProgressState} from '../../progress/model';
import type {StoryRuntime} from '../../story/stories';
import {StoryScreen} from './StoryScreen';

export function RereadScreen({story,canonical,onExit}:{story:StoryRuntime;canonical:ProgressState;onExit():void}){
  const [session]=useState(()=>createRereadSession(story,canonical));
  const [progress,setProgress]=useState(session.machine.current());
  const index=session.episodes.findIndex(e=>e.id===progress.episodeId);
  const episode=session.episodes[index], nextEpisode=session.episodes[index+1];
  return <StoryScreen
    storyId={story.id} seasonId={story.seasonId}
    episode={episode} sceneId={progress.sceneId} state={progress.storyState}
    onChoose={async id=>{setProgress(await session.machine.choose(id));}}
    onAdvance={async()=>{setProgress(await session.machine.advance());}}
    nextEpisode={nextEpisode}
    onNextEpisode={nextEpisode?async()=>{setProgress(await session.machine.nextEpisode());}:undefined}
    onMenu={onExit} replay season1Owned analytics={false}
  />;
}
