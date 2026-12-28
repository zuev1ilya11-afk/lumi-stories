import {getScene} from '../story/engine';
import type {StoryRuntime} from '../story/stories';
import type {Episode} from '../story/schema';
import {createProgressMachine,progressFromDto,type ProgressState} from './model';

/** Only previously completed chapters of the currently loaded story may be reread. */
export function completedEpisodes(story:StoryRuntime,canonical:ProgressState):readonly Episode[]{
  const index=story.episodes.findIndex(e=>e.id===canonical.episodeId);
  if(index<0)return [];
  const current=story.episodes[index];
  const terminal=getScene(current,canonical.sceneId).kind==='terminal';
  return story.episodes.slice(0,index+(terminal?1:0));
}

/** Ephemeral alternate reading session: the save callback is deliberately local-only.
 * Starting from E1 reconstructs valid inherited state without guessing prior choices.
 */
export function createRereadSession(story:StoryRuntime,canonical:ProgressState){
  const episodes=completedEpisodes(story,canonical);
  if(episodes.length===0)throw new Error('NO_COMPLETED_EPISODES');
  const machine=createProgressMachine({
    episode:story.firstEpisode,episodes,storyId:story.id,seasonId:story.seasonId,
    initial:progressFromDto(null,story.firstEpisode),save:async dto=>dto,
  });
  return {episodes,machine};
}
