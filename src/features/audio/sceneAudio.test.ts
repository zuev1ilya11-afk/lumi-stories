import {describe,it,expect} from 'vitest';
import { cueForScene, sanitizeAudioPrefs } from './sceneAudio';

describe('scene audio',()=>{
 it('selects separate original scores for every story',()=>{
  const ids=['last-online','house-of-black-roses','memory-for-two','midnight-pulse'];
  expect(new Set(ids.map(storyId=>cueForScene(storyId,{id:'opening',kind:'narrative',text:''},{}).music)).size).toBe(4);
 });
 it('uses rain instead of city ambience when the presentation says rain',()=>{
  expect(cueForScene('midnight-pulse',{id:'street',kind:'narrative',text:''},{ambient:'rain',location:'Город · ночь'}).ambient).toBe('rain');
 });
 it('distinguishes a club, laboratory, street and gothic hall',()=>{
  const s={id:'a',kind:'narrative' as const,text:''};
  expect(cueForScene('midnight-pulse',s,{location:'NOCTURNE · танцпол'}).ambient).toBe('club');
  expect(cueForScene('memory-for-two',s,{location:'Лаборатория · ночь'}).ambient).toBe('lab');
  expect(cueForScene('last-online',s,{location:'Хансу · ночь'}).ambient).toBe('city');
  expect(cueForScene('house-of-black-roses',s,{location:'Большой холл'}).ambient).toBe('hall');
 });
 it('does not infer effects from translated dialogue; explicit sound is allowlisted',()=>{
  const s={id:'a',kind:'dialogue' as const,text:'дверь'};
  expect(cueForScene('last-online',s,{}).effect).toBeUndefined();
  expect(cueForScene('last-online',s,{sound:'door'}).effect).toBe('door');
  expect(cueForScene('last-online',s,{sound:'https://bad.example/x'}).effect).toBeUndefined();
 });
 it('defaults to opt-in; validates volumes and rejects invalid stored values',()=>{
  expect(sanitizeAudioPrefs(null)).toEqual({enabled:false,music:0.22,effects:0.30});
  expect(sanitizeAudioPrefs({enabled:true,music:2,effects:-1})).toEqual({enabled:true,music:1,effects:0});
  expect(sanitizeAudioPrefs({enabled:'true',music:'bad',effects:NaN})).toEqual({enabled:false,music:0.22,effects:0.30});
 });
});
