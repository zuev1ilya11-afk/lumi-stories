import {describe,it,expect} from 'vitest';
import raw from '../../content/house-of-black-roses/season-2/episode-2.json';
import authored from './authored/house-of-black-roses.json';
import {parseEpisode} from '../../story/schema';
import {getScenePresentation,getSceneBeats} from '../story/presentation';
import {cueForScene,correctVisualWeather} from './sceneAudio';
const ep=parseEpisode(raw),story='house-of-black-roses';
const warm=new Set(['br2e2_adrian','br2e2_adrian_dance_result','br2e2_adrian_kiss_result','br2e2_adrian_continue_result','br2e2_adrian_space_result','br2e2_lucian','br2e2_lucian_close_result','br2e2_lucian_kiss_result','br2e2_lucian_continue_result','br2e2_lucian_truth_result','br2e2_adrian_room','br2e2_adrian_room_yes','br2e2_adrian_wake','br2e2_adrian_room_decline','br2e2_lucian_room','br2e2_lucian_room_yes','br2e2_lucian_morning','br2e2_lucian_room_decline','br2e2_morning_alone']);
describe('Black Roses S2E2 authored audio release',()=>{
 it('gives every exact scene and beat an authored ambient and appropriate original score',()=>{
  let count=0;for(const s of ep.scenes){const entry=(authored.scenes as Record<string,{ambient?:string|null;ambientBeats?:Record<string,string|null>;beats?:Record<string,string|null>}>)[s.id];expect(entry?.ambient,s.id).toBeTruthy();for(const [i,b] of getSceneBeats(s).entries()){const p=getScenePresentation(s,b);const cue=cueForScene(story,s,p,i);expect(cue.music,s.id).toBe(warm.has(s.id)?'mood-warm':'mood-mystery');const authoredAmbient=entry.ambientBeats&&Object.hasOwn(entry.ambientBeats,String(i))?entry.ambientBeats[String(i)]:entry.ambient;expect(cue.ambient,s.id+':'+i).toBe(authoredAmbient===null||['room','hall','lab','city','wind'].includes(authoredAmbient??'')?undefined:authoredAmbient);const authoredEffect=entry.beats?.[String(i)];expect(cue.effect,s.id+':'+i).toBe(authoredEffect??undefined);if(cue.ambient==='rain-indoor')expect(correctVisualWeather(p,cue.ambient).ambient).not.toBe('rain');count++;}for(const [index]of Object.entries(entry.beats??{}))expect(Number(index)).toBeLessThan(getSceneBeats(s).length);}
  expect(count).toBe(120);
 });
 it('keeps indoor hallway rain muffled, outside rain distinct, and clocks/calls synchronized',()=>{
  const cue=(id:string,i=0)=>{const s=ep.scenes.find(s=>s.id===id)!;return cueForScene(story,s,getScenePresentation(s,getSceneBeats(s)[i]),i)};
  expect(cue('br2e2_adrian_room')).toMatchObject({music:'mood-warm'});expect(cue('br2e2_adrian_room').ambient).toBeUndefined();
  expect(cue('br2e2_adrian_wake')).toMatchObject({music:'mood-warm'});expect(cue('br2e2_adrian_wake').ambient).toBeUndefined();
  expect(cue('br2e2_adrian_room_yes',2)).toMatchObject({effect:'door'});
  expect(cue('br2e2_lucian_room_yes',2)).toMatchObject({effect:'door'});
  expect(cue('br2e2_lucian_room')).toMatchObject({music:'mood-warm',ambient:'rain-indoor'});
  expect(cue('br2e2_lucian_morning')).toMatchObject({music:'mood-warm'});expect(cue('br2e2_lucian_morning').ambient).toBeUndefined();
  expect(cue('br2e2_adrian_space_result')).toMatchObject({music:'mood-warm',ambient:'rain'});
  expect(cue('br2e2_passage_gate')).toMatchObject({ambient:'rain-indoor',effect:'tick'});
  expect(cue('br2e2_vault')).toMatchObject({ambient:'rain-indoor',effect:'tick'});
  expect(cue('br2e2_break_result')).toMatchObject({ambient:'rain-indoor',effect:'click'});
  expect(cue('br2e2_deadline',0).effect).toBe('phone');expect(cue('br2e2_deadline',1).effect).toBeUndefined(); // Isabelle's line continues the same event, not another ping.
  expect(cue('br2e2_escape_gate').effect).toBe('door-footsteps');
  expect(cue('br2e2_cliff',0).effect).toBeUndefined();expect(cue('br2e2_cliff',1).effect).toBeUndefined();expect(cue('br2e2_cliff',2).effect).toBe('phone');
 });
});
