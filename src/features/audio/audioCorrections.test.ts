import {describe,it,expect} from 'vitest';
import {applyAuthoredCorrection} from './sceneAudio';
describe('authored scene and beat audio corrections',()=>{
 it('muffles rain indoors, changes ambience on the exact mixed-location beat',()=>{
  const entry={ambient:'rain-indoor',ambientBeats:{2:'tram',4:null}} as const;
  expect(applyAuthoredCorrection({music:'memory',ambient:'rain'},entry,0).ambient).toBe('rain-indoor');
  expect(applyAuthoredCorrection({music:'memory',ambient:'rain'},entry,2).ambient).toBe('tram');
  expect(applyAuthoredCorrection({music:'memory',ambient:'rain'},entry,4).ambient).toBeUndefined();
 });
 it('adds only exact authored one-shots and explicitly suppresses false existing effects',()=>{
  const entry={beats:{1:'knock',3:'creak',4:null}} as const;
  expect(applyAuthoredCorrection({music:'black-roses'},entry,0).effect).toBeUndefined();
  expect(applyAuthoredCorrection({music:'black-roses'},entry,1)).toMatchObject({effect:'knock',effectBeat:1});
  expect(applyAuthoredCorrection({music:'black-roses',effect:'door'},entry,3)).toMatchObject({effect:'creak',effectBeat:3});
  expect(applyAuthoredCorrection({music:'black-roses',effect:'door',effectBeat:4},entry,4)).toEqual({music:'black-roses'});
 });
 it('preserves existing cues when not explicitly changed and never treats text as a command',()=>{
  const original={music:'black-roses',ambient:'hall',effect:'door',effectBeat:1} as const;
  expect(applyAuthoredCorrection(original,undefined,1)).toEqual(original);
  expect(applyAuthoredCorrection(original,{ambient:'room'},1)).toMatchObject({ambient:'room',effect:'door',effectBeat:1});
 });
});

import {correctVisualWeather} from './sceneAudio';
it('never overlays falling rain across an interior or a scene where rainfall ended',()=>{
 expect(correctVisualWeather({ambient:'rain'},'rain-indoor').ambient).toBe('none');
 expect(correctVisualWeather({ambient:'rain'},'room').ambient).toBe('none');
 expect(correctVisualWeather({ambient:'rain'},undefined).ambient).toBe('none');
 expect(correctVisualWeather({ambient:'rain'},'rain').ambient).toBe('rain');
 expect(correctVisualWeather({ambient:'dust'},'rain-indoor').ambient).toBe('dust');
});

import {cueForScene} from './sceneAudio';
it('matches revised story beats: closed door, call, bell and step rather than generic noise',()=>{
 for (const [story,id,beat,effect] of [
 ['house-of-black-roses','gothic_ep3_door_show',0,undefined],
 ['last-online','ep2_rooftop_suspect',4,'phone'],
 ['midnight-pulse','sign',1,'chime'],
 ['midnight-pulse','e2_corridor_part2',2,'footstep'],
 ] as const){
  const cue=cueForScene(story,{id,kind:'dialogue',text:''}, {sound:id==='gothic_ep3_door_show'?'door':undefined},beat);
  expect(cue.effect).toBe(effect);
 }
});
