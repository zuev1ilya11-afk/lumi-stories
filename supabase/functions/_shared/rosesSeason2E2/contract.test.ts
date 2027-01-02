import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import raw1 from '../rosesSeason2/contract.json' with {type:'json'};
import projected from './contract.json' with {type:'json'};
import {STORY,SEASON,EPISODE as PREMIERE,transitionRosesS2,type RosesS2Progress,type Ending} from '../rosesSeason2/contract.ts';
import {EPISODE,SOURCE_SHA256,PREMIERE_SHA256,verifyE1Terminal,verifyE1Snapshot,verifyE2Snapshot,initializeE2,validE2Record,transitionE2,terminalE2,type E2Progress} from './contract.ts';
import {parseEpisode} from '../../../../src/story/schema.ts';
import {applyChoice,getAvailableChoices,getScene,resolveNextScene} from '../../../../src/story/engine.ts';
const base='src/content/house-of-black-roses/season-2/';
const e1=raw1.premiere, map=new Map(e1.scenes.map(s=>[s.id,s]));
const e2=parseEpisode(JSON.parse(readFileSync(base+'episode-2.json','utf8')));
const routes:Ending[]=['adrian','lucian','self','house'];
const e1Starts=(route:Ending):RosesS2Progress=>({storyId:STORY,seasonId:SEASON,episodeId:PREMIERE,sceneId:e1.startSceneId,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:route}});
const terminals:RosesS2Progress[]=[];const terminalRevisions=new Map<RosesS2Progress,number>();
for(const r of routes){function collect(p:RosesS2Progress,depth=0){const s=map.get(p.sceneId)!;if(s.kind==='terminal'){terminals.push(p);terminalRevisions.set(p,depth);return;}const acts=s.choices?.length?s.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}];for(const a of acts){const n=transitionRosesS2(p,a);if(n)collect(n,depth+1);}}collect(e1Starts(r));}
const sha=(name:string)=>createHash('sha256').update(readFileSync(base+name)).digest('hex');
function structural(ep:typeof e2){return {id:ep.id,startSceneId:ep.startSceneId,scenes:ep.scenes.map(s=>Object.fromEntries(Object.entries({id:s.id,kind:s.kind,choices:s.choices?.map(({text,...x})=>Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined))),transitions:s.transitions?.map(t=>Object.fromEntries(Object.entries(t).filter(([,v])=>v!==undefined))),nextSceneId:s.nextSceneId}).filter(([,v])=>v!==undefined)))};}
const initState=(p:E2Progress)=>({junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:p.flags});
function checkClient(p:E2Progress,candidate:E2Progress|null,choiceId?:string){const s=getScene(e2,p.sceneId);const state=initState(p);if(choiceId){const c=getAvailableChoices(s,state).find(c=>c.id===choiceId);assert(c);assert(candidate);assert.equal(candidate.sceneId,c.nextSceneId);assert.deepEqual(initState(candidate),applyChoice(state,c));}else{const to=resolveNextScene(s,state);assert.equal(candidate?.sceneId??null,to);if(candidate)assert.deepEqual(initState(candidate),state);}}

test('projection matches exact source hashes and every parsed graph edge',()=>{
 assert.equal(SOURCE_SHA256,sha('episode-2.json'));assert.equal(PREMIERE_SHA256,sha('episode-1.json'));assert.deepEqual(projected.episode,structural(e2));
});
test('all real E1 terminals carry exact frozen scores and flags into new E2',()=>{
 assert(terminals.length>100);for(const source of terminals){assert(verifyE1Terminal(source));const p=initializeE2(source);assert(p);assert.equal(p.episodeId,EPISODE);assert.equal(p.sceneId,e2.startSceneId);assert.deepEqual(initState(p),initState(source as unknown as E2Progress));assert.notEqual(p.flags,source.flags);}
 console.log('verified canonical E1 terminal paths',terminals.length);
});
test('all E2 choices, automatic transitions and terminal outcomes match shared story engine across real E1 ancestry',()=>{
 const representatives=routes.flatMap(route=>['photo','key','read'].map(ledger=>terminals.find(t=>t.flags.br2e1_s1_final===route&&t.flags.br2e1_ledger===ledger)!));let completed=0,steps=0;const covered=new Set<string>();
 for(const source of representatives){assert(source);const before=JSON.stringify(source);function walk(p:E2Progress){assert(validE2Record(source,p));covered.add(p.sceneId);const s=getScene(e2,p.sceneId);if(s.kind==='terminal'){assert(terminalE2(source,p));assert.equal(transitionE2(source,p,{kind:'advance'}),null);completed++;return;}const choices=getAvailableChoices(s,initState(p));if(choices.length){assert.equal(transitionE2(source,p,{kind:'advance'}),null);for(const c of choices){const n=transitionE2(source,p,{kind:'choose',choiceId:c.id});assert(n);checkClient(p,n,c.id);steps++;walk(n);}}else{const n=transitionE2(source,p,{kind:'advance'});assert(n);checkClient(p,n);steps++;walk(n);}}walk(initializeE2(source)!);assert.equal(JSON.stringify(source),before);}
 // The unknown-prior-ledger fallback remains in draft graph but cannot be reached from a genuine E1 terminal.
 assert.equal(covered.size,e2.scenes.length-1);console.log('canonical E2 full paths',completed,'edge checks',steps,'scenes',covered.size);
});
test('reject incomplete E1, fake final score, fake prior flag, invalid/noncanonical E1 combinations, unknown origin',()=>{
 const source=terminals.find(t=>t.flags.br2e1_s1_final==='self')!;
 for(const v of [null,{},[],e1Starts('self'),{...source,truthScore:99},{...source,flags:{...source.flags,br2e1_adrian_intimacy:'kiss'}},{...source,flags:{...source.flags,br2e1_s1_final:'unknown'}},{...source,flags:{...source.flags,not_a_flag:true}},{...source,extra:true}]){assert.equal(initializeE2(v),null);}
});
test('reject client state, cross-origin, wrong scene, invented score, extra action fields and terminal replay',()=>{
 const source=terminals.find(t=>t.flags.br2e1_s1_final==='adrian')!,other=terminals.find(t=>t.flags.br2e1_s1_final==='lucian')!;const p=initializeE2(source)!;
 for(const v of [null,{}, { ...p,sceneId:'br2e2_end'}, {...p,sceneId:'br2e2_lucian'}, {...p,truthScore:p.truthScore+1},{...p,flags:{...p.flags,br2e2_answer:'record'}},{...p,flags:{...p.flags,br2e1_s1_final:'lucian'}},{...p,storyId:'last-online'},{...p,episodeId:PREMIERE},{...p,extra:true}])assert.equal(transitionE2(source,v,{kind:'advance'}),null);
 assert.equal(transitionE2(other,p,{kind:'advance'}),null);
 for(const a of [null,{}, {kind:'advance',sceneId:'br2e2_end'},{kind:'advance',flags:{}},{kind:'choose',choiceId:'br2e2_plan_copy'},{kind:'choose',choiceId:'br2e1_letter_share'}, {kind:'choose',choiceId:'br2e2_plan_copy',truthScore:999}])assert.equal(transitionE2(source,p,a),null);
});

test('exact persisted E1 and E2 snapshots validate origin and path-length revision; wrong revisions fail closed',()=>{
 for(const source of terminals){const revision=terminalRevisions.get(source)!;const frozen={origin:e1Starts(source.flags.br2e1_s1_final as Ending),current:source,revision};assert(verifyE1Snapshot(frozen));assert(!verifyE1Snapshot({...frozen,revision:0}));assert(!verifyE1Snapshot({...frozen,origin:{...frozen.origin,truthScore:7}}));const origin=initializeE2(source)!;const initial={origin,current:origin,revision:0};assert(verifyE2Snapshot(frozen,initial));assert(!verifyE2Snapshot(frozen,{...initial,revision:2}));const n=transitionE2(source,origin,{kind:'advance'})!;assert(n);assert(verifyE2Snapshot(frozen,{...initial,current:n,revision:1}));assert(!verifyE2Snapshot(frozen,{...initial,current:n,revision:0}));}
});
