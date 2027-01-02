// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { episodes, getNextEpisode } from './episodes';
import { enumeratePaths, validateEpisode } from './validator';
import { createProgressMachine } from '../progress/model';

it('continues a completed Episode 4 into Episode 5 without resetting decisions or scores', async () => {
  const next = getNextEpisode('last-online-s1-e4');
  expect(next, 'Episode 5 must be registered after Episode 4').toBeDefined();
  if (!next) return;
  const storyState = {
    junhoScore: 11,
    taeyunScore: 4,
    truthScore: 12,
    riskScore: -2,
    flags: { ep4_trust: 'junho', ep4_soa_response: 'proof', ep4_evidence_focus: 'copy' },
  };
  const machine = createProgressMachine({
    episode: episodes[3],
    episodes,
    initial: { episodeId: episodes[3].id, sceneId: 'ep4_end', storyState },
    save: async dto => dto,
  });
  expect(await machine.nextEpisode()).toEqual({ episodeId: 'last-online-s1-e5', sceneId: 'ep5_morning', storyState });
});

it('all Episode 5 routes terminate in one of the three season endings and preserve inherited state', () => {
  const episode = getNextEpisode('last-online-s1-e4');
  expect(episode).toBeDefined();
  if (!episode) return;
  expect(validateEpisode(episode)).toEqual([]);
  const reached = new Set<string>();
  const terminals = new Set<string>();
  const initialStates = [
    { junhoScore: 12, taeyunScore: 2, truthScore: 11, riskScore: -1, flags: { ep4_trust: 'junho', ep4_soa_response: 'proof' } },
    { junhoScore: 2, taeyunScore: 12, truthScore: 11, riskScore: 0, flags: { ep4_trust: 'taeyun', ep4_soa_response: 'limit' } },
    { junhoScore: 4, taeyunScore: 4, truthScore: 15, riskScore: -2, flags: { ep4_trust: 'none', ep4_soa_response: 'silent' } },
  ];
  for (const inherited of initialStates) {
    const before = JSON.stringify(inherited);
    const paths = enumeratePaths(episode, inherited);
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect(path.terminal, path.reason).toBe(true);
      expect(['ep5_end_junho', 'ep5_end_taeyun', 'ep5_end_self']).toContain(path.sceneIds.at(-1));
      expect(path.state.flags).toMatchObject(inherited.flags);
      path.sceneIds.forEach(id => reached.add(id));
      terminals.add(path.sceneIds.at(-1)!);
    }
    expect(JSON.stringify(inherited)).toBe(before);
  }
  expect(terminals).toEqual(new Set(['ep5_end_junho', 'ep5_end_taeyun', 'ep5_end_self']));
  expect(reached).toEqual(new Set(episode.scenes.map(scene => scene.id)));
});

it('Episode 5 keeps every visual asset real and every beat short enough for mobile dialogue', () => {
  const episode = getNextEpisode('last-online-s1-e4');
  expect(episode).toBeDefined();
  if (!episode) return;
  const assets = new Set<string>();
  for (const scene of episode.scenes) {
    expect(scene.beats?.length, scene.id).toBeGreaterThanOrEqual(1);
    for (const shot of [scene, ...(scene.beats ?? [])]) {
      if (shot.background) assets.add(shot.background);
      if (shot.presentation?.cg) assets.add(shot.presentation.cg);
      shot.presentation?.characters?.forEach(character => assets.add(character.src));
    }
    for (const beat of scene.beats ?? []) expect(beat.text.length, scene.id).toBeLessThanOrEqual(220);
  }
  for (const asset of assets) {
    expect(existsSync(`public/${asset}`), asset).toBe(true);
    const bytes = readFileSync(`public/${asset}`);
    if (asset.endsWith('.svg')) expect(bytes.toString('utf8').trimStart().startsWith('<svg'), asset).toBe(true);
    else expect(bytes.subarray(8, 12).toString(), asset).toBe('WEBP');
  }
});

it('Episode 5 keeps characters on every non-chat scene and makes Han visible through the reveal', () => {
  const episode = getNextEpisode('last-online-s1-e4');
  expect(episode).toBeDefined();
  if (!episode) return;

  const empty = episode.scenes
    .filter(scene => scene.kind !== 'message')
    .filter(scene => !scene.presentation?.cg && !(scene.presentation?.characters?.length))
    .map(scene => scene.id);
  expect(empty).toEqual([]);

  const hanScenes = episode.scenes.filter(scene =>
    scene.presentation?.characters?.some(character => character.id === 'han'));
  expect(hanScenes.length).toBeGreaterThanOrEqual(20);

  for (const id of ['ep5_archive_arrival', 'ep5_registry', 'ep5_han_admission', 'ep5_sender_reveal', 'ep5_device_handover']) {
    const scene = episode.scenes.find(candidate => candidate.id === id);
    expect(scene?.presentation?.characters?.some(character => character.id === 'han'), id).toBe(true);
  }

  expect(episode.scenes.some(scene => scene.presentation?.cg?.includes('/ep4/'))).toBe(false);
});

it('uses authored raster sprites for Han in every episode-five scene instead of flat SVG placeholders', () => {
  const episode = getNextEpisode('last-online-s1-e4')!;
  const sprites = episode.scenes.flatMap(scene => [scene.presentation, ...(scene.beats ?? []).map(beat => beat.presentation)]).flatMap(p => p?.characters ?? []).filter(c => c.id === 'han');
  expect(sprites.length).toBeGreaterThan(20);
  expect(sprites.every(c => c.src.endsWith('.webp'))).toBe(true);
  expect(new Set(sprites.map(c => c.src)).size).toBe(3);
});

it('sets distinct background art for the lawyer office and Junho piano room, and keeps Lera’s night scenes at night', () => {
  const episode = getNextEpisode('last-online-s1-e4')!;
  const named = [
    ['Независимый юридический офис · вечер','assets/last-online/ep5/backgrounds/legal-office.webp',7],
    ['Квартира Джунхо · вечер','assets/last-online/ep5/backgrounds/junho-piano-evening.webp',3],
    ['Квартира Леры · вечер','assets/last-online/v2/backgrounds/room.webp',1],
    ['Квартира Леры · ночь','assets/last-online/v2/backgrounds/room.webp',1],
  ] as const;
  for (const [location,background,count] of named) {
    const scenes=episode.scenes.filter(s=>s.presentation?.location===location);
    expect(scenes).toHaveLength(count);
    for (const scene of scenes) {
      expect(scene.background, scene.id).toBe(background);
      for (const beat of scene.beats ?? []) if(beat.background) expect(beat.background,scene.id).toBe(background);
    }
  }
});

it('keeps Mina attentive rather than waving and smiling during Han confession and legal handover', () => {
  const episode = getNextEpisode('last-online-s1-e4')!;
  for (const id of ['ep5_sender_reveal','ep5_device_handover']) {
    const scene=episode.scenes.find(s=>s.id===id)!;
    for (const p of [scene.presentation,...(scene.beats??[]).map(b=>b.presentation)]) {
      for(const actor of p?.characters??[]) if(actor.id==='mina')expect(actor.src,id).toBe('assets/last-online/ep5/characters/mina/concerned.webp');
    }
  }
});
