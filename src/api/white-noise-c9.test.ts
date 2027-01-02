// @vitest-environment node
import {expect,it} from 'vitest';
import contract from '../../supabase/functions/_shared/whiteNoise/contract.json';
import e1 from '../content/white-noise/season-1/episode-1.json';
import e2 from '../content/white-noise/season-1/episode-2.json';
import {validWnE2,verifiedWnE1Terminal,whiteNoiseE2Guard} from '../../supabase/functions/_shared/whiteNoise/contract';
import type {Progress,SaveProgressInput} from '../../supabase/functions/_shared/repository';
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0};
const origin=(episodeId:string,sceneId:string,flags:Record<string,unknown>={}):SaveProgressInput=>({storyId:'white-noise',seasonId:'season-1',episodeId,sceneId,flags,...zero});
const saved=(p:SaveProgressInput):Progress=>({...p,playerId:'fixture',updatedAt:'2026-12-29T00:00:00Z'});
type Scene={id:string;kind:string;nextSceneId?:string;transitions?:{nextSceneId:string;conditions?:{kind:string;flag?:string;value:unknown}[]}[];choices?:{id:string;nextSceneId:string;conditions?:{kind:string;flag?:string;value:unknown}[];effects?:{kind:string;flag:string;value:unknown}[]}[]};
const project=(source:typeof e1|typeof e2)=>({id:source.id,startSceneId:source.startSceneId,scenes:source.scenes.map(s=>{
 const out:Record<string,unknown>={id:s.id,kind:s.kind};
 const record=s as Scene;
 if(record.nextSceneId!==undefined)out.nextSceneId=record.nextSceneId;
 if(record.choices!==undefined)out.choices=record.choices.map(c=>Object.fromEntries(Object.entries(c).filter(([k])=>['id','nextSceneId','conditions','effects'].includes(k))));
 if(record.transitions!==undefined)out.transitions=record.transitions;
 return out;
})});
const [g1,g2]=contract.episodes;
function terminals(ep:{id:string;startSceneId:string;scenes:Scene[]},flags:Record<string,unknown>={}){
 const byId=new Map(ep.scenes.map(s=>[s.id,s]));const result:SaveProgressInput[]=[];
 const matches=(rules:NonNullable<Scene['transitions']>[number]['conditions'],p:SaveProgressInput)=>(rules??[]).every(c=>c.kind==='flagEquals'&&p.flags[c.flag!]===c.value);
 function walk(p:SaveProgressInput,path:Set<string>){
  const scene=byId.get(p.sceneId);if(!scene||path.has(p.sceneId))throw Error('invalid path');
  if(scene.kind==='terminal'){result.push(p);return;}
  const seen=new Set(path).add(p.sceneId);
  if(scene.choices?.length){for(const choice of scene.choices.filter(c=>matches(c.conditions,p))){
   const newFlags={...p.flags};for(const e of choice.effects??[]){if(e.kind!=='setFlag')throw Error('unknown effect');newFlags[e.flag]=e.value;}
   walk({...p,sceneId:choice.nextSceneId,flags:newFlags},seen);
  }}else{const next=scene.transitions?.find(t=>matches(t.conditions,p))?.nextSceneId??scene.nextSceneId;if(!next)throw Error('missing transition');walk({...p,sceneId:next},seen);}
 }
 walk(origin(ep.id,ep.startSceneId,flags),new Set());return result;
}
it('backend contract projects exact E1/updated E2 source, no unrelated episode registrations',()=>{
 expect(contract.episodes.map(g=>g.id)).toEqual(['white-noise-s1-e1','white-noise-s1-e2','white-noise-s1-e3','white-noise-s1-e4','white-noise-s1-e5','white-noise-s1-e6','white-noise-s1-e7']);
 expect(g1).toEqual(project(e1));expect(g2).toEqual(project(e2));
 expect(g1.scenes).toHaveLength(45);expect(g2.scenes).toHaveLength(62);
});
it('all 6804 revised terminal routes preserve E1 and distinguish consent/refusal+leave/refusal+stay and the earlier exit',()=>{
 const first=terminals(g1 as {id:string;startSceneId:string;scenes:Scene[]});expect(first).toHaveLength(162);
 const all=first.flatMap(p=>{expect(verifiedWnE1Terminal(p)).toBe(true);return terminals(g2 as {id:string;startSceneId:string;scenes:Scene[]},p.flags);});
 expect(all).toHaveLength(6804);
 expect(new Set(all.map(p=>JSON.stringify([p.sceneId,p.flags]))).size).toBe(6804);
 const perRoute=new Map<string,Set<unknown>>();
 for(const p of all){
  if(p.flags.wn_c7==='C')expect(p.flags.wn_c9).toBeUndefined();else expect(['A','B','C']).toContain(p.flags.wn_c9);
  expect(validWnE2(p)).toBe(true);
  const key=JSON.stringify(Object.fromEntries(Object.entries(p.flags).filter(([k])=>k!=='wn_c8')));
  const outcomes=perRoute.get(key)??new Set<unknown>();outcomes.add(p.flags.wn_c8);perRoute.set(key,outcomes);
 }
 expect(perRoute.size).toBe(3402);
 for(const outcomes of perRoute.values())expect(outcomes).toEqual(new Set(['A','B']));
},30000);
it('CAS rejects C9 injection on leave route, altered choice, and forged terminal',()=>{
 const flags={wn_c1:'A',wn_c2:'A',wn_c3:'A',wn_c4:'A',wn_c5:'A',wn_c6:'A',wn_c7:'A'};
 const choice=origin(g2.id,'wn2_choice9',flags);
 const accept={...choice,sceneId:'wn2_c9a',flags:{...flags,wn_c9:'A'}};
 const refuse={...choice,sceneId:'wn2_c9b',flags:{...flags,wn_c9:'B'}};
 const stay={...choice,sceneId:'wn2_c9c',flags:{...flags,wn_c9:'C'}};
 expect(whiteNoiseE2Guard(saved(choice),accept)).toBe('next');
 expect(whiteNoiseE2Guard(saved(choice),refuse)).toBe('next');
 expect(whiteNoiseE2Guard(saved(choice),stay)).toBe('next');
 for(const prior of [accept,refuse,stay])for(const changed of [accept,refuse,stay])if(prior!==changed)expect(whiteNoiseE2Guard(saved(prior),changed)).toBeNull();
 for(const branch of [accept,refuse,stay])expect(validWnE2({...branch,flags:{...branch.flags,wn_c7:'C'}})).toBe(false);
 expect(validWnE2({...choice,flags:{...choice.flags,wn_c7:'C'}})).toBe(false);
 expect(whiteNoiseE2Guard(saved(choice),{...accept,sceneId:'wn2_pool_final',flags:{...accept.flags,wn_c8:'A'}})).toBeNull();
});
