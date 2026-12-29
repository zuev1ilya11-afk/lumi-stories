import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseEpisode} from '../src/story/schema.ts';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../src/i18n/content.ts';
const chapters=[
 ['memory-for-two-s1-e2','memory-for-two/season-1/episode-2.json'],
 ['midnight-pulse-s1-e2','midnight-pulse/season-1/episode-2.json'],
 ['last-online-s2-e1','last-online/season-2/episode-1.json']
];
for(const [id,path] of chapters){
 const bytes=readFileSync('src/content/'+path),source=parseEpisode(JSON.parse(bytes.toString()));
 assert.equal(source.id,id);const sha=createHash('sha256').update(bytes).digest('hex');const strings=extractEpisodeStrings(source);
 for(const lang of ['en','de','ko']){
  const pack=JSON.parse(readFileSync('src/i18n/preview/'+id+'.'+lang+'.json','utf8'));
  assert.equal(pack.sourceSha256,sha,'exact provenance '+id+' '+lang);assert.equal(pack.status,'editorial-draft');
  const translated=applyEpisodeTranslation(source,pack);assert.deepEqual(extractEpisodeStrings(translated),pack.strings);
  assert.deepEqual(applyEpisodeTranslation(translated,{episodeId:id,strings}),source);
  console.log('PASS',id,lang,Object.keys(strings).length,sha);
 }
}
