import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseEpisode} from '../src/story/schema.ts';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../src/i18n/content.ts';

function graphs(dir:string):string[]{
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?graphs(join(dir,e.name)):(/^episode-\d+\.json$/.test(e.name)?[join(dir,e.name)]:[]));
}
const dir='src/i18n/approved';
const expected=new Set<string>();
for(const file of graphs('src/content').sort()){
 const bytes=readFileSync(file),story=parseEpisode(JSON.parse(bytes.toString('utf8')));
 const hash=createHash('sha256').update(bytes).digest('hex'),strings=extractEpisodeStrings(story);
 for(const language of ['en','de','ko']){
  const name=story.id+'.'+language+'.json';expected.add(name);
  const pack=JSON.parse(readFileSync(join(dir,name),'utf8'));
  assert.equal(pack.episodeId,story.id,name+': episode');
  assert.equal(pack.language,language,name+': language');
  assert.equal(pack.status,'reviewed',name+': editorial review state');
  assert.equal(pack.sourceSha256,hash,name+': exact source hash; compare canonical strings before rebinding');
  assert.deepEqual(Object.keys(pack.strings).sort(),Object.keys(strings).sort(),name+': field count');
  const translated=applyEpisodeTranslation(story,pack);
  assert.deepEqual(extractEpisodeStrings(translated),pack.strings,name+': translated field roundtrip');
  assert.deepEqual(applyEpisodeTranslation(translated,{episodeId:story.id,strings}),story,name+': canonical semantics roundtrip');
 }
 console.log('PASS',story.id,hash,Object.keys(strings).length,'×3 languages');
}
assert.deepEqual(new Set(readdirSync(dir).filter(f=>f.endsWith('.json'))),expected,'unexpected/missing approved packs');
console.log('PASS',expected.size,'approved translation packs, exact graph SHA256 and roundtrip.');
