import {describe,it,expect} from 'vitest';
import {getStoryRuntime,getStoryEpisode,storyIdForEpisode} from '../story/stories';
import {extractEpisodeStrings,applyEpisodeTranslation,type EpisodeTranslation} from './content';
describe('editorial preview completeness',()=>{
 const approved=import.meta.glob<EpisodeTranslation>('./approved/*.json',{eager:true,import:'default'});
 const previews=import.meta.glob<EpisodeTranslation>('./preview/*.json',{eager:true,import:'default'});
 const packs=Object.keys(approved).length?approved:previews;
 if(Object.keys(approved).length)it('release contains all 33 language packs',()=>expect(Object.keys(approved)).toHaveLength(33));
 it('source graph count is stable',()=>expect(getStoryRuntime('last-online').firstEpisode.scenes.length).toBe(44));
 for(const [path,pack] of Object.entries(packs)){
  it(path+' preserves all canonical graph and text field IDs',()=>{
   const source=getStoryEpisode(storyIdForEpisode(pack.episodeId),pack.episodeId);
   const variant=applyEpisodeTranslation(source,pack);
   expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(source)).sort());
   expect(variant.scenes.map(s=>s.id)).toEqual(source.scenes.map(s=>s.id));
   expect(variant.scenes.map(s=>s.transitions)).toEqual(source.scenes.map(s=>s.transitions));
   expect(variant.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c)).toEqual(source.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c));
   expect(Object.values(pack.strings).every(s=>!/[А-Яа-яЁё]/u.test(s))).toBe(true);
  })
 }
});
