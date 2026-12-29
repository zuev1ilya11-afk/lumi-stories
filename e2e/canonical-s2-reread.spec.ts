import {expect,test} from '@playwright/test';
import {installTelegram,signTelegramInitData,installMockLumiApi,createMockApiStore} from './fixtures/telegram';
import {savedRoute,replayStep} from './fixtures/reread';
import {marker} from './fixtures/story';
import {parseEpisode} from '../src/story/schema';
import {progressFromDto} from '../src/progress/model';
import type {StoryRuntime} from '../src/story/stories';
import {verifyFinale} from '../supabase/functions/_shared/season2/contract';
import premiereRaw from '../src/content/last-online/season-2/episode-1.json' with {type:'json'};
import firstEndings from '../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};

for(const width of [320,390])test('free S2 reread follows the independent saved original route '+width+'px',async({page})=>{
 test.setTimeout(180000);await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
 const source={playerId:'synthetic',storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_self',...structuredClone(firstEndings.self.state),updatedAt:'2026-12-01T00:00:00Z'};
 const result=verifyFinale(source);expect(result.status).toBe('eligible');if(result.status!=='eligible')throw Error('Missing fixture');
 const ep=parseEpisode(premiereRaw);const story:StoryRuntime={id:'last-online',seasonId:'season-2',firstEpisode:ep,episodes:[ep],free:true};
 const {saved,chosen,scenePath}=await savedRoute(story,1,{initial:progressFromDto(result.origin,ep)});
 const store=createMockApiStore();store.progress=source;await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
 const mutations:string[]=[];page.on('request',req=>{if(req.url().includes('http://lumi.test')&&(req.method()==='PUT'||req.url().includes('/payments/invoice')||req.url().includes('/payments/rewind/invoice')||(req.url().includes('/season2-premiere')||req.url().includes('/last-online-season2-continuation'))&&req.method()==='POST'))mutations.push(req.url());});
 const record={status:'ready',episodePreviewFree:true,season2Owned:false,origin:result.origin,current:saved,revision:scenePath.length-1,completed:true};
 const original=JSON.stringify(record);
 await page.route('http://lumi.test/season2-premiere',async r=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  if(r.request().method()!=='GET')return r.fulfill({status:409,json:{error:'NO_WRITE'},headers});
  return r.fulfill({json:record,headers});
 });
 // The newly registered E2 remains staged off; E1 canonical reread still works
 // independently and must never call a paid or mutable route.
 await page.route('http://lumi.test/last-online-season2-continuation',async r=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  return r.request().method()==='OPTIONS'?r.fulfill({status:204,headers}):r.fulfill({status:404,json:{error:'NOT_FOUND'},headers});
 });
 await page.goto('/');await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
 await page.getByRole('button',{name:'Сезон 2',exact:true}).click();
 await expect(page.locator('[data-episode-id="last-online-s2-e2"]')).toHaveAttribute('data-state','locked');
 await expect(page.getByRole('button',{name:/Изменить сюжет/})).toHaveCount(0);
 await page.getByRole('button',{name:/Перечитать — Эпизод 1/}).click();
 await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id',ep.startSceneId);
 let previous:string|undefined,seen:string[]=[],screenshot=false;
 for(let i=0;i<350&&await marker(page)!=='offer';i++){
  const id=await page.locator('[data-scene-id]').getAttribute('data-scene-id');if(id&&id!==previous){seen.push(id);previous=id;}
  if(await page.locator('[data-replay-choice="original"]').count()&&!screenshot){await page.screenshot({path:test.info().outputPath('s2-reread-choices-'+width+'.png')});screenshot=true;}
  await replayStep(page,ep,chosen);
 }
 await expect(page.getByRole('heading',{name:'Перечитывание завершено'})).toBeVisible();expect(seen).toEqual(scenePath);expect(screenshot).toBe(true);
 await page.getByRole('button',{name:'К основному сюжету'}).click();await expect(page.getByRole('button',{name:/Открыть финал/})).toBeVisible();
 expect(JSON.stringify(record)).toBe(original);expect(mutations).toEqual([]);expect(store.saves).toHaveLength(0);
});
