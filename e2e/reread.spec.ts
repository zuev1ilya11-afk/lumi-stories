import {expect,test} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import {marker} from './fixtures/story';
import {savedRoute,replayStep,fixtureRuntime} from './fixtures/reread';

import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';

for(const storyId of ['last-online','house-of-black-roses','memory-for-two','midnight-pulse'])test(`free reread of ${storyId} stays local and stops at last completed episode`,async({page})=>{
  test.setTimeout(180000);await page.setViewportSize(storyId==='memory-for-two'||storyId==='midnight-pulse'?{width:320,height:568}:{width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  const story=fixtureRuntime(storyId);
  const {saved,chosen}=await savedRoute(story,1,{partial:true});
  const store=createMockApiStore(false);store.season1PriceStars=storyId==='house-of-black-roses'?249:storyId==='memory-for-two'||storyId==='midnight-pulse'?0:149;store.progress=storyId==='last-online'?structuredClone(saved):null;
  await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.route('http://lumi.test/progress?**',async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const id=new URL(route.request().url()).searchParams.get('storyId');
    await route.fulfill({json:{progress:id===storyId?saved:null},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  const mutations:string[]=[];
  page.on('request',req=>{if(req.url().includes('http://lumi.test')&&(req.method()==='PUT'||req.url().includes('/payments/invoice')||req.url().includes('/payments/rewind/invoice')))mutations.push(req.url());});
  await page.goto('/');
  if(storyId==='last-online')await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
  else{
    await page.getByRole('button',{name:'Истории',exact:true}).click();
    await page.locator('.lumi-story-card[data-story-id="'+storyId+'"]').click();
  }
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
  const read=page.getByRole('button',{name:'Перечитать с начала'});
  await expect(read).toBeVisible();
  await page.screenshot({path:`test-results/reread-season-${storyId}.png`,animations:'disabled'});
  // Original paid rewind is still present and has not been opened.
  await page.getByRole('button',{name:/Эпизод 1:.*Краткая сводка/}).click();
  await expect(page.getByRole('button',{name:'Изменить события — 49 ⭐'})).toBeVisible();
  await page.screenshot({path:`test-results/reread-recap-${storyId}.png`,animations:'disabled'});
  await page.getByRole('button',{name:'Перечитать с начала'}).click();
  await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id',story.firstEpisode.startSceneId);
  await page.screenshot({path:`test-results/reread-play-${storyId}.png`,animations:'disabled'});
  for(let i=0;i<350&&await marker(page)!=='offer';i++)await replayStep(page,story.firstEpisode,chosen);
  await expect(page.getByRole('heading',{name:'Перечитывание завершено'})).toBeVisible();
  await expect(page.getByText('Основной прогресс и прежние решения сохранены.')).toBeVisible();
  await expect(page.getByRole('button',{name:/Перечитать — Эпизод 2/})).toHaveCount(0);
  await page.screenshot({path:`test-results/reread-end-${storyId}.png`,animations:'disabled'});
  await page.getByRole('button',{name:'К основному сюжету'}).click();
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',saved.sceneId);
  expect(mutations).toEqual([]);expect(store.saves).toEqual([]);
});

test('a first-time reader cannot reread an unfinished story',async({page})=>{
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(false);await installMockLumiApi(page,store);await page.goto('/');
  await page.getByRole('button',{name:'Начать историю',exact:true}).click();
  await expect(page.getByRole('button',{name:'Перечитать с начала'})).toHaveCount(0);
  expect(store.saves).toEqual([]);
});

test('rereading two completed episodes continues locally without charging and can exit midway',async({page})=>{
  test.setTimeout(180000);await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(false);
  const story=fixtureRuntime('last-online');const route=await savedRoute(story,2,{partial:true});
  const saved=route.saved;store.progress=structuredClone(saved);await installMockLumiApi(page,store);
  const mutations:string[]=[];page.on('request',req=>{if(req.url().includes('http://lumi.test')&&(req.method()==='PUT'||req.url().includes('/payments/invoice')||req.url().includes('/payments/rewind/invoice')))mutations.push(req.url());});
  await page.goto('/');await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
  await page.getByRole('button',{name:'Перечитать с начала'}).click();
  const [first,second]=story.episodes;
  for(let i=0;i<350&&await marker(page)!=='offer';i++)await replayStep(page,first,route.chosen);
  await expect(page.getByRole('heading',{name:'Эпизод перечитан'})).toBeVisible();
  await page.getByRole('button',{name:'Перечитать — Эпизод 2'}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',second.startSceneId);
  await page.getByRole('button',{name:'Выйти из перечитывания'}).click();
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',saved.sceneId);
  expect(store.progress).toEqual(saved);expect(mutations).toEqual([]);
});


test('impossible legacy checkpoint cannot open alternate free route; original paid rewrite remains',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());
 const story=fixtureRuntime('last-online'),{saved}=await savedRoute(story,1,{partial:true});
 saved.truthScore=9999;const store=createMockApiStore(false);store.progress=saved;await installMockLumiApi(page,store);
 await page.goto('/');await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
 await page.getByRole('button',{name:'Перечитать с начала'}).click();
 await expect(page.getByText('Не удалось восстановить выбранные решения.')).toBeVisible();
 await expect(page.locator('[data-scene-id]')).toHaveCount(0);
 await page.getByRole('button',{name:'К основному сюжету'}).click();
 await page.getByRole('button',{name:/Эпизод 1:.*Краткая сводка/}).click();
 await expect(page.getByRole('button',{name:'Изменить события — 49 ⭐'})).toBeVisible();
 expect(store.saves).toHaveLength(0);
});

test('ambiguous Rose legacy save offers only the three provably identical earlier chapters',async({page})=>{
 await page.setViewportSize({width:320,height:568});await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());
 const story=fixtureRuntime('house-of-black-roses');const {saved,chosen}=await savedRoute(story,5,{overrides:{gothic_ep4_evidence_choice:'gothic4_release_proof',gothic_ep5_proof_choice:'gothic5_proof_crow'}});
 const store=createMockApiStore(false);await installMockLumiApi(page,store);
 await page.route('http://lumi.test/progress?**',async r=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({json:{progress:new URL(r.request().url()).searchParams.get('storyId')===story.id?saved:null},headers:{'Access-Control-Allow-Origin':'*'}});});
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();await page.locator('.lumi-story-card[data-story-id="house-of-black-roses"]').click();
 await page.getByRole('button',{name:'Перечитать с начала'}).click();await expect(page.getByText('Подтверждённые главы: 3. Остальные выбранные решения не удалось восстановить.')).toBeVisible();
 await page.screenshot({path:test.info().outputPath('ambiguous-legacy-prefix.png')});
 await page.getByRole('button',{name:'Перечитать подтверждённые главы'}).click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',story.firstEpisode.startSceneId);
 for(let i=0;i<30&&!(await page.locator('[data-replay-choice="original"]').count());i++)await replayStep(page,story.firstEpisode,chosen);
 await expect(page.locator('[data-replay-choice="original"]')).toBeEnabled();await expect(page.locator('[data-replay-choice="locked"]').first()).toBeDisabled();
 await page.getByRole('button',{name:'Выйти из перечитывания'}).click();expect(store.saves).toHaveLength(0);
});
