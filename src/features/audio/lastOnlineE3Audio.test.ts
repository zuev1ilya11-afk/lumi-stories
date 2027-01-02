import {it,expect} from 'vitest';
import raw from '../../content/last-online/season-2/episode-3.json';
import {parseEpisode} from '../../story/schema';
import {getScenePresentation} from '../story/presentation';
import {cueForScene} from './sceneAudio';
it('E3 exact one-shot events only, no false river ringing/rain/transport ambience',()=>{
 const ep=parseEpisode(raw);const expected:Record<string,string>={'s2e3_01:1':'phone','s2e3_02:0':'knock-once','s2e3_02:2':'door','s2e3_07:2':'phone','s2e3_07:3':'phone','s2e3_30:0':'phone','s2e3_29_shared:1':'click','s2e3_29_space:1':'click','s2e3_29_honest:1':'click','s2e3_29_context:1':'click'};
 let actual=0;
 for(const scene of ep.scenes)for(const [i,beat] of (scene.beats??[]).entries()){
  const cue=cueForScene('last-online',scene,getScenePresentation(scene,beat),i);
  expect(cue.ambient,scene.id+':'+i).toBeUndefined();expect(cue.effect,scene.id+':'+i).toBe(expected[scene.id+':'+i]);if(cue.effect){actual++;expect(cue.effectBeat).toBe(i);}
 }
 expect(actual).toBe(10);
});
