import whiteNoiseS2E2Raw from '../content/white-noise/season-2/episode-2.json';
import whiteNoiseS2Raw from '../content/white-noise/season-2/episode-1.json';
import {describe,it,expect} from 'vitest';
import {getStoryRuntime,getStoryEpisode,storyIdForEpisode} from '../story/stories';
import {extractEpisodeStrings,applyEpisodeTranslation,type EpisodeTranslation} from './content';
import s2E4Raw from '../content/last-online/season-2/episode-4.json';
import s2E5Raw from '../content/last-online/season-2/episode-5.json';
import s2E3Raw from '../content/last-online/season-2/episode-3.json';
import s2Raw from '../content/last-online/season-2/episode-1.json';
import s2E2Raw from '../content/last-online/season-2/episode-2.json';
import rosesS2Raw from '../content/house-of-black-roses/season-2/episode-1.json';
import rosesS2E2Raw from '../content/house-of-black-roses/season-2/episode-2.json';
import rosesS2E3Raw from '../content/house-of-black-roses/season-2/episode-3.json';
import rosesS2E4Raw from '../content/house-of-black-roses/season-2/episode-4.json';
import rosesS2E5Raw from '../content/house-of-black-roses/season-2/episode-5.json';
import {parseEpisode} from '../story/schema';
describe('editorial preview completeness',()=>{
 const approved=import.meta.glob<EpisodeTranslation>('./approved/*.json',{eager:true,import:'default'});
 const previews=import.meta.glob<EpisodeTranslation>('./preview/*.json',{eager:true,import:'default'});
 const packs=Object.keys(approved).length?approved:previews;
 if(Object.keys(approved).length)it('release contains all 117 language packs',()=>{expect(Object.keys(approved)).toHaveLength(117);expect(Object.keys(approved).filter(k=>!k.includes('white-noise-s2-e2.'))).toHaveLength(114);expect(Object.keys(approved).filter(k=>!k.includes('white-noise-s2-e1.')&&!k.includes('white-noise-s2-e2.'))).toHaveLength(111)});
 it('source graph count is stable',()=>expect(getStoryRuntime('last-online').firstEpisode.scenes.length).toBe(44));
 for(const [path,pack] of Object.entries(packs)){
  it(path+' preserves all canonical graph and text field IDs',()=>{
   const source=pack.episodeId===whiteNoiseS2E2Raw.id?parseEpisode(whiteNoiseS2E2Raw):pack.episodeId===whiteNoiseS2Raw.id?parseEpisode(whiteNoiseS2Raw):pack.episodeId==='last-online-s2-e5'?parseEpisode(s2E5Raw):pack.episodeId==='last-online-s2-e4'?parseEpisode(s2E4Raw):pack.episodeId==='last-online-s2-e3'?parseEpisode(s2E3Raw):pack.episodeId==='house-of-black-roses-s2-e5'?parseEpisode(rosesS2E5Raw):pack.episodeId==='house-of-black-roses-s2-e4'?parseEpisode(rosesS2E4Raw):pack.episodeId==='house-of-black-roses-s2-e3'?parseEpisode(rosesS2E3Raw):pack.episodeId==='last-online-s2-e2'?parseEpisode(s2E2Raw):pack.episodeId==='last-online-s2-e1'?parseEpisode(s2Raw):pack.episodeId==='house-of-black-roses-s2-e1'?parseEpisode(rosesS2Raw):pack.episodeId==='house-of-black-roses-s2-e2'?parseEpisode(rosesS2E2Raw):getStoryEpisode(storyIdForEpisode(pack.episodeId),pack.episodeId);
   const variant=applyEpisodeTranslation(source,pack);
   expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(source)).sort());
   expect(variant.scenes.map(s=>s.id)).toEqual(source.scenes.map(s=>s.id));
   expect(variant.scenes.map(s=>s.transitions)).toEqual(source.scenes.map(s=>s.transitions));
   expect(variant.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c)).toEqual(source.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c));
   expect(Object.values(pack.strings).every(s=>!/[А-Яа-яЁё]/u.test(s))).toBe(true);
  })
 }
});
