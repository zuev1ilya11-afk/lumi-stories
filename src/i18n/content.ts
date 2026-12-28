import type {Episode,ScenePresentation} from '../story/schema';
export type EpisodeTranslation = {episodeId:string;strings:Record<string,string>};
type Entry={key:string;source:string;write(value:string):void};
function entries(episode:Episode):Entry[]{
 const result:Entry[]=[];
 const add=(key:string,source:string|undefined,write:(v:string)=>void)=>{
  if(source!==undefined)result.push({key,source,write});
 };
 add('title',episode.title,v=>{episode.title=v;});
 function presentation(prefix:string,p?:ScenePresentation){
  if(p)add(prefix+'/location',p.location,v=>{p.location=v;});
 }
 for(const s of episode.scenes){
  const prefix='scene/'+s.id;
  add(prefix+'/text',s.text,v=>{s.text=v;});
  add(prefix+'/speaker',s.speaker,v=>{s.speaker=v;});
  presentation(prefix+'/presentation',s.presentation);
  for(const [i,b] of (s.beats??[]).entries()){
   const q=prefix+'/beat/'+i;
   add(q+'/text',b.text,v=>{b.text=v;});
   add(q+'/speaker',b.speaker,v=>{b.speaker=v;});
   presentation(q+'/presentation',b.presentation);
  }
  for(const c of s.choices??[])add(prefix+'/choice/'+c.id,c.text,v=>{c.text=v;});
  if(s.chat){
   const chat=s.chat;
   add(prefix+'/chat/status',chat.status,v=>{chat.status=v;});
   add(prefix+'/chat/context',chat.context,v=>{chat.context=v;});
   for(const [i,m] of chat.messages.entries()){
    add(prefix+'/chat/'+i+'/text',m.text,v=>{m.text=v;});
    add(prefix+'/chat/'+i+'/meta',m.meta,v=>{m.meta=v;});
   }
  }
 }
 return result;
}
export function extractEpisodeStrings(episode:Episode):Record<string,string>{
 return Object.fromEntries(entries(episode).map(({key,source})=>[key,source]));
}
// Whole-episode readiness only. Copy exactly the whitelisted presentation fields;
// conditions, choice IDs/nextSceneId, flags, effects and metadata cannot be translated.
export function applyEpisodeTranslation(episode:Episode,translation:EpisodeTranslation):Episode{
 if(translation.episodeId!==episode.id)throw new Error('Translation episode identity mismatch');
 const clone:Episode=structuredClone(episode);const fields=entries(clone);
 const keys=new Set(fields.map(f=>f.key));const strings=translation.strings;
 if(Object.keys(strings).length!==keys.size || Object.keys(strings).some(key=>!keys.has(key)))
  throw new Error('Translation field set mismatch');
 for(const field of fields){
  const value=strings[field.key];
  if(typeof value!=='string'||(!value.trim()&&field.source.trim()))throw new Error('Missing translation: '+field.key);
  field.write(value);
 }
 return clone;
}
