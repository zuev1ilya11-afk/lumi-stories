import { expect,test } from '@playwright/test';
import { episodeTwo,enterStory,inheritedState, marker, seed,step } from './fixtures/story';
import { installMockLumiApi,installTelegram,signTelegramInitData } from './fixtures/telegram';
for (const scene of ['ep2_morning_saved','ep2_phone_truth']) {
 test('old save resumes without overwriting flags: '+scene,async({page})=>{
  const state=inheritedState('investigation'); const store=seed(scene,episodeTwo,state);
  await enterStory(page,store);
  expect(store.saves).toHaveLength(0);
  expect(store.progress).toMatchObject(state);
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',scene);
  for(let i=0;i<12 && store.saves.length===0;i++) await step(page,[],episodeTwo);
  expect(store.saves).toHaveLength(1);
  expect(store.progress?.flags).toMatchObject(state.flags);
 });
}
test('autoplay is opt-in and stops for a choice',async({page})=>{
 const store=seed('ep2_recognized',episodeTwo,inheritedState());
 await enterStory(page,store);
 const auto=page.getByRole('button',{name:/Автопродолжение/});
 await expect(auto).toHaveAttribute('aria-pressed','false');
 await auto.click();
 await expect(auto).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.lumi-choice').first()).toBeVisible({timeout:20000});
 await page.waitForTimeout(1800);
 expect(store.saves).toHaveLength(0);
 await page.locator('.lumi-choice').first().click();
 await expect.poll(()=>store.saves.length).toBe(1);
});
test('completed second chapter recap is read-only and free fixture rewind restores entry decisions', async({page})=>{
 const entry=inheritedState('investigation');
 const store=seed('ep3_morning',episodeTwo,{...entry,flags:{...entry.flags,ep2_recognized:'truth'}});
 store.progress!.episodeId='last-online-s1-e3';
 store.progress!.sceneId='ep3_morning';
 store.season1PriceStars=0; store.episodeRewindPriceStars=0;
 const before=structuredClone(store.progress); let rewinds=0;
 await installTelegram(page,await signTelegramInitData());
 await installMockLumiApi(page,store);
 await page.route('http://lumi.test/payments/rewind/*',async route=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
  if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers});return;}
  if(route.request().method()==='POST'){
   expect(route.request().postDataJSON()).toEqual({episodeId:'last-online-s1-e2',allowFreeRewind:true});
   rewinds++;store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e2',sceneId:'ep2_morning',...entry};
  }
  await route.fulfill({headers,json:{episodeId:'last-online-s1-e2',priceStars:0,applied:true}});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Продолжить историю',exact:true}).click();
 await page.getByRole('button',{name:/Эпизод 2:.*Краткая сводка/}).click();
 expect(store.progress).toEqual(before);
 expect(store.saves).toHaveLength(0);
 await page.getByRole('button',{name:'Изменить события — бесплатно'}).click();
 expect(rewinds).toBe(0);
 await page.getByRole('button',{name:'Начать заново бесплатно'}).click();
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','ep2_morning');
 expect(rewinds).toBe(1);
 expect(store.progress).toMatchObject({sceneId:'ep2_morning',...entry});
});
