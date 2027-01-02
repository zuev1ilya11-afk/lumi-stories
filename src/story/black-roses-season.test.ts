// @vitest-environment node
import {existsSync} from 'node:fs';
import {expect,it} from 'vitest';
import {getStoryRuntime} from './stories';
import {enumeratePaths,validateEpisode} from './validator';
import {getAvailableChoices} from './engine';
import {getScenePresentation} from '../features/story/presentation';
import {EPISODE_RECAPS} from '../features/shell/episodeRecaps';
import {EPISODE_REWIND_TARGETS} from '../../supabase/functions/lumi-api/rewind-targets';
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
const story=()=>getStoryRuntime('house-of-black-roses');
it('publishes the entire five-episode season with matching recap and replay targets',()=>{
 const episodes=story().episodes;
 expect(episodes).toHaveLength(5);
 for(const [index,e] of episodes.entries()){
  expect(e.id).toBe('house-of-black-roses-s1-e'+(index+1));
  expect(validateEpisode(e)).toEqual([]);
  const target=EPISODE_REWIND_TARGETS[e.id as keyof typeof EPISODE_REWIND_TARGETS];
  expect(target).toMatchObject({storyId:'house-of-black-roses',seasonId:'season-1',index,startSceneId:e.startSceneId});
  expect([...target.terminalSceneIds].sort()).toEqual(e.scenes.filter(s=>s.kind==='terminal').map(s=>s.id).sort());
  expect(EPISODE_RECAPS[e.id as keyof typeof EPISODE_RECAPS].points.length).toBeGreaterThanOrEqual(5);
 }
});
it('every new chapter offers a full original narrative with several decisions and actual authored art',()=>{
 for(const e of story().episodes.slice(2)){
  expect(e.scenes.filter(s=>s.choices?.length).length).toBeGreaterThanOrEqual(4);
  expect(e.scenes.length).toBeGreaterThanOrEqual(25);
  for(const s of e.scenes) for(const b of s.beats??[]){
   expect(b.text.length).toBeLessThanOrEqual(320);
   const art=getScenePresentation(s,b).cg!;
   expect(art).toMatch(/^assets\/house-of-black-roses\//);
   expect(existsSync('public/'+art),art).toBe(true);
  }
  const paths=enumeratePaths(e,zero);
  expect(paths.length).toBeGreaterThan(10);
  expect(paths.every(p=>p.terminal)).toBe(true);
  for(const p of paths){
   const count=p.sceneIds.flatMap(id=>e.scenes.find(s=>s.id===id)!.beats??[]).map(b=>b.text).join(' ').split(/\s+/).length;
   expect(count).toBeGreaterThanOrEqual(600);
  }
 }
 expect(story().episodes.slice(2)).toHaveLength(3);
});
it('different relationship and evidence histories unlock distinct finales with a safe independent choice',()=>{
 const final=story().episodes[4];expect(final).toBeDefined();
 const choice=final.scenes.find(s=>s.id==='gothic_ep5_final_choice')!;
 const low=getAvailableChoices(choice,zero).map(c=>c.id);
 expect(low).toContain('gothic_final_self');
 expect(low).not.toContain('gothic_final_adrian');
 expect(low).not.toContain('gothic_final_lucian');
 const high={...zero,junhoScore:10,taeyunScore:10,truthScore:15,flags:{gothic_ep4_release_proof:true,gothic_ep4_crow_proof:true}};
 expect(getAvailableChoices(choice,high).map(c=>c.id)).toEqual(['gothic_final_self','gothic_final_adrian','gothic_final_lucian','gothic_final_house']);
 const terminals=final.scenes.filter(s=>s.kind==='terminal');
 const routes=enumeratePaths(final,high);
 expect(new Set(routes.map(p=>p.sceneIds.at(-1)))).toEqual(new Set(terminals.map(s=>s.id)));
 expect(terminals).toHaveLength(4);
 expect(routes.every(p=>p.terminal)).toBe(true);
});

it('new portrait art checksums match the reviewed manifest',async()=>{
 const {readFileSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const entries=JSON.parse(readFileSync('docs/house-of-black-roses/art-manifest.json','utf8')) as {file:string;bytes:number;sha256:string}[];
 const fresh=entries.filter(x=>/house-of-black-roses\/ep[345]\//.test(x.file));
 expect(fresh).toHaveLength(12);
 for(const x of fresh){const b=readFileSync(x.file);expect(b.length).toBe(x.bytes);expect(createHash('sha256').update(b).digest('hex')).toBe(x.sha256);}
});
