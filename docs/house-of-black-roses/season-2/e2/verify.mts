import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseEpisode} from '../../../../src/story/schema.ts';
import {getScene,resolveNextScene,getAvailableChoices,applyChoice} from '../../../../src/story/engine.ts';
import {applyEpisodeTranslation,extractEpisodeStrings} from '../../../../src/i18n/content.ts';
const src='src/content/house-of-black-roses/season-2/episode-2.json';
const bytes=readFileSync(src),sha=createHash('sha256').update(bytes).digest('hex'),ep=parseEpisode(JSON.parse(bytes.toString()));
const art=new Set<string>();for(const scene of ep.scenes)for(const p of [scene.presentation,...(scene.beats??[]).map(b=>b.presentation)])if(p?.cg){assert(existsSync('public/'+p.cg),p.cg);art.add(p.cg)}
const sourceKeys=Object.keys(extractEpisodeStrings(ep)).sort();
for(const lang of ['en','de','ko']){const pack=JSON.parse(readFileSync(`src/i18n/approved/${ep.id}.${lang}.json`,'utf8'));assert.equal(pack.sourceSha256,sha);assert.deepEqual(Object.keys(pack.strings).sort(),sourceKeys);const translated=applyEpisodeTranslation(ep,pack);for(let i=0;i<ep.scenes.length;i++){assert.deepEqual(translated.scenes[i].transitions,ep.scenes[i].transitions);assert.deepEqual(translated.scenes[i].choices?.map(({text,...x})=>x),ep.scenes[i].choices?.map(({text,...x})=>x));}console.log(lang,sourceKeys.length,'fields');}
const reached=new Set<string>();let terminals=0;
for(const route of ['adrian','lucian','self','house','unknown'])for(const ledger of ['photo','key','read','unknown']){
 const init={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:route,br2e1_ledger:ledger,br2e1_letter:'shared',br2e1_night:'alone'}};
 const walk=(id:string,state:typeof init,path:string[])=>{assert(!path.includes(id));reached.add(id);const s=getScene(ep,id);const choices=getAvailableChoices(s,state);if(s.kind==='terminal'){
  terminals++;assert.equal(id,'br2e2_end');for(const [k,v]of Object.entries(init.flags))assert.equal(state.flags[k],v);const f=state.flags as Record<string,string>;assert(['copy','exit'].includes(f.br2e2_plan));assert(['record','refuse','break'].includes(f.br2e2_answer));assert(path.includes('br2e2_escape_'+f.br2e2_plan));assert.equal(path.includes('br2e2_adrian'),route==='adrian');assert.equal(path.includes('br2e2_lucian'),route==='lucian');return;}
  if(choices.length)for(const c of choices)walk(c.nextSceneId,applyChoice(state,c) as typeof init,[...path,id]);else {const next=resolveNextScene(s,state);assert(next,id);walk(next,state,[...path,id]);}
 };walk(ep.startSceneId,init,[]);
}
assert.equal(reached.size,ep.scenes.length);console.log('PASS',ep.scenes.length,'reachable scenes',terminals,'complete paths',art.size,'distinct assets',sha);
