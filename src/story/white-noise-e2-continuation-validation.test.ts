// @vitest-environment node
import {describe,it,expect} from 'vitest';
import raw from '../content/white-noise/season-2/episode-2.json';
import {parseEpisode} from './schema';
import {enumeratePaths,validateEpisode} from './validator';

describe('White Noise season 2 chapter 2: recovery is never a completion',()=>{
 const original=parseEpisode(raw);
 it('keeps the zero-context route blocked, while complete contexts reach the actual ending',()=>{
   const paths=enumeratePaths(original,{flags:{},junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0});
   expect(paths).toHaveLength(1);
   expect(paths[0].terminal).toBe(false);
   expect(paths[0].sceneIds.at(-1)).toBe('wn_s2e2_context_hold');
   expect(validateEpisode(original)).toEqual([]);
 });
 it('rejects a recovery scene if it grants completion',()=>{
   const e=structuredClone(original);
   e.scenes.find(s=>s.id==='wn_s2e2_context_hold')!.kind='terminal';
   expect(validateEpisode(e).some(i=>i.code==='NON_TERMINATING_PATH')).toBe(true);
 });
 it('rejects routing a confirmed photo decision to recovery',()=>{
   const e=structuredClone(original);
   e.scenes.find(s=>s.id==='wn_s2e2_admission')!.transitions![1].nextSceneId='wn_s2e2_context_hold';
   expect(validateEpisode(e).some(i=>i.code==='NON_TERMINATING_PATH')).toBe(true);
 });
 it('rejects a missing contact guard even when the remaining routes end',()=>{
   const e=structuredClone(original);
   e.scenes.find(s=>s.id==='wn_s2e2_call-gate')!.nextSceneId='wn_s2e2_end';
   expect(validateEpisode(e).some(i=>i.code==='NON_TERMINATING_PATH')).toBe(true);
 });
});
