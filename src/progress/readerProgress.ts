import type { ProgressDto } from '../api/types';
import { STORY_CATALOG } from '../story/catalog';
import { getScene } from '../story/engine';
import { getStoryEpisode, getStoryRuntime } from '../story/stories';
import { normalizeEpisode2Progress } from './legacyEpisode2';

export type ReaderProgress = Record<string, ProgressDto>;
export function toReaderProgress(rows: readonly ProgressDto[]): ReaderProgress {
  const valid: ReaderProgress = {};
  for (const row of rows) {
    if (!STORY_CATALOG.some(story => story.id === row?.storyId && story.available)) continue;
    try {
      const runtime = getStoryRuntime(row.storyId);
      if (row.seasonId !== runtime.seasonId) continue;
      const episode = getStoryEpisode(row.storyId, row.episodeId);
      const normalized = row.storyId === 'last-online' ? normalizeEpisode2Progress(row, episode)! : row;
      getScene(episode, normalized.sceneId);
      valid[row.storyId] = normalized;
    } catch { /* Unknown or stale checkpoint must not select an unsupported story. */ }
  }
  return valid;
}

export function recentStory(progress: ReaderProgress | undefined): string | undefined {
  return Object.values(progress ?? {})
    .filter(row => row.updatedAt && Number.isFinite(Date.parse(row.updatedAt)))
    .sort((a,b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!) || a.storyId.localeCompare(b.storyId))[0]?.storyId;
}

export function isCompleted(row: ProgressDto): boolean {
  return getScene(getStoryEpisode(row.storyId,row.episodeId),row.sceneId).kind === 'terminal';
}
