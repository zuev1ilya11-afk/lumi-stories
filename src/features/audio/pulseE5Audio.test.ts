import {it,expect} from 'vitest';
import raw from '../../content/midnight-pulse/season-1/episode-5.json';
import {parseEpisode} from '../../story/schema';
import {getScenePresentation} from '../story/presentation';
import {cueForScene} from './sceneAudio';
it('Pulse E5 retains the existing score and no invented event/club loop, café ambience only at café',()=>{
 const ep=parseEpisode(raw);let beats=0;
 for(const scene of ep.scenes)for(const [i,beat] of (scene.beats??[]).entries()){
  const presentation=getScenePresentation(scene,beat),cue=cueForScene('midnight-pulse',scene,presentation,i);
  expect(cue.effect,scene.id+':'+i).toBeUndefined();
  expect(cue.ambient,scene.id+':'+i).toBe(/кафе/u.test(presentation.location??'')?'cafe':undefined);
  expect(cue.music).toBeTruthy();beats++;
 }
 expect(beats).toBe(203);
});
