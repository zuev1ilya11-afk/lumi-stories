import {describe,it,expect} from 'vitest';
import {cueForScene} from './sceneAudio';
import {getScenePresentation} from '../story/presentation';
import {parseEpisode} from '../../story/schema';
import draft from '../../content/last-online/season-2/episode-2.json';

const chapter=parseEpisode(draft);
describe('Last Online S2 E2 authored audio',()=>{
 it('matches every scene environment independent of translated location or language',()=>{
  expect(chapter.scenes.length).toBe(40);
  for(const s of chapter.scenes){
   for(const localized of ['Площадь у суда','Hansu · Morning','Gericht · Morgen','한수 · 아침']){
    expect(cueForScene('last-online',s,{location:localized}).ambient).toBeUndefined();
   }
  }
 });
 it('keeps canonical mood consistent over scene beats and scoped to story',()=>{
  for(const s of chapter.scenes){
   for(const [index,b] of s.beats!.entries()){
    const cue=cueForScene('last-online',s,getScenePresentation(s,b),index);
    const warm=['s2e2_16','s2e2_17','s2e2_18'].includes(s.id);
    const neutral=['s2e2_01','s2e2_01_context','s2e2_04','s2e2_05','s2e2_13','s2e2_14','s2e2_15','s2e2_15_restore'].includes(s.id);
    expect(cue.music).toBe(warm?'mood-warm':neutral?'last-online':'mood-mystery');
   }
  }
  expect(cueForScene('midnight-pulse',chapter.scenes[0],{}).music).toBe('midnight');
 });
 it('one-shot sound is only on authored events and not repeated on adjacent lines',()=>{
  const authored:Record<string,Record<number,string>>={'s2e2_01':{1:'phone'},'s2e2_04':{0:'phone'},'s2e2_13':{0:'typing'},'s2e2_14':{1:'phone'},'s2e2_15':{1:'phone'},'s2e2_17':{4:'phone'},'s2e2_30':{0:'phone'},'s2e2_31_junho':{0:'phone',2:'phone'},'s2e2_31_taeyun':{0:'phone',2:'phone'},'s2e2_31_self':{0:'phone',2:'phone'}};
  for(const s of chapter.scenes) for(const [index,b] of s.beats!.entries()){
   const p=getScenePresentation(s,b);
   const sound=cueForScene('last-online',s,p,index).effect;
   expect(sound,s.id+':'+index).toBe(authored[s.id]?.[index]);
  }
  const terrace=chapter.scenes.find(s=>s.id==='s2e2_18')!;
  expect(terrace.beats!.map((b,i)=>cueForScene('last-online',terrace,getScenePresentation(terrace,b),i).ambient)).toEqual([undefined,undefined,undefined,undefined]);
 });
});
