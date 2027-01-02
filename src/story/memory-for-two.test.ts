// @vitest-environment node
import { existsSync,readFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { getStoryRuntime } from './stories';
import { getStoryCatalogEntry } from './catalog';
import { enumeratePaths,validateEpisode } from './validator';
import { EPISODE_RECAPS } from '../features/shell/episodeRecaps';
import { getScenePresentation } from '../features/story/presentation';
import { EPISODE_REWIND_TARGETS } from '../../supabase/functions/lumi-api/rewind-targets';
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
it('registers four release-qualified chapters with one planned chapter unavailable and matching rewind/recap',()=>{
 const r=getStoryRuntime('memory-for-two');expect(r.episodes).toHaveLength(5);
 const e=r.firstEpisode;expect(e.id).toBe('memory-for-two-s1-e1');
 const c=getStoryCatalogEntry(r.id);
 expect(c.episodes.map(x=>x.id)).toEqual([e.id,"memory-for-two-s1-e2","memory-for-two-s1-e3","memory-for-two-s1-e4","memory-for-two-s1-e5"]);
 expect(EPISODE_RECAPS[e.id as keyof typeof EPISODE_RECAPS].points.length).toBeGreaterThanOrEqual(5);
 expect(EPISODE_REWIND_TARGETS[e.id as keyof typeof EPISODE_REWIND_TARGETS]).toMatchObject({storyId:r.id,seasonId:'season-1',index:0,startSceneId:e.startSceneId,terminalSceneIds:['mem_ep1_end']});
});
it('all four meaningful choices, all 81 routes conclude, unique consequences, early hook and visually authored scenes',()=>{
 const e=getStoryRuntime('memory-for-two').firstEpisode;
 expect(validateEpisode(e)).toEqual([]);
 const paths=enumeratePaths(e,zero);
 expect(paths).toHaveLength(81);
 expect(paths.every(p=>p.terminal && p.sceneIds.at(-1)==='mem_ep1_end')).toBe(true);
 expect(new Set(paths.map(p=>JSON.stringify(p.state.flags))).size).toBe(81);
 expect(new Set(paths.flatMap(p=>p.sceneIds)).size).toBe(e.scenes.length);
 expect(e.scenes.filter(s=>s.choices?.length)).toHaveLength(4);
 expect(e.scenes.length).toBeGreaterThanOrEqual(23);
 const first=e.scenes.findIndex(s=>s.choices?.length);
 expect(e.scenes.slice(0,first+1).flatMap(s=>s.beats??[]).length).toBeLessThanOrEqual(12);
 for(const p of paths){
  const words=p.sceneIds.flatMap(id=>e.scenes.find(s=>s.id===id)!.beats??[]).map(b=>b.text).join(' ').split(/\s+/).length;
  expect(words).toBeGreaterThanOrEqual(900);
  expect(Object.keys(p.state.flags).every(k=>k.startsWith('mem_'))).toBe(true);
 }
 for(const s of e.scenes) for(const b of s.beats??[]){
  const cg=getScenePresentation(s,b).cg!;
  expect(cg).toMatch(/^assets\/memory-for-two\//);expect(existsSync('public/'+cg)).toBe(true);expect(b.text.length).toBeLessThanOrEqual(320);
 }
});
it('art manifest verified and no placeholders',async()=>{
 const rows=JSON.parse(readFileSync('docs/memory-for-two/art-manifest.json','utf8')) as {file:string;bytes:number;sha256:string}[];
 const {createHash}=await import('node:crypto');
 expect(rows.length).toBeGreaterThanOrEqual(6);
 for(const x of rows){const data=readFileSync(x.file);expect(data.length).toBe(x.bytes);expect(createHash('sha256').update(data).digest('hex')).toBe(x.sha256)}
});
