import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { EPISODE_RECAPS } from '../src/features/shell/episodeRecaps.ts';
import { EPISODE_REWIND_TARGETS } from '../supabase/functions/lumi-api/rewind-targets.ts';

type RawEpisode = {
  id: string;
  startSceneId: string;
  scenes: Array<{ id: string; kind: string }>;
};

const root = join(process.cwd(), 'src', 'content');
const episodeFiles: string[] = [];

function walk(directory: string) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/episode-\d+\.json$/.test(entry.name)) episodeFiles.push(path);
  }
}

walk(root);

const seen = new Set<string>();
for (const file of episodeFiles) {
  const parts = relative(root, file).split(sep);
  if (parts.length < 3) throw new Error('Unexpected episode path: ' + file);
  const [storyId, seasonId] = parts;
  const episode = JSON.parse(readFileSync(file, 'utf8')) as RawEpisode;
  const idMatch = /-s(\d+)-e(\d+)$/.exec(episode.id);
  if (!idMatch) throw new Error('Replay requires canonical episode id: ' + episode.id);
  const expectedSeasonId = 'season-' + idMatch[1];
  if (seasonId !== expectedSeasonId) {
    throw new Error(episode.id + ': season folder does not match episode id');
  }

  // The explicitly published S2 premiere has a separate authoritative origin
  // and a free local reread machine, never a paid generic rewind target.
  // Its graph-to-server contract and replay isolation are tested separately.
  if(seasonId==='season-2'&&((storyId==='white-noise'&&['white-noise-s2-e1','white-noise-s2-e2'].includes(episode.id))||(storyId==='last-online'&&['last-online-s2-e1','last-online-s2-e2','last-online-s2-e3','last-online-s2-e4','last-online-s2-e5'].includes(episode.id))||(storyId==='house-of-black-roses'&&['house-of-black-roses-s2-e1','house-of-black-roses-s2-e2','house-of-black-roses-s2-e3','house-of-black-roses-s2-e4','house-of-black-roses-s2-e5'].includes(episode.id)))){
    if(episode.id in EPISODE_REWIND_TARGETS || episode.id in EPISODE_RECAPS)
      throw new Error('S2 must not use generic rewind or recap purchase');
    console.log('Dedicated S2 free local replay: '+episode.id);
    continue;
  }
  // WN E2–E4 use canonical local reread and a scoped CAS checkpoint. The
  // generic paid rewind RPC must never be enabled before atomic settlement.
  if(storyId==='white-noise'&&seasonId==='season-1'&&['white-noise-s1-e2','white-noise-s1-e3','white-noise-s1-e4','white-noise-s1-e5','white-noise-s1-e6','white-noise-s1-e7'].includes(episode.id)){
    if(episode.id in EPISODE_REWIND_TARGETS)throw new Error(episode.id + ': must not offer generic paid rewind');
    if(!(episode.id in EPISODE_RECAPS))throw new Error(episode.id + ': missing canonical recap');
    if (episode.id === 'white-noise-s1-e4') {
      const terminals = episode.scenes.filter(scene => scene.kind === 'terminal');
      if (episode.startSceneId !== 'wn4_start' || !episode.scenes.some(scene => scene.id === episode.startSceneId)
        || terminals.length !== 1 || terminals[0].id !== 'wn4_end'
        || EPISODE_RECAPS[episode.id].number !== 4) {
        throw new Error(episode.id + ': invalid canonical replay boundaries or recap number');
      }
    }
    if (episode.id === 'white-noise-s1-e5') {
      const terminals = episode.scenes.filter(scene => scene.kind === 'terminal');
      if (episode.startSceneId !== 'wn5_start' || !episode.scenes.some(scene => scene.id === episode.startSceneId)
        || terminals.length !== 1 || terminals[0].id !== 'wn5_end' || EPISODE_RECAPS[episode.id].number !== 5) {
        throw new Error(episode.id + ': invalid canonical replay boundaries or recap number');
      }
    }
    if (episode.id === 'white-noise-s1-e6') {
      const terminals = episode.scenes.filter(scene => scene.kind === 'terminal');
      if (episode.startSceneId !== 'wn6_start' || !episode.scenes.some(scene => scene.id === episode.startSceneId)
        || terminals.length !== 1 || terminals[0].id !== 'wn6_end' || EPISODE_RECAPS[episode.id].number !== 6) {
        throw new Error(episode.id + ': invalid canonical replay boundaries or recap number');
      }
    }
    if (episode.id === 'white-noise-s1-e7') {
      const terminals = episode.scenes.filter(scene => scene.kind === 'terminal').map(scene=>scene.id).sort();
      if (episode.startSceneId !== 'wn7_start' || !episode.scenes.some(scene => scene.id === episode.startSceneId)
        || JSON.stringify(terminals)!==JSON.stringify(['wn7_outcome_leave','wn7_outcome_return','wn7_outcome_stay']) || EPISODE_RECAPS[episode.id].number !== 7) {
        throw new Error(episode.id + ': invalid canonical replay boundaries or recap number');
      }
    }
    seen.add(episode.id);
    console.log(episode.id + ' canonical reread/recap; paid rewind unavailable');
    continue;
  }
  if(storyId==='midnight-pulse'&&seasonId==='season-1'&&episode.id==='midnight-pulse-s1-e4'){
    const terminals=episode.scenes.filter(s=>s.kind==='terminal');
    if(episode.id in EPISODE_REWIND_TARGETS||episode.startSceneId!=='e4_drawer'||terminals.length!==1||terminals[0].id!=='e4_final'||EPISODE_RECAPS[episode.id].number!==4)throw new Error('Pulse E4 canonical replay contract mismatch');
    seen.add(episode.id);console.log(episode.id+' canonical reread/recap; generic paid rewind unavailable');continue;
  }
  if(storyId==='memory-for-two'&&seasonId==='season-1'&&episode.id==='memory-for-two-s1-e4'){
    const terminals=episode.scenes.filter(s=>s.kind==='terminal');
    if(episode.id in EPISODE_REWIND_TARGETS||episode.startSceneId!=='mem_ep4_01'||!episode.scenes.some(s=>s.id===episode.startSceneId)||terminals.length!==1||terminals[0].id!=='mem_ep4_29'||EPISODE_RECAPS[episode.id]?.number!==4)throw new Error('Memory E4 canonical replay contract mismatch');
    seen.add(episode.id);console.log(episode.id+' canonical reread/recap; generic paid rewind unavailable');continue;
  }
  if(storyId==='midnight-pulse'&&seasonId==='season-1'&&episode.id==='midnight-pulse-s1-e5'){
    const terminals=episode.scenes.filter(s=>s.kind==='terminal').map(s=>s.id).sort();
    if(episode.id in EPISODE_REWIND_TARGETS||episode.startSceneId!=='e5_01'||terminals.join(',')!=='e5_24_friends,e5_24_mara,e5_24_noel'||EPISODE_RECAPS[episode.id].number!==5)throw new Error('Pulse E5 canonical replay contract mismatch');
    seen.add(episode.id);console.log(episode.id+' canonical reread/recap; generic paid rewind unavailable');continue;
  }
  if(storyId==='memory-for-two'&&seasonId==='season-1'&&episode.id==='memory-for-two-s1-e5'){
    const terminals=episode.scenes.filter(s=>s.kind==='terminal').map(s=>s.id).sort();
    if(episode.id in EPISODE_REWIND_TARGETS||episode.startSceneId!=='mem_ep5_01'||!episode.scenes.some(s=>s.id===episode.startSceneId)||JSON.stringify(terminals)!==JSON.stringify(['mem_ep5_24_kael','mem_ep5_24_rey','mem_ep5_24_self','mem_ep5_24_withheld'])||EPISODE_RECAPS[episode.id]?.number!==5)throw new Error('Memory E5 canonical replay contract mismatch');
    seen.add(episode.id);console.log(episode.id+' canonical reread/recap; generic paid rewind unavailable');continue;
  }
  const target = EPISODE_REWIND_TARGETS[episode.id as keyof typeof EPISODE_REWIND_TARGETS];
  if (!target) throw new Error(episode.id + ': missing replay target');
  if (!(episode.id in EPISODE_RECAPS)) throw new Error(episode.id + ': missing episode recap');
  seen.add(episode.id);

  const terminalSceneIds = episode.scenes
    .filter(scene => scene.kind === 'terminal')
    .map(scene => scene.id)
    .sort();
  const configuredTerminalIds = [...target.terminalSceneIds].sort();

  if (target.storyId !== storyId) throw new Error(episode.id + ': replay storyId mismatch');
  if (target.seasonId !== seasonId) throw new Error(episode.id + ': replay seasonId mismatch');
  if (target.index !== Number(idMatch[2]) - 1) throw new Error(episode.id + ': replay episode index mismatch');
  if (target.startSceneId !== episode.startSceneId) throw new Error(episode.id + ': replay start scene mismatch');
  if (JSON.stringify(configuredTerminalIds) !== JSON.stringify(terminalSceneIds)) {
    throw new Error(episode.id + ': replay terminal scenes mismatch');
  }
}

for (const episodeId of Object.keys(EPISODE_REWIND_TARGETS)) {
  if (!seen.has(episodeId)) throw new Error(episodeId + ': replay target has no published episode');
}

for (const episodeId of Object.keys(EPISODE_RECAPS)) {
  if (!seen.has(episodeId)) throw new Error(episodeId + ': recap has no published episode');
}

console.log('Replay + recap coverage OK for ' + seen.size + ' published episodes.');
