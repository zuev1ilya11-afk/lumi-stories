import {describe,it,expect} from 'vitest';
import {existsSync} from 'node:fs';
import {getStoryRuntime} from './stories';
import {getStoryCatalogEntry} from './catalog';
import {validateEpisode,enumeratePaths} from './validator';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../i18n/content';
import {stageAtmosphere} from '../features/story/stageAtmosphere';
import en from '../i18n/approved/midnight-pulse-s1-e1.en.json';
import de from '../i18n/approved/midnight-pulse-s1-e1.de.json';
import ko from '../i18n/approved/midnight-pulse-s1-e1.ko.json';
const story=getStoryRuntime('midnight-pulse'),e=story.firstEpisode;
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
describe('Midnight Pulse first chapter',()=>{
 it('exposes two free pilot chapters without offering unopened chapters',()=>{
   expect(story.episodes).toHaveLength(2);
   const cat=getStoryCatalogEntry(story.id);expect(cat.pilot).toBe(true);
   expect(cat.episodes.filter(x=>x.id)).toHaveLength(2);
   expect(cat.episodes).toHaveLength(5);
 });
 it('keeps 40 scenes, 131 beats and 108 distinct reachable paths with durable choices',()=>{
   expect(validateEpisode(e)).toEqual([]);
   expect(e.scenes).toHaveLength(40);
   expect(e.scenes.reduce((n,s)=>n+(s.beats?.length??0),0)).toBe(131);
   const paths=enumeratePaths(e,zero);
   expect(paths).toHaveLength(108);
   expect(new Set(paths.flatMap(p=>p.sceneIds)).size).toBe(40);
   expect(paths.every(p=>p.terminal&&p.sceneIds.at(-1)==='reveal_end')).toBe(true);
   expect(new Set(paths.map(p=>JSON.stringify(p.state.flags))).size).toBe(108);
 });
 it('has real art for each scene and different artwork for three guide branches',()=>{
   const all=e.scenes.map(s=>s.presentation?.cg);
   expect(all.every(a=>a&&existsSync('public/'+a))).toBe(true);
   expect(new Set(all).size).toBeGreaterThanOrEqual(20);
   expect(new Set(e.scenes.filter(s=>['mara_path','pixie_path','noel_path'].includes(s.id)).map(s=>s.presentation?.cg)).size).toBe(3);
   expect(stageAtmosphere('assets/midnight-pulse/ep1/dancefloor.webp','none','wide','inside')).toBe('neon');
 });
 for(const pack of [en,de,ko])it('fully localizes '+pack.language+' without altering graph',()=>{
   const localized=applyEpisodeTranslation(e,pack);
   expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(e)).sort());
   expect(localized.scenes.map(s=>s.id)).toEqual(e.scenes.map(s=>s.id));
   expect(localized.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c)).toEqual(e.scenes.flatMap(s=>s.choices??[]).map(({text,...c})=>c));
   expect(Object.values(pack.strings).some(s=>/[А-Яа-яЁё]/u.test(s))).toBe(false);
 });
});
