import {describe,it,expect} from 'vitest';import {existsSync} from 'node:fs';import {getScenePresentation} from '../features/story/presentation';import {parseEpisode} from './schema';import s1e1 from '../content/last-online/season-1/episode-1.json';import s1e2 from '../content/last-online/season-1/episode-2.json';import s1e3 from '../content/last-online/season-1/episode-3.json';import s1e4 from '../content/last-online/season-1/episode-4.json';import s1e5 from '../content/last-online/season-1/episode-5.json';import s2e1 from '../content/last-online/season-2/episode-1.json';
const episodes=[s1e1,s1e2,s1e3,s1e4,s1e5,s2e1].map(parseEpisode);const all=episodes.flatMap(e=>e.scenes);const p=(id:string,i:number)=>{const s=all.find(s=>s.id===id)!;return getScenePresentation(s,s.beats![i])};
describe('Last Online published scene visual continuity',()=>{
 it('shows the named Mina/Han speakers and fixes actual missing actors',()=>{
  for(const i of [3,4,5]) expect(p('ep2_archive_mina',i).characters?.map(c=>c.id)).toEqual(['lera','mina']);
  for(const [id,i,actor] of [['ep2_archive_permission',1,'han'],['ep2_archive_permission',3,'han'],['ep2_archive_deep',2,'han'],['ep2_card_choice',2,'mina']] as const)expect(p(id,i).characters?.some(c=>c.id===actor)).toBe(true);
  expect(p('ep2_archive_permission',2).cg).toContain('canon-han-archive.webp');expect(p('ep3_stop_argument',1).cg).toContain('canon-lift-trio.webp');expect(p('ep1_building',2).cg).toContain('canon-suitcase-threshold.webp');
 });
 it('addresses direct in-frame speaker mismatches without inserting remote calls into local scenes',()=>{
  const names:Record<string,string>={'Лера':'lera','Кан Джунхо':'junho','Джунхо':'junho','Тэюн':'taeyun','Мина':'mina','Хан':'han'};
  for(const s of all)if(s.kind!=='message')for(const [i,b] of (s.beats??[]).entries()){
   const v=getScenePresentation(s,b),speaker=b.speaker??'';const id=names[speaker];if(id&&!v.cg)expect(v.characters?.some(c=>c.id===id),`${s.id}:${i}:${speaker}`).toBe(true);
  }
  for(const i of [2,3,5]) expect(p('ep2_junho_close',i).cg).toContain('junho-car-call.webp');
  expect(p('ep2_junho_close',4).characters?.map(c=>c.id)).toEqual(['lera','taeyun']);
 });
 it('keeps every actual authored visual reference available and never holds exactly the same shot 6 consecutive beats',()=>{
  let beatCount=0;for(const s of all){let prev='',run=0;for(const b of s.beats??[]){beatCount++;const v=getScenePresentation(s,b),bg=v.cg??b.background??s.background;const actors=v.cg?[]:v.characters??[];const key=JSON.stringify([bg,actors.map(a=>[a.src,a.position,a.depth])]);if(bg)expect(existsSync('public/'+bg),`${s.id}:${bg}`).toBe(true);for(const a of actors)expect(existsSync('public/'+a.src),`${s.id}:${a.src}`).toBe(true);run=prev===key?run+1:1;prev=key;if(s.kind!=='message')expect(run,s.id).toBeLessThan(6);}}
  expect(beatCount).toBe(1116);
 });
});
describe('Last Online physical continuity',()=>{
 it('uses shared physically grounded CGs rather than the seven confirmed furniture collision stacks',()=>{
  for(const i of [0,1,2,3,4]){expect(p('ep2_mina',i).cg).toMatch(/\/visual-qa\/cafe-/);expect(p('ep2_mina',i).characters).toEqual([]);}
  for(const i of [0,3]){expect(p('ep3_mina_evening',i).cg).toMatch(/\/visual-qa\/room-mina-/);expect(p('ep3_mina_evening',i).characters).toEqual([]);}
  expect(p('ep3_mina_evening',3).cg).toContain('room-mina-mandarin.webp');
  expect(p('ep2_mina',0).cg).toContain('cafe-badge.webp');
 });
 it('keeps canonical prop actions and grounded seat/desk staging at the exact scripted beats',()=>{
  for(const [scene,i,cg] of [['ep2_event',3,'event-han-call-sheet'],['ep2_photo_refuse',2,'practice-coat-chair'],['ep2_photo_refuse',4,'practice-distance-chair'],['ep3_mina_archive',3,'cafe-notebook'],['ep3_mina_other',3,'cafe-lera-cup'],['ep3_keep_evidence',3,'canon-archive-mina-seated'],['ep3_breathing',0,'room-phone-rest'],['ep5_archive_arrival',1,'canon-e5-archive-seated'],['ep5_junho_romance',0,'canon-e5-junho-seated'],['ep5_taeyun_romance',0,'e5-taeyun-cups'],['ep5_taeyun_romance',3,'e5-taeyun-share-cup'],['ep5_self_epilogue',0,'e5-self-papers']] as const)expect(p(scene,i).cg,scene).toContain(cg+'.webp');
 });
});
