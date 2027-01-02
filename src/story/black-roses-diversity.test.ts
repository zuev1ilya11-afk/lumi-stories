// @vitest-environment node
import {expect,it} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEpisode} from './schema';
import {enumeratePaths} from './validator';
import {getScenePresentation} from '../features/story/presentation';
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
// Text contract updated only by the explicit continuity editorial audit (2026-12-29);
// The separately frozen structural hashes below are still from exact d1db production.
const expected=[
 'e97629dc0bb85b1ddb77bef7a0d06bc4a6b11899e7ff4bf0a46212bc7744f700',
 '087a4c8eaf754de6484a024d3683fc3f9671e449d01766263c3595bd663f1154',
 '3cd8e1a8bcd0567b2a0b9de67f98b2a8f491670a1d408ae8d2c3d110d3cf6bd1',
 '2d9f374f64f30cbca41b4d2f9b21989d52ce91bafd492a5d9f058d2338b90820',
 'bfc0414778e70020e4ea335043166834fa3334b5dbd12030c88b7bc7b9c03cf0'
];
const expectedStructure=[
 'f48652524d992bf0445809d6141ce144b7385ef9e295f20834c1e455f5ffdf34',
 '990975a61813232c9833f69c2c9c3c76d47b76a0280199eb3fd8a03f01a6320d',
 '9b12d2079a999dcf530839bb12698d798857d8839a162bdb9c30fa174171bb46',
 'bbb12119d608139f40f0f9284a89638fb4690688c223a1bb8b408ccc763e30a3',
 '9433225cea55e5c6b0ae62efaafb8fe9f6248f38085e902fa77cfe5e097399ac'
];
const epRaw=expected.map((_,i)=>JSON.parse(readFileSync('src/content/house-of-black-roses/season-1/episode-'+(i+1)+'.json','utf8')));
it('keeps every line, scene ID, choice, flag, condition and transition byte-equivalent to the approved editorial baseline excluding presentation',()=>{
 for(const [i,e] of epRaw.entries())expect(createHash('sha256').update(JSON.stringify(e,(k,v)=>k==='presentation'?undefined:v)).digest('hex')).toBe(expected[i]);
});
it('preserves production scene, beat, speaker, choice, flag, conditions, and transitions excluding only approved text/art changes',()=>{
 for(const [i,e]of epRaw.entries())expect(createHash('sha256').update(JSON.stringify(e,(k,v)=>k==='presentation'||k==='text'?undefined:v)).digest('hex')).toBe(expectedStructure[i]);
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
