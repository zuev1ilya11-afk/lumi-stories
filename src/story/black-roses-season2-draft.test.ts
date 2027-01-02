// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {enumeratePaths,validateEpisode} from './validator';
import {getScene,getAvailableChoices} from './engine';
import {parseEpisode} from './schema';
import raw from '../content/house-of-black-roses/season-2/episode-1.json';
import {initializeRosesS2} from './black-roses-season2-draft';
const ep=parseEpisode(raw);
const endings=['adrian','lucian','self','house'] as const;
const final=(route:string)=>({storyId:'house-of-black-roses',seasonId:'season-1',episodeId:'house-of-black-roses-s1-e5',sceneId:`gothic_ep5_end_${route}`});
describe('Black Roses S2 E1 canonical graph',()=>{
 it('rejects unknown, unfinished and foreign finales',()=>{
   expect(initializeRosesS2(final('unknown'))).toBeNull();
   expect(initializeRosesS2({...final('adrian'),episodeId:'house-of-black-roses-s1-e4'})).toBeNull();
   expect(initializeRosesS2({...final('adrian'),storyId:'last-online'})).toBeNull();
   expect(initializeRosesS2({...final('adrian'),seasonId:'season-2'})).toBeNull();
 });
 it('has a well-formed graph with one end and no broken references',()=>{
   expect(validateEpisode(ep)).toEqual([]);
   expect(ep.scenes.filter(s=>s.kind==='terminal').map(s=>s.id)).toEqual(['br2e1_end']);
   expect(new Set(ep.scenes.map(s=>s.id)).size).toBe(ep.scenes.length);
 });
 for(const route of endings)it(`keeps the ${route} finale, with voluntary and safe choices`,()=>{
   const init=initializeRosesS2(final(route))!;const paths=enumeratePaths(ep,init);
   expect(paths.length).toBeGreaterThan(20);expect(paths.every(p=>p.terminal)).toBe(true);
   for(const p of paths){
     expect(p.sceneIds).toContain(`br2e1_intro_${route}`);
     for(const other of endings.filter(x=>x!==route))expect(p.sceneIds).not.toContain(`br2e1_intro_${other}`);
     expect(p.state.flags.br2e1_s1_final).toBe(route);
     expect(p.state.flags.br2e1_letter).toBeDefined();expect(p.state.flags.br2e1_company).toBeDefined();expect(p.state.flags.br2e1_ledger).toBeDefined();
     if(route!=='adrian')expect(p.sceneIds).not.toContain('br2e1_adrian_kiss');
     if(route!=='lucian')expect(p.sceneIds).not.toContain('br2e1_lucian_kiss');
     const n=p.sceneIds.flatMap(id=>getScene(ep,id).beats??[]).map(b=>b.text).join(' ').split(/\s+/).length;expect(n).toBeGreaterThan(620);
   }
   if(route==='adrian'||route==='lucian'){
     expect(paths.some(p=>p.sceneIds.includes(`br2e1_${route}_kiss`))).toBe(true);
     expect(paths.some(p=>p.sceneIds.includes(`br2e1_${route}_distance`))).toBe(true);
   }
 });
 it('not even an unknown preview state lets a reader choose a history',()=>{
   const paths=enumeratePaths(ep,{junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}});
   expect(paths.every(p=>p.terminal)).toBe(true);expect(paths.every(p=>p.sceneIds.includes('br2e1_intro_neutral'))).toBe(true);
   expect(paths.every(p=>!p.sceneIds.includes('br2e1_adrian_kiss')&&!p.sceneIds.includes('br2e1_lucian_kiss'))).toBe(true);
 });
 it('all choices record a stable per-decision flag, and declining a kiss has no penalty',()=>{
   const ids=new Set<string>();for(const s of ep.scenes)for(const c of s.choices??[]){expect(ids.has(c.id)).toBe(false);ids.add(c.id);expect(c.effects?.some(e=>e.kind==='setFlag')).toBe(true);}
   for(const id of ['br2e1_adrian_choice','br2e1_lucian_choice']){
    const s=getScene(ep,id);const route=id.includes('adrian')?'adrian':'lucian';const options=getAvailableChoices(s,initializeRosesS2(final(route))!);
    expect(options.find(c=>c.id.endsWith('_distance'))?.effects?.filter(e=>e.kind==='inc')).toEqual([]);
   }
 });
});

import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../i18n/content';
import {cueForScene} from '../features/audio/sceneAudio';
import {getScenePresentation} from '../features/story/presentation';
it('approved EN, DE and KO cover all exact source fields without changing branching',()=>{
 const sha=createHash('sha256').update(readFileSync('src/content/house-of-black-roses/season-2/episode-1.json')).digest('hex');
 const source=extractEpisodeStrings(ep);expect(Object.keys(source)).toHaveLength(311);
 for(const lang of ['en','de','ko']){
  const pack=JSON.parse(readFileSync(`src/i18n/approved/${ep.id}.${lang}.json`,'utf8'));
  expect(pack.status).toBe('reviewed');expect(pack.sourceSha256).toBe(sha);
  expect(Object.keys(pack.strings).sort()).toEqual(Object.keys(source).sort());
  const translated=applyEpisodeTranslation(ep,pack);expect(translated.title).not.toBe(ep.title);
  for(const s of translated.scenes){const o=getScene(ep,s.id);expect(s.nextSceneId).toBe(o.nextSceneId);expect(s.transitions).toEqual(o.transitions);expect(s.choices?.map(({text,...c})=>c)).toEqual(o.choices?.map(({text,...c})=>c));}
 }
});
it('warm romance and rain, tense ledger, and phone and door effects occur on the authored beats',()=>{
 for(const id of ['br2e1_adrian_talk','br2e1_lucian_talk','br2e1_adrian_kiss','br2e1_lucian_kiss']){
  const s=getScene(ep,id);expect(cueForScene('house-of-black-roses',s,getScenePresentation(s,s.beats![0]))).toMatchObject({music:'mood-warm',ambient:'rain-indoor'});
 }
 for(const [id,index,effect] of [['br2e1_ledger_enter',0,'click'],['br2e1_message_first',0,'phone'],['br2e1_end',2,'phone']] as const){
  const s=getScene(ep,id);expect(cueForScene('house-of-black-roses',s,getScenePresentation(s,s.beats![index]),index).effect).toBe(effect);
 }
 const s=getScene(ep,'br2e1_ledger_clue');expect(cueForScene('house-of-black-roses',s,getScenePresentation(s,s.beats![0])).music).toBe('mood-mystery');
});

import {createRereadSession} from '../progress/reread';
it('canonical free reread reconstructs exact S2 route and rejects a different choice',async()=>{
 let count=0;
 for(const route of endings){const state=initializeRosesS2(final(route))!;const origin={episodeId:ep.id,sceneId:ep.startSceneId,storyState:state};
  for(const path of enumeratePaths(ep,state)){
   const canonical={episodeId:ep.id,sceneId:path.sceneIds.at(-1)!,storyState:path.state};
   const session=createRereadSession({id:'house-of-black-roses',seasonId:'season-2',episodes:[ep],firstEpisode:ep,free:true},canonical,origin);expect(session.limited).toBe(false);
   for(let i=0;i<path.sceneIds.length-1;i++){
    const progress=session.machine.current(),scene=getScene(ep,progress.sceneId);expect(progress.sceneId).toBe(path.sceneIds[i]);
    const choices=getAvailableChoices(scene,progress.storyState);
    if(choices.length){const chosen=session.chosenChoiceId(progress)!;const alt=choices.find(c=>c.id!==chosen);if(alt)await expect(session.machine.choose(alt.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');await session.machine.choose(chosen);}
    else await session.machine.advance();
   }
   expect(session.machine.current()).toEqual(canonical);count++;
  }
 }
 console.log('Exact saved route replay checks:',count);expect(count).toBeGreaterThan(100);
});
