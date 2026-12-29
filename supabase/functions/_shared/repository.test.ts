import {
  createRepository,
  type LumiDatabaseAdapter,
  type Player,
  type Progress,
  type ProgressRow,
} from './repository.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createMemoryDatabase(): LumiDatabaseAdapter & { playerCount(): number; progressCount(): number } {
  const players = new Map<number, Player>();
  const progress = new Map<string, ProgressRow>();
  const checkpoints = new Map<string, ProgressRow>();
  return {
    async upsertPlayerByTelegramId(telegramUserId) {
      const existing = players.get(telegramUserId);
      if (existing) return existing;
      const created: Player = {
        id: `player-${telegramUserId}`,
        telegramUserId,
        season1Owned: false,
        createdAt: '2026-10-02T00:00:00.000Z',
      };
      players.set(telegramUserId, created);
      return created;
    },
    async findProgress(playerId, storyId, seasonId) {
      return progress.get(`${playerId}:${storyId}:${seasonId}`) ?? null;
    },
    async listStoryProgress(playerId, storyIds, seasonId) {
      return [...progress.values()].filter(row => row.playerId===playerId && row.seasonId===seasonId && storyIds.includes(row.storyId));
    },
    async upsertProgress(row) {
      progress.set(`${row.playerId}:${row.storyId}:${row.seasonId}`, row);
      return row;
    },
    async findEpisodeCheckpoint(playerId, storyId, seasonId, episodeId) {
      return checkpoints.get(`${playerId}:${storyId}:${seasonId}:${episodeId}`) ?? null;
    },
    async upsertEpisodeCheckpoint(row) {
      checkpoints.set(`${row.playerId}:${row.storyId}:${row.seasonId}:${row.episodeId}`, row);
      return row;
    },
    async insertAnalyticsEvent() {},
    playerCount: () => players.size,
    progressCount: () => progress.size,
  };
}

Deno.test('repository reuses one player for the same Telegram id', async () => {
  const db = createMemoryDatabase();
  const repository = createRepository(db);
  const first = await repository.getOrCreatePlayer(12345);
  const second = await repository.getOrCreatePlayer(12345);
  assert(first.id === second.id, 'same Telegram id returned different players');
  assert(db.playerCount() === 1, `expected one player, got ${db.playerCount()}`);
});

Deno.test('saveProgress upserts exactly one row per player story and season', async () => {
  const db = createMemoryDatabase();
  const repository = createRepository(db);
  const player = await repository.getOrCreatePlayer(12345);
  const first = await repository.saveProgress(player.id, {
    storyId: 'last-online', seasonId: 'season-1', episodeId: 'ep1', sceneId: 'scene-1',
    junhoScore: 1, taeyunScore: 0, truthScore: 1, riskScore: 0, flags: {},
  });
  const second = await repository.saveProgress(player.id, {
    storyId: 'last-online', seasonId: 'season-1', episodeId: 'ep1', sceneId: 'scene-2',
    junhoScore: 2, taeyunScore: 0, truthScore: 1, riskScore: 0, flags: { toldJunho: true },
  });
  assert(first.sceneId === 'scene-1', 'first progress wrong');
  assert(second.sceneId === 'scene-2', 'updated progress wrong');
  assert(db.progressCount() === 1, `expected one progress row, got ${db.progressCount()}`);
  const loaded: Progress | null = await repository.getProgress(player.id, 'last-online', 'season-1');
  assert(loaded?.sceneId === 'scene-2', 'loaded progress did not contain latest upsert');
});

Deno.test('aggregate progress reads only the given player, season and stories without writes', async () => {
  const calls: { url: URL; method: string }[] = [];
  const row = (player: string, story: string, season = 'season-1') => ({
    player_id:player, story_id:story, season_id:season, episode_id:story+'-s1-e1',
    scene_id:'first-saved', junho_score:0, taeyun_score:0, truth_score:0, risk_score:0,
    flags:{}, updated_at:'2026-12-25T10:00:00Z',
  });
  const fixtures = [row('player-1','last-online'),row('player-1','midnight-pulse'),row('player-2','last-online'),row('player-1','last-online','season-2')];
  const {createSupabaseRestDatabaseAdapter} = await import('./repository.ts');
  const db = createSupabaseRestDatabaseAdapter('https://fake.test','test-key',async (input,init) => {
    const url = new URL(String(input));
    calls.push({url,method:init?.method ?? 'GET'});
    const player = url.searchParams.get('player_id')?.slice(3);
    const season = url.searchParams.get('season_id')?.slice(3);
    const stories = url.searchParams.get('story_id')?.slice(4,-1).split(',');
    return Response.json(fixtures.filter(entry=>entry.player_id===player&&entry.season_id===season&&stories?.includes(entry.story_id)));
  });
  const repo = createRepository(db);
  const a = await repo.listStoryProgress('player-1',['last-online','midnight-pulse'],'season-1');
  const b = await repo.listStoryProgress('player-2',['last-online','midnight-pulse'],'season-1');
  assert(a.length===2 && a.every(entry=>entry.playerId==='player-1'), 'wrong player A records');
  assert(b.length===1 && b.every(entry=>entry.playerId==='player-2'), 'wrong player B records');
  assert(calls.length===2 && calls.every(call=>call.method==='GET'), 'not read-only or not aggregate');
});
