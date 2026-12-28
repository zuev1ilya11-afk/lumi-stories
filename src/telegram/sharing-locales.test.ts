import {describe,it,expect,afterEach} from 'vitest';
import {setLanguage,type Language} from '../i18n/language';
import {storyShareDetails} from './sharing';
import {existsSync} from 'node:fs';
describe('localized story share posters',()=>{
 afterEach(()=>setLanguage('ru'));
 for(const lang of ['ru','en','ko','de'] as Language[])for(const id of ['last-online','house-of-black-roses','memory-for-two']){
  it(`${lang}: ${id} uses a matching public poster and canonical link`,()=>{
   setLanguage(lang);const d=storyShareDetails(id);
   const name=id+(lang==='ru'?'':'.'+lang)+'.jpg';
   expect(d.mediaAsset).toBe('assets/share/'+name);
   expect(d.mediaUrl).toContain('/assets/share/'+name);
   expect(existsSync('public/'+d.mediaAsset)).toBe(true);
   expect(d.link).toBe('https://t.me/lumi_history_bot?startapp=story_'+id);
   expect(d.caption).toContain(d.title);
   expect(d.caption.length).toBeLessThanOrEqual(200);
  });
 }
});
