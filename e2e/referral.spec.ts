import {test,expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
const token='c82b1220-82a8-4fe9-9908-3d8712bc43e4';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
test('eligible reader sees a bounded bonus and personalized link',async({page})=>{
 const init=await signTelegramInitData();
 await installTelegram(page,init);await installMockLumiApi(page,createMockApiStore(false));
 await page.route('http://lumi.test/referral/offer',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  expect(r.request().headers()['x-telegram-init-data']).toBe(init);
  expect(r.request().postDataJSON()).toEqual({storyId:'last-online'});
  await r.fulfill({status:200,headers:cors,json:{status:'available',remaining:7,token,rewardStoryId:'house-of-black-roses'}});
 });
 await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
 await page.goto('/');await page.getByRole('button',{name:'Начать историю',exact:true}).click();
 await expect(page.getByRole('button',{name:/Первые 10/})).toBeVisible();
 await expect(page.locator('.lumi-referral-cta')).toContainText('Осталось подарков: 7');
 await page.locator('.lumi-referral-cta').scrollIntoViewIfNeeded();
 await page.screenshot({path:'test-results/referral-banner.png',animations:'disabled'});
 await page.getByRole('button',{name:/Первые 10/}).click();
 const d=page.getByRole('dialog');
 await expect(d.getByRole('textbox',{name:'Ссылка на историю'})).toHaveValue('https://t.me/lumi_history_bot?startapp=ref_last-online_'+token);
 await expect(d.getByText('Новый читатель должен открыть персональную ссылку и начать первую главу. Один подарок на аккаунт.')).toBeVisible();
 await page.screenshot({path:'test-results/referral-share.png',animations:'disabled'});
 await page.setViewportSize({width:320,height:640});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('closed campaign never displays a promotional banner; ordinary share works',async({page})=>{
 const init=await signTelegramInitData();
 await installTelegram(page,init);await installMockLumiApi(page,createMockApiStore(false));
 await page.route('http://lumi.test/referral/offer',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  await r.fulfill({status:200,headers:cors,json:{status:'closed',remaining:0}});
 });
 await page.goto('/');await page.getByRole('button',{name:'Начать историю',exact:true}).click();
 await expect(page.locator('.lumi-referral-cta')).toHaveCount(0);
 await page.getByRole('button',{name:'Поделиться историей',exact:true}).click();
 await expect(page.getByText('Все 10 подарков уже выданы.')).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Ссылка на историю'})).toHaveValue('https://t.me/lumi_history_bot?startapp=story_last-online');
});
test('invitation opens the correct story, leaving is not an episode start, returning can start',async({page})=>{
 const recipient=555222;
 const init=await signTelegramInitData(recipient,1_800_000_000,'ref_house-of-black-roses_'+token);
 const store=createMockApiStore(false);store.season1PriceStars=249;
 await installTelegram(page,init,recipient);await installMockLumiApi(page,store);
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Дом чёрных роз',exact:true})).toBeVisible();
 expect(store.analytics.filter(x=>x==='episode_started')).toHaveLength(0);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Дом чёрных роз',exact:true})).toBeVisible();
 expect(store.analytics.filter(x=>x==='episode_started')).toHaveLength(0);
 await page.getByRole('button',{name:'Начать',exact:true}).click();
 await expect.poll(()=>store.analytics.filter(x=>x==='episode_started').length).toBe(1);
 expect(store.saves).toEqual([]);
});
test('gifted recipient sees full access after relaunch without requiring invoice',async({page})=>{
 const store=createMockApiStore(true);store.season1PriceStars=0;
 const init=await signTelegramInitData(555333,1_800_000_000,'story_house-of-black-roses');
 await installTelegram(page,init,555333);await installMockLumiApi(page,store);
 await page.goto('/');
 await expect(page.getByText('Сезон открыт для вашего аккаунта.')).toBeVisible();
 await expect(page.getByText('Полный сезон · 249 ⭐')).toHaveCount(0);
 await page.reload();
 await expect(page.getByText('Сезон открыт для вашего аккаунта.')).toBeVisible();
});
