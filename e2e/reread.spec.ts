import {expect,test} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import last1 from '../src/content/last-online/season-1/episode-1.json' with {type:'json'};
import last2 from '../src/content/last-online/season-1/episode-2.json' with {type:'json'};
import last3 from '../src/content/last-online/season-1/episode-3.json' with {type:'json'};
import roses1 from '../src/content/house-of-black-roses/season-1/episode-1.json' with {type:'json'};
import roses2 from '../src/content/house-of-black-roses/season-1/episode-2.json' with {type:'json'};
import pilot1 from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
const runtimes={'last-online':[last1,last2],'house-of-black-roses':[roses1,roses2],'memory-for-two':[pilot1]};

import {marker,step,zeroState} from './fixtures/story';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';

for(const storyId of ['last-online','house-of-black-roses','memory-for-two'])test(`free reread of ${storyId} stays local and stops at last completed episode`,async({page})=>{
  test.setTimeout(180000);await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  const episodes=runtimes[storyId as keyof typeof runtimes].map(parseEpisode);
  const story={firstEpisode:episodes[0],episodes,seasonId:'season-1'};
  const terminal=story.firstEpisode.scenes.find(s=>s.kind==='terminal')!;
  const active=story.episodes[1]??story.firstEpisode;
  const saved:ProgressDto={storyId,seasonId:story.seasonId,episodeId:active.id,sceneId:story.episodes[1]?active.startSceneId:terminal.id,junhoScore:6,taeyunScore:4,truthScore:2,riskScore:1,flags:{original:true}};
  const store=createMockApiStore(false);store.season1PriceStars=storyId==='house-of-black-roses'?249:storyId==='memory-for-two'?0:149;store.progress=storyId==='last-online'?structuredClone(saved):null;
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
  for(let i=0;i<350&&await marker(page)!=='offer';i++)await step(page,[],story.firstEpisode);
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
  store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e3',sceneId:last3.startSceneId,...zeroState};
  const saved=structuredClone(store.progress); await installMockLumiApi(page,store);
  const mutations:string[]=[];page.on('request',req=>{if(req.url().includes('http://lumi.test')&&(req.method()==='PUT'||req.url().includes('/payments/invoice')||req.url().includes('/payments/rewind/invoice')))mutations.push(req.url());});
  await page.goto('/');await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
  await page.getByRole('button',{name:'Перечитать с начала'}).click();
  const first=parseEpisode(last1),second=parseEpisode(last2);
  for(let i=0;i<350&&await marker(page)!=='offer';i++)await step(page,[],first);
  await expect(page.getByRole('heading',{name:'Эпизод перечитан'})).toBeVisible();
  await page.getByRole('button',{name:'Перечитать — Эпизод 2'}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',second.startSceneId);
  await page.getByRole('button',{name:'Выйти из перечитывания'}).click();
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',saved.sceneId);
  expect(store.progress).toEqual(saved);expect(mutations).toEqual([]);
});
