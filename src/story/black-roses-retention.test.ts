// @vitest-environment node
import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEpisode} from './schema';
import {getScenePresentation} from '../features/story/presentation';
import {extractEpisodeStrings} from '../i18n/content';
const raws=Array.from({length:5},(_,i)=>readFileSync('src/content/house-of-black-roses/season-1/episode-'+(i+1)+'.json'));
const episodes=raws.map(raw=>parseEpisode(JSON.parse(raw.toString())));
const art=(e:number,id:string,beat:number)=>{const s=episodes[e-1].scenes.find(s=>s.id==='gothic_ep'+e+'_'+id)!;return getScenePresentation(s,s.beats![beat]).cg!};
it('keeps new expressive reaction frames bound to matching moments and with verified files',()=>{
 const rows=JSON.parse(readFileSync('docs/house-of-black-roses/reader-retention-art-manifest.json','utf8')) as {file:string;bytes:number;sha256:string}[];
 const used=new Set(episodes.flatMap(e=>e.scenes.flatMap(s=>s.beats!.map(b=>getScenePresentation(s,b).cg).filter(a=>a?.includes('/v1/reactions/')).map(a=>'public/'+a))));
 expect(rows).toHaveLength(7);
 expect(new Set(rows.map(r=>r.file))).toEqual(used);
 for(const r of rows){const data=readFileSync(r.file);expect(data.length).toBe(r.bytes);expect(createHash('sha256').update(data).digest('hex')).toBe(r.sha256);}
 expect(art(1,'voice',3)).toContain('evelyn-startled-bedroom');
 expect(art(2,'show_adrian',3)).toContain('adrian-grief-hall');
 expect(art(2,'isabel_confide',3)).toContain('isabel-worried-archive');
 expect(art(4,'crow_seen',1)).toContain('lucian-concerned-chapel');
 expect(art(3,'return_garden',2)).toContain('garden-after-rose');
 expect(art(3,'adrian_truth',2)).toContain('garden-confession');
 expect(art(5,'last_conversation',0)).toContain('mirror-persuasive');
 expect(art(5,'last_conversation',4)).toContain('ep5-mirror-choice');
});
it('does not expose the archive token or mirror road before the associated reveal',()=>{
 for(let i=0;i<6;i++)expect(art(2,'archive_room',i)).not.toContain('ep2-archive-detail');
 for(let i=0;i<4;i++)expect(art(5,'last_conversation',i)).not.toContain('ep5-mirror-choice');
 expect(art(3,'return_garden',0)).not.toContain('garden-rose');
});
it('allows purposeful motion and actual calm holds, including choice beats',()=>{
 for(const e of episodes){
  const motions=e.scenes.flatMap(s=>s.beats!.map(b=>getScenePresentation(s,b).motion));
  const active=motions.filter(m=>m!=='none').length;
  expect(active).toBeGreaterThan(motions.length*.25);
  expect(active).toBeLessThan(motions.length*.6);
  for(const s of e.scenes.filter(s=>s.choices?.length))expect(getScenePresentation(s,s.beats!.at(-1)).motion).toBe('none');
 }
});
it('binds all published language packs to the exact visually revised source without missing text keys',()=>{
 for(const [i,e] of episodes.entries())for(const lang of ['en','de','ko']){
  const pack=JSON.parse(readFileSync('src/i18n/approved/'+e.id+'.'+lang+'.json','utf8'));
  expect(pack.sourceSha256).toBe(createHash('sha256').update(raws[i]).digest('hex'));
  expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(extractEpisodeStrings(e)).sort());
 }
});
