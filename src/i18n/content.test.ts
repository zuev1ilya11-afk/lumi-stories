import {describe,it,expect} from 'vitest';
import {extractEpisodeStrings,applyEpisodeTranslation} from './content';
import {getStoryRuntime} from '../story/stories';
describe('episode localization',()=>{
 const original=getStoryRuntime('last-online').firstEpisode;
 const strings=extractEpisodeStrings(original);
 const translated=Object.fromEntries(Object.entries(strings).map(([k,v])=>[k,'EN '+v]));
 it('preserves canonical choices, IDs, effects, transitions and original source',()=>{
  const result=applyEpisodeTranslation(original,{episodeId:original.id,strings:translated});
  expect(result.title).toBe('EN '+original.title);
  expect(result.startSceneId).toBe(original.startSceneId);
  expect(result.scenes.map(s=>s.id)).toEqual(original.scenes.map(s=>s.id));
  expect(result.scenes.map(s=>s.transitions)).toEqual(original.scenes.map(s=>s.transitions));
  expect(result.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c)).toEqual(original.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c));
  expect(extractEpisodeStrings(original)).toEqual(strings);
 });
 it('rejects a partial translation or an attempt to alter non-display fields',()=>{
  expect(()=>applyEpisodeTranslation(original,{episodeId:original.id,strings:{title:'Title'}})).toThrow('Translation field set mismatch');
  expect(()=>applyEpisodeTranslation(original,{episodeId:original.id,strings:{...translated,startSceneId:'other'}})).toThrow('Translation field set mismatch');
  expect(()=>applyEpisodeTranslation(original,{episodeId:'other',strings:translated})).toThrow('identity mismatch');
 });
});
