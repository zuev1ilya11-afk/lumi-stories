import { shotRuns } from './reader-shot-runs.ts';
/** Non-destructive editorial audit: metrics flag shots for human review, never force a cut. */
import { readdirSync,readFileSync } from 'node:fs';
import { join,relative } from 'node:path';
type Actor={id:string;src:string;emotion?:string;position?:string;framing?:string;depth?:string};
type Presentation={cg?:string;camera?:string;motion?:string;characters?:Actor[];ambient?:string;sound?:unknown};
type Beat={text?:string;background?:string;speaker?:string;presentation?:Presentation};
type Scene={id:string;kind:string;text?:string;background?:string;character?:string;presentation?:Presentation;beats?:Beat[]};
type Episode={id:string;scenes:Scene[]};
const root=process.argv[2]??'src/content';
function walk(dir:string):string[]{return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):(/^episode-\d+\.json$/.test(e.name)?[join(dir,e.name)]:[]));}
function effective(scene:Scene,beat:Beat){return {...scene.presentation,...Object.fromEntries(Object.entries(beat.presentation??{}).filter(([,v])=>v!==undefined))};}
function audit(file:string){
 const episode=JSON.parse(readFileSync(file,'utf8')) as Episode;
 let visualBeats=0,explicitMotion=0,actualArtChanges=0,cameraChanges=0,staticScenes=0,chatScenes=0,maxStatic=0;
 const shots=new Set<string>(),reactions=new Map<string,Set<string>>(),review:{scene:string;from:number;to:number;length:number}[]=[];
 for(const scene of episode.scenes){
  if(scene.kind==='message'){chatScenes++;continue;}
  const beats=scene.beats??[{text:scene.text}];
  let prev='',prevCamera='',run=0,start=0,longest=0;
  function flush(i:number){if(run>=7)review.push({scene:scene.id,from:start+1,to:i,length:run});longest=Math.max(longest,run);}
  beats.forEach((beat,i)=>{
   const p=effective(scene,beat),cg=p.cg&&p.cg!=='none'?p.cg:'';
   const actorKeys=cg?[]:p.characters?.map(a=>[a.id,a.src,a.position,a.framing,a.depth].join(':'))??[scene.character??''];
   const shot=JSON.stringify([cg||beat.background||scene.background||'',actorKeys]);
   const camera=JSON.stringify([p.camera??'wide',p.motion??'none']);
   visualBeats++;shots.add(shot);
   if(p.motion&&p.motion!=='none')explicitMotion++;
   if(i>0&&camera!==prevCamera)cameraChanges++;
   if(i&&shot!==prev){actualArtChanges++;flush(i);start=i;run=0;}
   run++;prev=shot;prevCamera=camera;
   if(!cg)for(const actor of p.characters??[]){const set=reactions.get(actor.id)??new Set<string>();set.add(actor.src);reactions.set(actor.id,set);}
  });
  flush(beats.length);
  if(longest>=7)staticScenes++;
  maxStatic=Math.max(maxStatic,longest);
 }
 return {id:episode.id,acrossScenes:shotRuns(episode),file:relative(root,file),scenes:episode.scenes.length,chatScenes,visualBeats,uniqueShots:shots.size,explicitMotion,actualArtChanges,cameraChanges,maxStatic,staticScenes,reactionAssets:Object.fromEntries([...reactions].map(([id,paths])=>[id,paths.size])),review:review.sort((a,b)=>b.length-a.length)};
}
const result=walk(root).sort().map(audit);
console.log(JSON.stringify({note:'Review CG triples and alternating pairs across all structural branches, including potentially exclusive flags; also review >=7 identical beats within a scene; no automatic pass/fail. Visual semantics, facial expression authenticity, sound audibility, and actual mobile playback need human QA.',episodes:result},null,2));
