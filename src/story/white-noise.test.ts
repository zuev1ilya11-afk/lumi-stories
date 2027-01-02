import {describe,it,expect} from 'vitest';
import {existsSync} from 'node:fs';
import {getStoryRuntime} from './stories';
import {getStoryCatalogEntry} from './catalog';
import {validateEpisode,enumeratePaths} from './validator';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../i18n/content';
import {createRereadSession} from '../progress/reread';
import {progressFromDto} from '../progress/model';
import {validWhiteNoiseProgress} from '../../supabase/functions/lumi-api/routes/progress.ts';
import {saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog.ts';
import en from '../i18n/approved/white-noise-s1-e1.en.json';
import de from '../i18n/approved/white-noise-s1-e1.de.json';
import ko from '../i18n/approved/white-noise-s1-e1.ko.json';
const story=getStoryRuntime('white-noise'),e=story.firstEpisode;
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
describe('White Noise premiere',()=>{
 it('exposes two published chapters and a season checkout contract',()=>{
  expect(story.episodes.map(episode=>episode.id)).toEqual(['white-noise-s1-e1','white-noise-s1-e2','white-noise-s1-e3','white-noise-s1-e4','white-noise-s1-e5','white-noise-s1-e6','white-noise-s1-e7']);expect(getStoryCatalogEntry(story.id).episodes.filter(x=>x.id)).toHaveLength(7);
  expect(getStoryCatalogEntry(story.id).episodes).toHaveLength(7);expect(saleReady(story.id,'season-1')).toBe(true);
 });
 it('all 162 distinct routes reach terminal and carry five exact decisions',()=>{
  expect(validateEpisode(e)).toEqual([]);
  const paths=enumeratePaths(e,zero);
  expect(paths).toHaveLength(162);expect(new Set(paths.flatMap(p=>p.sceneIds)).size).toBe(e.scenes.length);
  expect(paths.every(p=>p.terminal&&p.sceneIds.at(-1)==='wn_end'&&Object.keys(p.state.flags).length===5)).toBe(true);
  expect(new Set(paths.map(p=>JSON.stringify(p.state.flags))).size).toBe(162);
  expect(paths.every(p=> validWhiteNoiseProgress({...p.state,storyId:'white-noise',seasonId:'season-1',episodeId:e.id,sceneId:'wn_end'}))).toBe(true);
 });
 it('preserves canonical choices and prevents changing them during reread',async()=>{
  for(const path of enumeratePaths(e,zero)){
   const progress=progressFromDto({storyId:story.id,seasonId:story.seasonId,episodeId:e.id,sceneId:'wn_end',...path.state,updatedAt:'2026-12-29T00:00:00Z'},e);
   const session=createRereadSession(story,progress);
   expect(session.episodes).toHaveLength(1);
   for(const sceneId of path.sceneIds.slice(0,-1)){
    expect(session.machine.current().sceneId).toBe(sceneId);
    const choice=session.chosenChoiceId(session.machine.current());
    if(choice){
     await expect(session.machine.choose('fake')).rejects.toThrow('CANONICAL_CHOICE_LOCKED');
     await session.machine.choose(choice);
    }else await session.machine.advance();
   }
   expect(session.machine.current().sceneId).toBe('wn_end');
  }
 });
 it('guards future episodes, invented scenes, impossible flags and incomplete ending',()=>{
  const base={...zero,storyId:'white-noise',seasonId:'season-1',episodeId:e.id,sceneId:e.startSceneId};
  expect(validWhiteNoiseProgress(base)).toBe(true);
  expect(validWhiteNoiseProgress({...base,episodeId:'white-noise-s1-e2'})).toBe(false);
  expect(validWhiteNoiseProgress({...base,sceneId:'fake'})).toBe(false);
  expect(validWhiteNoiseProgress({...base,flags:{wn_c1:'C'}})).toBe(false);
  expect(validWhiteNoiseProgress({...base,sceneId:'wn_end'})).toBe(false);
 });
 it('every scene and beat has a local CG asset',()=>{
  const refs=e.scenes.flatMap(s=>[s.presentation?.cg,...(s.beats??[]).map(b=>b.presentation?.cg)]);
  expect(refs.every(x=>x&&existsSync('public/'+x))).toBe(true);
  expect(new Set(refs).size).toBeGreaterThanOrEqual(17);
 });
 for(const pack of [en,de,ko])it('localizes '+pack.language+' without route or flags changes',()=>{
  const v=applyEpisodeTranslation(e,pack);
  expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(e)).sort());
  expect(v.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c)).toEqual(e.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c));
  expect(Object.values(pack.strings).every(s=>!/[А-Яа-яЁё]/u.test(s))).toBe(true);
 });
});
