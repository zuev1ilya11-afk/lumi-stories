import memoryEpisodeFiveRaw from '../content/memory-for-two/season-1/episode-5.json';
import memoryEpisodeFourRaw from '../content/memory-for-two/season-1/episode-4.json';
import pulseEpisodeFiveRaw from '../content/midnight-pulse/season-1/episode-5.json';
import pulseEpisodeFourRaw from '../content/midnight-pulse/season-1/episode-4.json';
import pulseEpisodeThreeRaw from '../content/midnight-pulse/season-1/episode-3.json';
import whiteNoiseEpisodeSevenRaw from '../content/white-noise/season-1/episode-7.json';
import whiteNoiseEpisodeSixRaw from '../content/white-noise/season-1/episode-6.json';
import whiteNoiseEpisodeFiveRaw from '../content/white-noise/season-1/episode-5.json';
import whiteNoiseEpisodeFourRaw from '../content/white-noise/season-1/episode-4.json';
import whiteNoiseEpisodeThreeRaw from '../content/white-noise/season-1/episode-3.json';
import whiteNoiseEpisodeTwoRaw from '../content/white-noise/season-1/episode-2.json';
import whiteNoiseEpisodeOneRaw from '../content/white-noise/season-1/episode-1.json';
import pulseEpisodeTwoRaw from '../content/midnight-pulse/season-1/episode-2.json';
import memoryEpisodeThreeRaw from '../content/memory-for-two/season-1/episode-3.json';
import memoryEpisodeTwoRaw from '../content/memory-for-two/season-1/episode-2.json';
import pulseEpisodeOneRaw from '../content/midnight-pulse/season-1/episode-1.json';
import memoryEpisodeOneRaw from '../content/memory-for-two/season-1/episode-1.json';
import episodeOneRaw from '../content/house-of-black-roses/season-1/episode-1.json';
import episodeTwoBlackRosesRaw from '../content/house-of-black-roses/season-1/episode-2.json';
import episodeThreeBlackRosesRaw from '../content/house-of-black-roses/season-1/episode-3.json';
import episodeFourBlackRosesRaw from '../content/house-of-black-roses/season-1/episode-4.json';
import episodeFiveBlackRosesRaw from '../content/house-of-black-roses/season-1/episode-5.json';
import { STORY_CATALOG, getStoryCatalogEntry } from './catalog';
import { episodes as lastOnlineEpisodes } from './episodes';
import { parseEpisode, type Episode } from './schema';

export type StoryRuntime = {
  id: string;
  seasonId: string;
  episodes: readonly Episode[];
  firstEpisode: Episode;
  free: boolean;
};

const blackRosesEpisodes: readonly Episode[] = [parseEpisode(episodeOneRaw), parseEpisode(episodeTwoBlackRosesRaw), parseEpisode(episodeThreeBlackRosesRaw), parseEpisode(episodeFourBlackRosesRaw), parseEpisode(episodeFiveBlackRosesRaw)];

const memoryEpisodes = [parseEpisode(memoryEpisodeOneRaw),parseEpisode(memoryEpisodeTwoRaw),parseEpisode(memoryEpisodeThreeRaw),parseEpisode(memoryEpisodeFourRaw),parseEpisode(memoryEpisodeFiveRaw)] as const;

const pulseEpisodes = [parseEpisode(pulseEpisodeOneRaw),parseEpisode(pulseEpisodeTwoRaw),parseEpisode(pulseEpisodeThreeRaw),parseEpisode(pulseEpisodeFourRaw),parseEpisode(pulseEpisodeFiveRaw)] as const;
const whiteNoiseEpisodes = [parseEpisode(whiteNoiseEpisodeOneRaw),parseEpisode(whiteNoiseEpisodeTwoRaw),parseEpisode(whiteNoiseEpisodeThreeRaw),parseEpisode(whiteNoiseEpisodeFourRaw),parseEpisode(whiteNoiseEpisodeFiveRaw),parseEpisode(whiteNoiseEpisodeSixRaw),parseEpisode(whiteNoiseEpisodeSevenRaw)] as const;
const RUNTIMES: Record<string, StoryRuntime> = {
  'white-noise': { id: 'white-noise', seasonId: 'season-1', episodes: whiteNoiseEpisodes, firstEpisode: whiteNoiseEpisodes[0], free: false },
  'midnight-pulse': { id: 'midnight-pulse', seasonId: 'season-1', episodes: pulseEpisodes, firstEpisode: pulseEpisodes[0], free: true },
  'memory-for-two': { id: 'memory-for-two', seasonId: 'season-1', episodes: memoryEpisodes, firstEpisode: memoryEpisodes[0], free: false },
  'last-online': {
    id: 'last-online',
    seasonId: 'season-1',
    episodes: lastOnlineEpisodes,
    firstEpisode: lastOnlineEpisodes[0],
    free: false,
  },
  'house-of-black-roses': {
    id: 'house-of-black-roses',
    seasonId: 'season-1',
    episodes: blackRosesEpisodes,
    firstEpisode: blackRosesEpisodes[0],
    free: false,
  },
};

export function getStoryRuntime(storyId = 'last-online'): StoryRuntime {
  const runtime = RUNTIMES[storyId];
  if (!runtime) throw new Error(`Story not available: ${storyId}`);
  return runtime;
}

export function getStoryEpisode(storyId: string, episodeId?: string): Episode {
  const story = getStoryRuntime(storyId);
  if (!episodeId) return story.firstEpisode;
  const canonicalEpisodeId = storyId === 'last-online' && episodeId === 'episode-2'
    ? 'last-online-s1-e2'
    : episodeId;
  const episode = story.episodes.find(candidate => candidate.id === canonicalEpisodeId);
  if (!episode) throw new Error(`Episode not available for ${storyId}: ${episodeId}`);
  return episode;
}

export function getNextStoryEpisode(storyId: string, episodeId: string): Episode | undefined {
  const story = getStoryRuntime(storyId);
  const index = story.episodes.findIndex(candidate => candidate.id === episodeId);
  return index < 0 ? undefined : story.episodes[index + 1];
}

export function storyIdForEpisode(episodeId: string): string {
  for (const story of STORY_CATALOG) {
    if (getStoryRuntime(story.id).episodes.some(episode => episode.id === episodeId)) return story.id;
  }
  throw new Error(`Story not available for episode: ${episodeId}`);
}

export function storyCatalog(storyId: string) {
  return getStoryCatalogEntry(storyId);
}
