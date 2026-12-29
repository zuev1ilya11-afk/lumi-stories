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
 it('retains the audible club but leaves quiet generic locations to score',()=>{
  const s={id:'a',kind:'narrative' as const,text:''};
  expect(cueForScene('midnight-pulse',s,{location:'NOCTURNE · танцпол'}).ambient).toBe('club');
  expect(cueForScene('memory-for-two',s,{location:'Лаборатория · ночь'}).ambient).toBeUndefined();
  expect(cueForScene('last-online',s,{location:'Хансу · ночь'}).ambient).toBeUndefined();
  expect(cueForScene('house-of-black-roses',s,{location:'Большой холл'}).ambient).toBeUndefined();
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

it('retains meaningful café, auditorium and club atmosphere; no implied wheel loop',()=>{
  const s={id:'a',kind:'dialogue' as const,text:''};
  expect(cueForScene('last-online',s,{location:'Кафе кампуса'}).ambient).toBe('cafe');
  expect(cueForScene('last-online',s,{location:'Кинозал · 20:46'}).ambient).toBe('cinema');
  expect(cueForScene('last-online',s,{location:'Ночной трамвай'}).ambient).toBeUndefined();
  expect(cueForScene('memory-for-two',s,{location:'Кафе у стеклянного сада'}).ambient).toBe('cafe');
  expect(cueForScene('midnight-pulse',s,{location:'NOCTURNE · Танцевальный зал'}).ambient).toBe('club');
  expect(cueForScene('house-of-black-roses',s,{location:'Спальня Эвелин'}).ambient).toBeUndefined();
});
it('adds rain at existing authored rainy moments even when not tagged visually',()=>{
  const s={id:'ep1_return_home',kind:'dialogue' as const,text:''};
  expect(cueForScene('last-online',s,{location:'Восьмой этаж',ambient:'none'}).ambient).toBe('rain-indoor');
  expect(cueForScene('last-online',{...s,id:'ep3_junho_close'},{location:'Дом Леры · под навесом'}).ambient).toBe('rain-indoor');
  expect(cueForScene('house-of-black-roses',{...s,id:'gothic_ep3_dawn'},{location:'Рейвенхолл · рассвет',ambient:'dust'}).ambient).not.toBe('rain');
});
it('plays only the authored event beat, and ducks score at reveals',()=>{
  const s={id:'gothic_ep1_foyer',kind:'dialogue' as const,text:''};
  expect(cueForScene('house-of-black-roses',s,{},0).effect).toBeUndefined();
  expect(cueForScene('house-of-black-roses',s,{},1).effect).toBe('door');
  expect(cueForScene('house-of-black-roses',s,{},2).effect).toBeUndefined();
  expect(cueForScene('last-online',{...s,id:'s2e1_27'},{location:'Квартира Леры · вечер'},0).effect).toBe('phone');
  expect(cueForScene('last-online',{...s,id:'s2e1_14'},{location:'Экран · 20:46'},0).focus).toBe(true);
});
it('requires authored moving-vehicle beats and retains precise existing effects',()=>{
 const s={id:'a',kind:'dialogue' as const,text:''};
 expect(cueForScene('memory-for-two',s,{location:'Северная станция · 18:40'}).ambient).toBeUndefined();
 expect(cueForScene('midnight-pulse',s,{location:'Старый трамвай'}).ambient).toBeUndefined();
 expect(cueForScene('last-online',{...s,id:'s2e1_14'},{location:'Экран · 20:46'})).toMatchObject({ambient:'cinema',focus:true});
 expect(cueForScene('house-of-black-roses',{...s,id:'gothic_ep1_room'},{location:'Спальня Эвелин'}).ambient).toBe('fireplace');
 expect(cueForScene('house-of-black-roses',{...s,id:'gothic_ep1_ignored_door'},{location:'Спальня Эвелин'},3).effect).toBe('glass-thud');
 expect(cueForScene('house-of-black-roses',{...s,id:'gothic_ep1_ignored_door'},{location:'Спальня Эвелин'},4).effect).toBeUndefined();
});
it('assigns stable mystery and emotional scores by canonical arc, never by beat animation or locale',()=>{
 const s={id:'s2e1_14',kind:'dialogue' as const,text:'test'};
 for(const beat of [0,1,2,3]){
  expect(cueForScene('last-online',s,{location:'Экран · 20:46',motion:beat%2?'tension':'none'},beat).music).toBe('mood-mystery');
  expect(cueForScene('last-online',{...s,id:'s2e1_25_junho'},{location:'Ночной трамвай',effect:'flash'},beat).music).toBe('mood-warm');
 }
 expect(cueForScene('last-online',{...s,id:'s2e1_15'},{}).music).toBe('mood-mystery');
 expect(cueForScene('last-online',{...s,id:'s2e1_26'},{}).music).toBe('last-online');
 expect(cueForScene('last-online',{...s,id:'ep1_arrival'},{motion:'tension'}).music).toBe('last-online');
 expect(cueForScene('house-of-black-roses',{...s,id:'gothic_ep2_mirror'},{}).music).toBe('mood-mystery');
 expect(cueForScene('memory-for-two',{...s,id:'mem_ep2_15'},{}).music).toBe('mood-warm');
 expect(cueForScene('midnight-pulse',{...s,id:'e2_inner'},{}).music).toBe('mood-mystery');
 expect(cueForScene('last-online',{...s,id:'e2_inner'},{}).music).toBe('last-online'); // scoped by story
});

it('scene-level Foley is entry-only; an adjacent authored beat has its own identity',()=>{
 const scene={id:'a',kind:'dialogue' as const,text:'first',presentation:{sound:'knock' as const},beats:[{text:'first'},{text:'no event'},{text:'actual second event',presentation:{sound:'knock' as const}}]};
 const inherited={sound:'knock' as const};
 expect(cueForScene('memory-for-two',scene,inherited,0)).toMatchObject({effect:'knock',effectBeat:0});
 expect(cueForScene('memory-for-two',scene,inherited,1).effect).toBeUndefined();
 expect(cueForScene('memory-for-two',scene,inherited,2)).toMatchObject({effect:'knock',effectBeat:2});
});
