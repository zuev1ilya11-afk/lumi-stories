export type RewindTarget = {
  storyId: string;
  seasonId: string;
  index: number;
  startSceneId: string;
  terminalSceneIds: readonly string[];
};

export const EPISODE_REWIND_TARGETS = {
  'midnight-pulse-s1-e3': {
    storyId: 'midnight-pulse', seasonId: 'season-1', index: 2,
    startSceneId: 'e3_cashier', terminalSceneIds: ['e3_end'],
  },
  'white-noise-s1-e1': { storyId:'white-noise', seasonId:'season-1', index:0, startSceneId:'wn_birthday', terminalSceneIds:['wn_end'] },
  'midnight-pulse-s1-e2': {
    storyId: 'midnight-pulse', seasonId: 'season-1', index: 1,
    startSceneId: 'e2_roof', terminalSceneIds: ['e2_end'],
  },
  'memory-for-two-s1-e3': {
    storyId: 'memory-for-two', seasonId: 'season-1', index: 2,
    startSceneId: 'mem_ep3_01', terminalSceneIds: ['mem_ep3_29'],
  },
  'memory-for-two-s1-e2': {
    storyId: 'memory-for-two', seasonId: 'season-1', index: 1,
    startSceneId: 'mem_ep2_01', terminalSceneIds: ['mem_ep2_29'],
  },
  'midnight-pulse-s1-e1': {
    storyId: 'midnight-pulse', seasonId: 'season-1', index: 0,
    startSceneId: 'cold_open', terminalSceneIds: ['reveal_end'],
  },
  'memory-for-two-s1-e1': {
    storyId: 'memory-for-two', seasonId: 'season-1', index: 0,
    startSceneId: 'mem_ep1_city', terminalSceneIds: ['mem_ep1_end'],
  },
  'last-online-s1-e1': {
    storyId: 'last-online',
    seasonId: 'season-1',
    index: 0,
    startSceneId: 'ep1_arrival',
    terminalSceneIds: ['ep1_end_paywall'],
  },
  'last-online-s1-e2': {
    storyId: 'last-online',
    seasonId: 'season-1',
    index: 1,
    startSceneId: 'ep2_morning',
    terminalSceneIds: ['ep2_end'],
  },
  'last-online-s1-e3': {
    storyId: 'last-online',
    seasonId: 'season-1',
    index: 2,
    startSceneId: 'ep3_elevator',
    terminalSceneIds: ['ep3_end'],
  },
  'last-online-s1-e4': {
    storyId: 'last-online',
    seasonId: 'season-1',
    index: 3,
    startSceneId: 'ep4_morning',
    terminalSceneIds: ['ep4_end'],
  },
  'last-online-s1-e5': {
    storyId: 'last-online',
    seasonId: 'season-1',
    index: 4,
    startSceneId: 'ep5_morning',
    terminalSceneIds: ['ep5_end_junho', 'ep5_end_taeyun', 'ep5_end_self'],
  },
  'house-of-black-roses-s1-e1': {
    storyId: 'house-of-black-roses',
    seasonId: 'season-1',
    index: 0,
    startSceneId: 'gothic_ep1_arrival',
    terminalSceneIds: ['gothic_ep1_end'],
  },
  'house-of-black-roses-s1-e2': {
    storyId: 'house-of-black-roses',
    seasonId: 'season-1',
    index: 1,
    startSceneId: 'gothic_ep2_after_portrait',
    terminalSceneIds: ['gothic_ep2_end'],
  },
  'house-of-black-roses-s1-e3': {
    storyId: 'house-of-black-roses',
    seasonId: 'season-1',
    index: 2,
    startSceneId: 'gothic_ep3_reflection',
    terminalSceneIds: ['gothic_ep3_end'],
  },
  'house-of-black-roses-s1-e4': {
    storyId: 'house-of-black-roses',
    seasonId: 'season-1',
    index: 3,
    startSceneId: 'gothic_ep4_anniversary',
    terminalSceneIds: ['gothic_ep4_end'],
  },
  'house-of-black-roses-s1-e5': {
    storyId: 'house-of-black-roses',
    seasonId: 'season-1',
    index: 4,
    startSceneId: 'gothic_ep5_voice',
    terminalSceneIds: ['gothic_ep5_end_self', 'gothic_ep5_end_adrian', 'gothic_ep5_end_lucian', 'gothic_ep5_end_house'],
  },
} as const satisfies Record<string, RewindTarget>;

export type RewindEpisodeId = keyof typeof EPISODE_REWIND_TARGETS;

export function isRewindEpisodeId(value: unknown): value is RewindEpisodeId {
  return typeof value === 'string' && value in EPISODE_REWIND_TARGETS;
}
