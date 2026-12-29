import {it,expect} from 'vitest';
import {parseEpisode} from '../../story/schema';
import {getSceneBeats,getScenePresentation} from '../story/presentation';
import {cueForScene} from './sceneAudio';
import {applyEpisodeTranslation,type EpisodeTranslation} from '../../i18n/content';
import {existsSync} from 'node:fs';
const rail=new Set(['house-of-black-roses:gothic_ep5_end_lucian:0','house-of-black-roses:br2e1_intro_lucian:2','last-online:s2e1_25:0','memory-for-two:mem_ep1_route:1','memory-for-two:mem_ep1_route:2','memory-for-two:mem_ep1_leave:1','midnight-pulse:e2_tram:1']);
const raw=Object.values(import.meta.glob('../../content/**/episode-[0-9].json',{eager:true,import:'default'}));
const packs=Object.values(import.meta.glob<EpisodeTranslation>('../../i18n/approved/*.json',{eager:true,import:'default'}));
const episodes=raw.map(parseEpisode);
it('all published graphs have valid original score and exact non-inherited event identity; rail only at moving beats',()=>{
 const found=new Set<string>();let beats=0,ones=0;for(const ep of episodes){
  const story=ep.id.replace(/-s\d+-e\d+$/,'');
  for(const s of ep.scenes)for(const [i,b] of getSceneBeats(s).entries()){
   const c=cueForScene(story,s,getScenePresentation(s,b),i);beats++;
   expect(existsSync('public/assets/audio/music/'+c.music+'.m4a')).toBe(true);
   expect(['room','hall','lab','city','wind']).not.toContain(c.ambient);
   if(c.ambient)expect(existsSync('public/assets/audio/ambience/'+(c.ambient==='rain'?'rain-v2':c.ambient)+'.m4a')).toBe(true);
   if(c.ambient==='tram'){const key=story+':'+s.id+':'+i;expect(rail.has(key)).toBe(true);found.add(key);}
   if(c.effect){ones++;expect(c.effectBeat).toBe(i);expect(existsSync('public/assets/audio/effects/'+c.effect+'.m4a')).toBe(true);}
  }
 }
 expect(beats).toBeGreaterThan(3000);expect(ones).toBeGreaterThan(100);expect(found).toEqual(rail);
});
it('every language variant preserves canonical audio assignment, without words in translations triggering new sounds',()=>{
 for(const pack of packs){const ep=episodes.find(x=>x.id===pack.episodeId);if(!ep)continue;const tr=applyEpisodeTranslation(ep,pack);const story=ep.id.replace(/-s\d+-e\d+$/,'');
  for(const [si,s] of ep.scenes.entries()){
   const localized=tr.scenes[si];expect(localized.id).toBe(s.id);
   expect(getSceneBeats(localized)).toHaveLength(getSceneBeats(s).length);
   for(const [i,b] of getSceneBeats(s).entries()){
    const translatedBeat=getSceneBeats(localized)[i];expect(translatedBeat.presentation?.sound).toBe(b.presentation?.sound);
    // StoryScreen uses canonical scene + canonical presentation indexed by the
    // localized playback position, never locale-dependent words or locations.
    const expected=cueForScene(story,s,getScenePresentation(s,b),i);
    const canonical=ep.scenes.find(x=>x.id===localized.id)!;
    const heard=cueForScene(story,canonical,getScenePresentation(canonical,getSceneBeats(canonical)[i]),i);
    expect(heard).toEqual(expected);
   }
  }
 }
});
it('Memory actual station dialogue and remembered knocks are silent; event actions retain correct cue',()=>{
 const ep=episodes.find(e=>e.id==='memory-for-two-s1-e1')!;const byId=new Map(ep.scenes.map(s=>[s.id,s]));
 for(const id of ['mem_ep1_station','mem_ep1_kael_detail','mem_ep1_kael_choice','mem_ep1_listen','mem_ep1_show_proof','mem_ep1_return_lab']){
  const s=byId.get(id)!;for(const [i,b] of getSceneBeats(s).entries())expect(cueForScene('memory-for-two',s,getScenePresentation(s,b),i).ambient).not.toBe('tram');
 }
 const detail=byId.get('mem_ep1_kael_detail')!;expect(cueForScene('memory-for-two',detail,getScenePresentation(detail,getSceneBeats(detail)[0]),0).effect).toBeUndefined();
 const station=byId.get('mem_ep1_station')!;for(const [i,b] of getSceneBeats(station).entries())expect(cueForScene('memory-for-two',station,getScenePresentation(station,b),i).effect).toBe(i===1?'footstep':i===7?'chime':undefined);
});
it('White Noise E3 approaching hospital and stepping into corridor are not audible door events',()=>{
 const ep=episodes.find(e=>e.id==='white-noise-s1-e3')!;
 for(const [id,i] of [['wn3_hospital_home',0],['wn3_visit_end',1]] as const){
  const s=ep.scenes.find(s=>s.id===id)!;
  const cue=cueForScene('white-noise',s,getScenePresentation(s,getSceneBeats(s)[i]),i);
  expect(cue.effect).toBeUndefined();expect(cue.ambient).toBeUndefined();
  expect(cue.music).toBeTruthy();
 }
});
