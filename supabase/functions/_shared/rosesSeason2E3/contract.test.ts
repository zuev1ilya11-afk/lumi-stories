import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';
import raw from './contract.json' with {type:'json'};
import e1 from '../rosesSeason2/contract.json' with {type:'json'};
import e2 from '../rosesSeason2E2/contract.json' with {type:'json'};
import {GRAPH_SHA,PREVIOUS_GRAPH_SHA,verifyFrozenE2,initializeE3,verifyE3Snapshot,transitionE3,terminalE3,type E3Progress} from './contract.ts';
import {priorTerminals} from './fixtures.ts';
import {parseEpisode} from '../../../../src/story/schema.ts';
import {applyChoice,getAvailableChoices,getScene,resolveNextScene} from '../../../../src/story/engine.ts';
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const bytes=readFileSync('src/content/house-of-black-roses/season-2/episode-3.json');const ep=parseEpisode(JSON.parse(String(bytes)));
const all=priorTerminals();
const selected=new Map<string,(typeof all)[number]>();
for(const p of all){
 const k=JSON.stringify(Object.entries(p.current.flags).filter(([f])=>f.startsWith('br2e2_')||f==='br2e1_s1_final').sort());
 if(!selected.has(k))selected.set(k,p);
}
const state=(p:E3Progress)=>({junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:p.flags});
test('exact source and projected graph digest, existing E2 unchanged',()=>{
 assert.equal(createHash('sha256').update(bytes).digest('hex'),raw.sourceSha256);
 assert.equal(sha([e1.premiere,e2.episode]),PREVIOUS_GRAPH_SHA);
 assert.equal(sha([e1.premiere,e2.episode,raw.episode]),GRAPH_SHA);
 assert.deepEqual(raw.episode,{id:ep.id,startSceneId:ep.startSceneId,scenes:ep.scenes.map(s=>Object.fromEntries(Object.entries({id:s.id,kind:s.kind,choices:s.choices?.map(({text,...x})=>Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined))),transitions:s.transitions?.map(t=>Object.fromEntries(Object.entries(t).filter(([,v])=>v!==undefined))),nextSceneId:s.nextSceneId}).filter(([,v])=>v!==undefined)))});
});
test('all canonical E2 endpoints seed exactly, and E3 branch combinations match reader engine',()=>{
 let finals=0,steps=0;const covered=new Set<string>();
 for(const p of all){assert(verifyFrozenE2(p));const o=initializeE3(p)!;assert(o);assert.deepEqual(state(o),state(p.current as unknown as E3Progress));assert(verifyE3Snapshot(p,{origin:o,current:o,revision:0}));}
 for(const p of selected.values()){
  const origin=initializeE3(p)!,frozen=JSON.stringify(p);
  function walk(cur:E3Progress,revision:number){
   const s=getScene(ep,cur.sceneId);covered.add(s.id);
   assert(verifyE3Snapshot(p,{origin,current:cur,revision}),s.id);
   if(s.kind==='terminal'){assert(terminalE3(p,cur));assert.equal(transitionE3(p,cur,{kind:'advance'}),null);finals++;return;}
   const choices=getAvailableChoices(s,state(cur));
   if(choices.length){
    assert.equal(transitionE3(p,cur,{kind:'advance'}),null);
    for(const c of choices){const n=transitionE3(p,cur,{kind:'choose',choiceId:c.id})!;assert(n);assert.equal(n.sceneId,c.nextSceneId);assert.deepEqual(state(n),applyChoice(state(cur),c));steps++;walk(n,revision+1);}
   }else{const n=transitionE3(p,cur,{kind:'advance'})!;assert(n);assert.equal(n.sceneId,resolveNextScene(s,state(cur)));assert.deepEqual(state(n),state(cur));steps++;walk(n,revision+1);}
  }
  walk(origin,0);assert.equal(JSON.stringify(p),frozen);
 }
 console.log('actual E2 terminals',all.length,'semantic E2 flag combinations',selected.size,'E3 paths',finals,'edges',steps,'scenes covered',covered.size,'/',ep.scenes.length);
 assert.equal(finals,864);assert.equal(selected.size,72);assert.equal(all.length,4752);assert.equal(covered.size,69);
});
test('deny forged frozen history, score/flag, revision, wrong/extra action and route bypass',()=>{
 const p=all[0],origin=initializeE3(p)!;
 for(const previous of [null,{}, {...p,graphSha:'0'.repeat(64)}, {...p,revision:0}, {...p,current:{...p.current,truthScore:999}}, {...p,current:{...p.current,flags:{...p.current.flags,br2e1_s1_final:'lucian'}}}, {...p,current:p.origin}, {...p,preview:{...p.preview,revision:0}}, {...p,extra:true}]){assert.equal(initializeE3(previous),null);}
 for(const v of [{...origin,sceneId:'br2e3_end'}, {...origin,truthScore:999},{...origin,flags:{...origin.flags,br2e3_approach:'mark'}},{...origin,extra:1}])assert.equal(transitionE3(p,v,{kind:'advance'}),null);
 for(const a of [{kind:'advance',flags:{}},{kind:'choose',choiceId:'br2e2_plan_copy'},{kind:'choose',choiceId:'br2e3_evidence_copy',score:999}])assert.equal(transitionE3(p,origin,a),null);
 assert(!verifyE3Snapshot(p,{origin,current:origin,revision:1}));
 const n=transitionE3(p,origin,{kind:'advance'})!;assert(n);
 assert(verifyE3Snapshot(p,{origin,current:n,revision:1}));
 if(process.env.E3_FIXTURE)writeFileSync(process.env.E3_FIXTURE,JSON.stringify({p,origin,next:n}));
});
