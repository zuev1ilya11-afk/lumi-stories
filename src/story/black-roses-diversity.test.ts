// @vitest-environment node
import {expect,it} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEpisode} from './schema';
import {enumeratePaths} from './validator';
import {getScenePresentation} from '../features/story/presentation';
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
const expected=[
 '2c2eba86df0d80c00346f97b3b5ad3f18ef2634dc087593d9a68e0b04da36931',
 'c57be61905bed157f97014c31a050e7843e00ab0329304d21f5bf844e1424fc0',
 '90e20329ce9b1f5596f860550fc96cce1b5666ae155f406246c420471780368f',
 '57a8a457fea815e918ebbd5c092e22474823f2a6ab07df2cc4c3129d32fa1a2f',
 'ba57037af5dd89d85f0b089b47e8031f7847fa1895e859294c10bd9c089e64a5'
];
const epRaw=expected.map((_,i)=>JSON.parse(readFileSync('src/content/house-of-black-roses/season-1/episode-'+(i+1)+'.json','utf8')));
it('keeps every line, scene ID, choice, flag, condition and transition byte-equivalent to production excluding presentation',()=>{
 for(const [i,e] of epRaw.entries())expect(createHash('sha256').update(JSON.stringify(e,(k,v)=>k==='presentation'?undefined:v)).digest('hex')).toBe(expected[i]);
});
it('limits uninterrupted duplicate artwork along reachable paths in all five chapters',()=>{
 const limits=[5,7,7,7,7];
 for (const [i,r] of epRaw.entries()){
  const e=parseEpisode(r), byId=new Map(e.scenes.map(s=>[s.id,s]));
  const paths=enumeratePaths(e,zero);
  if(i===4)paths.push(...enumeratePaths(e,{...zero,junhoScore:10,taeyunScore:10,truthScore:15,flags:{gothic_ep4_release_proof:true,gothic_ep4_crow_proof:true}}));
  let max=0;
  for(const path of paths){
   expect(path.terminal).toBe(true);
   let last='',run=0;
   for(const id of path.sceneIds){
    const s=byId.get(id)!;
    for(const beat of s.beats??[{text:s.text}]){
     const key=getScenePresentation(s,beat).cg??beat.background??s.background??'';
     if(key===last)run++;else{last=key;run=1}
     max=Math.max(max,run);
    }
   }
  }
  expect(max,'chapter '+(i+1)).toBeLessThanOrEqual(limits[i]);
 }
});
it('each new reviewed shot is actually used and stored in the checksummed manifest',()=>{
 const used=new Set<string>();
 for(const e of epRaw.map(parseEpisode))for(const s of e.scenes)for(const b of s.beats??[{text:s.text}]){
  const shot=getScenePresentation(s,b).cg;
  if(shot?.includes('/diversity/'))used.add('public/'+shot);
 }
 const rows=JSON.parse(readFileSync('docs/house-of-black-roses/art-manifest.json','utf8')) as {file:string;bytes:number;sha256:string}[];
 const newArt=rows.filter(x=>x.file.includes('/diversity/'));
 expect(newArt.length).toBe(12);
 expect(new Set(newArt.map(x=>x.file))).toEqual(used);
 for(const x of newArt){expect(existsSync(x.file)).toBe(true);const b=readFileSync(x.file);expect(b.length).toBe(x.bytes);expect(createHash('sha256').update(b).digest('hex')).toBe(x.sha256)}
});
