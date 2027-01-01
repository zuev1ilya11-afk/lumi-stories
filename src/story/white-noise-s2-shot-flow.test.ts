import {describe,expect,it} from 'vitest';
import {shotRuns} from '../../scripts/reader-shot-runs';
import episode from '../content/white-noise/season-2/episode-1.json';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

describe('White Noise, S2E1: continuous shot review',()=>{
 it('traces pictures through choices, conditions, and joins, ignoring camera-only changes',()=>{
  const item=(id:string,cg:string)=>({id,kind:'narrative',presentation:{cg}});
  const samples=[
   {...item('a','1'),choices:[{nextSceneId:'b'},{nextSceneId:'x'}]},
   {...item('b','1'),transitions:[{nextSceneId:'c'}]},
   {...item('c','1'),presentation:{cg:'1',motion:'push-in'}},
   {...item('x','2'),nextSceneId:'y'}, {...item('y','1'),nextSceneId:'z'},item('z','2')
  ];
  expect(shotRuns({scenes:samples})).toEqual({three:[['a:0','b:0','c:0']],alternating:[['a:0','x:0','y:0','z:0']]});
 });
 it('never sends the reader back to either defective desk; at least 53 genuinely distinct pictures',()=>{
  const frames=episode.scenes.flatMap(s=>s.beats.map(b=>b.presentation.cg));
  expect(episode.scenes).toHaveLength(79);expect(frames).toHaveLength(152);
  expect(frames.some(s=>/\/(evening-desk|evening-gates)\.webp$/.test(s))).toBe(false);
  const bytes=new Map([...new Set(frames)].map(f=>[f,createHash('sha256').update(readFileSync('public/'+f)).digest('hex')]));
  expect(new Set(bytes.values()).size).toBeGreaterThanOrEqual(53);
  const picturePaths={scenes:episode.scenes.map(s=>({...s,beats:s.beats.map(b=>({...b,presentation:{cg:bytes.get(b.presentation.cg)}}))}))};
  expect(shotRuns(picturePaths)).toEqual({three:[],alternating:[]});
  expect(episode.scenes.find(s=>s.id==='wn_s2e1_plan')?.beats[0].presentation.cg).toMatch(/\/eve-return\.webp$/);
  expect(episode.scenes.find(s=>s.id==='wn_s2e1_editor_end')?.beats[3].presentation.cg).toMatch(/\/eve-gates\.webp$/);
 });
});
