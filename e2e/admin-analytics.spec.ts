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

test('owner configures early-season sale and compact editor persists after reopening',async({page})=>{
 await setup(page,true);
 let writes=0;
 let rows=[
  {storyId:'last-online',seasonId:'season-1',priceStars:149 as number|null,version:1,publishedEpisodes:5,totalEpisodes:5,saleReady:true},
  {storyId:'house-of-black-roses',seasonId:'season-1',priceStars:249 as number|null,version:1,publishedEpisodes:5,totalEpisodes:5,saleReady:true},
  {storyId:'memory-for-two',seasonId:'season-1',priceStars:null as number|null,version:1,publishedEpisodes:3,totalEpisodes:5,saleReady:false},
  {storyId:'midnight-pulse',seasonId:'season-1',priceStars:null as number|null,version:1,publishedEpisodes:3,totalEpisodes:5,saleReady:false},
  {storyId:'last-online',seasonId:'season-2',priceStars:null as number|null,version:1,publishedEpisodes:2,totalEpisodes:5,saleReady:false},
 ];
 const priceCors={...cors,'Access-Control-Allow-Methods':'GET,PUT,OPTIONS'};
 await page.route('http://lumi.test/admin/prices',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:priceCors});
  if(route.request().method()==='GET')return route.fulfill({status:200,headers:priceCors,json:{seasons:rows}});
  const body=route.request().postDataJSON();expect(body).toEqual({storyId:'memory-for-two',seasonId:'season-1',priceStars:199,version:1});writes++;
  const updated={...rows[2],priceStars:199,version:2,saleReady:true};rows=rows.map((r,i)=>i===2?updated:r);
  return route.fulfill({status:200,headers:priceCors,json:{season:updated}});
 });
 await page.getByRole('button',{name:/Статистика LUMI/}).click();
 await page.getByRole('button',{name:'Цены',exact:true}).click();
 const memory=page.getByRole('region',{name:'Память на двоих · Сезон 1'});
 await expect(memory.getByText('Продажа ещё закрыта')).toBeVisible();
 await expect(page.getByRole('region',{name:'Последний онлайн · Сезон 1'}).getByText('149 ⭐')).toBeVisible();
 await expect(page.getByRole('region',{name:'Последний онлайн · Сезон 2'}).getByText('Продажа ещё закрыта')).toBeVisible();
 await expect(page.getByRole('spinbutton')).toHaveCount(0);
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  if(process.env.LUMI_ADMIN_SHOTS)await page.screenshot({path:process.env.LUMI_ADMIN_SHOTS+'/pricing-'+width+'.png',fullPage:true});
 }
 await memory.getByRole('button',{name:/Изменить цену/}).click();
 await expect(page.getByRole('spinbutton')).toHaveCount(1);
 await memory.getByRole('spinbutton').fill('199');
 await memory.getByRole('button',{name:'Сохранить цену'}).click();expect(writes).toBe(0);
 await memory.getByRole('button',{name:'Подтвердить'}).click();
 await expect(memory.getByText('Цена сохранена')).toBeVisible();expect(writes).toBe(1);
 await expect(memory.getByText('Продажа открыта')).toBeVisible();
 if(process.env.LUMI_ADMIN_SHOTS)await page.screenshot({path:process.env.LUMI_ADMIN_SHOTS+'/pricing-expanded.png',fullPage:true});
 await page.getByRole('button',{name:'Статистика',exact:true}).click();
 await page.getByRole('button',{name:'Цены',exact:true}).click();
 await expect(memory.getByText('199 ⭐')).toBeVisible();
 await memory.getByRole('button',{name:/Изменить цену/}).click();
 await expect(memory.getByRole('spinbutton')).toHaveValue('199');
 expect(writes).toBe(1);
});
