import {test,expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
import type {AdminAnalyticsReport} from '../src/api/types';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const example:AdminAnalyticsReport={
 updatedAt:'2026-12-28T19:00:00Z',registered:24,registeredToday:3,excludedTests:1,
 today:{opened:5,startedFirst:3,finishedFirst:4,payingReaders:1,purchases:1,stars:49},
 total:{opened:18,startedFirst:12,finishedFirst:7,payingReaders:2,purchases:2,stars:198},
 episodes:[
  {episodeId:'last-online-s1-e1',started:10,finished:7,todayStarted:2,todayFinished:3},
  {episodeId:'last-online-s1-e2',started:5,finished:2,todayStarted:1,todayFinished:0},
  {episodeId:'house-of-black-roses-s1-e1',started:7,finished:3,todayStarted:1,todayFinished:1},
  {episodeId:'memory-for-two-s1-e1',started:4,finished:2,todayStarted:0,todayFinished:0},
 ],
 readers:[{code:'demo001',lastActivity:'2026-12-28T18:45:00Z',started:['last-online-s1-e1','house-of-black-roses-s1-e1'],finished:['last-online-s1-e1']}],
 readerCount:1,
};
async function setup(page:import('@playwright/test').Page,admin:boolean,reportStatus=200){
 const init=await signTelegramInitData();const store=createMockApiStore();
 await installTelegram(page,init);await installMockLumiApi(page,store);
 await page.route('http://lumi.test/bootstrap',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  return r.fulfill({status:200,headers:cors,json:{playerId:'demo-account',telegramUserId:555111,adminAnalytics:admin,season1Owned:false,season1PriceStars:149,episodeRewindPriceStars:49,progress:null}});
 });
 let calls=0;
 await page.route('http://lumi.test/admin/analytics',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  calls++;
  expect(r.request().headers()['x-telegram-init-data']).toBe(init);
  return r.fulfill({status:reportStatus,headers:cors,json:reportStatus===200?example:{error:'FORBIDDEN'}});
 });
 await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
 await page.goto('/');await page.getByRole('button',{name:'Настройки',exact:true}).click();
 return {calls:()=>calls,store};
}
test('owner can use the private report, mobile fits and today has no false cohort rate',async({page})=>{
 const result=await setup(page,true);await page.getByRole('button',{name:/Статистика LUMI/}).click();
 await expect(page.getByRole('heading',{name:'Статистика',exact:true})).toBeVisible();
 await expect(page.getByText('70%',{exact:true})).toBeVisible();
 await expect(page.getByText('198 ⭐',{exact:true})).toBeVisible();
 await expect(page.getByText('#demo001')).toBeVisible();
 if(process.env.LUMI_ADMIN_SHOTS)await page.screenshot({path:process.env.LUMI_ADMIN_SHOTS+'/owner-demo.png',fullPage:true});
 await page.getByRole('button',{name:'Сегодня',exact:true}).click();
 await expect(page.getByText('2 начали · 3 дочитали',{exact:true})).toBeVisible();
 await expect(page.locator('.lumi-admin__bar')).toHaveCount(0);
 await page.setViewportSize({width:320,height:640});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Назад',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Настройки LUMI'})).toBeVisible();
 expect(result.calls()).toBe(1);expect(result.store.saves).toEqual([]);
});
test('ordinary reader cannot see the admin button or trigger data fetch',async({page})=>{
 const result=await setup(page,false,403);
 await expect(page.getByRole('button',{name:/Статистика LUMI/})).toHaveCount(0);
 expect(result.calls()).toBe(0);
});
test('server permission denial never renders a report',async({page})=>{
 await setup(page,true,403);await page.getByRole('button',{name:/Статистика LUMI/}).click();
 await expect(page.getByRole('alert')).toContainText('Статистика недоступна');
 await expect(page.locator('.lumi-admin__grid')).toHaveCount(0);
});
