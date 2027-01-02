import {test,expect,type Page} from '@playwright/test';
import type {AdminAnalyticsReport} from '../src/api/types';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';

const ids=[
  ...Array.from({length:5},(_,i)=>'last-online-s1-e'+(i+1)),
  'last-online-s2-e1',
  ...Array.from({length:5},(_,i)=>'house-of-black-roses-s1-e'+(i+1)),
  'house-of-black-roses-s2-e1',
  'memory-for-two-s1-e1','memory-for-two-s1-e2',
  'midnight-pulse-s1-e1','midnight-pulse-s1-e2',
  'white-noise-s1-e1',
];
const first=['last-online-s1-e1','house-of-black-roses-s1-e1','memory-for-two-s1-e1','midnight-pulse-s1-e1','white-noise-s1-e1'];
// Visible screenshots contain simulated numbers and synthetic reader codes only.
const report:AdminAnalyticsReport={
  updatedAt:'2026-12-28T19:00:00Z',registered:24,registeredToday:3,excludedTests:1,
  total:{opened:18,startedFirst:12,finishedFirst:7,payingReaders:2,purchases:2,stars:198},
  today:{opened:5,startedFirst:3,finishedFirst:4,payingReaders:1,purchases:1,stars:49},
  retention:{d1:{eligible:4,returned:3,rate:75},d7:{eligible:0,returned:0,rate:null}},
  episodes:ids.map((episodeId,i)=>({episodeId,started:Math.max(1,10-i),finished:Math.max(0,7-i),todayStarted:i===0?2:0,todayFinished:i===0?3:0})),
  readers:Array.from({length:6},(_,i)=>({
    code:'demo00'+(i+1),lastActivity:'2026-12-28T18:'+String(45-i).padStart(2,'0')+':00Z',
    started:first.slice(0,Math.max(0,5-i)),finished:first.slice(0,Math.max(0,4-i)),
  })),
  readerCount:6,
};
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,OPTIONS','Content-Type':'application/json'};

async function open(page:Page,width:number){
  await page.setViewportSize({width,height:width===320?640:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
  const init=await signTelegramInitData();
  const store=createMockApiStore(false);let requests=0;
  await installTelegram(page,init);await installMockLumiApi(page,store);
  await page.route('http://lumi.test/bootstrap',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({headers,json:{playerId:'demo-account',telegramUserId:555111,adminAnalytics:true,season1Owned:false,season1PriceStars:149,episodeRewindPriceStars:49,progress:null}});
  });
  await page.route('http://lumi.test/admin/analytics',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-telegram-init-data']).toBe(init);
    requests++;
    return route.fulfill({headers,json:report});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await page.getByRole('button',{name:/Статистика LUMI/}).click();
  await expect(page.getByText('198 ⭐',{exact:true})).toBeVisible();
  return {store,count:()=>requests};
}

for(const width of [320,390])test('compact story and reader details at '+width,async({page},info)=>{
  const result=await open(page,width);
  const stories=page.getByRole('region',{name:'Статистика по историям'});
  const readers=page.getByRole('region',{name:'Читатели'});
  await expect(stories.getByText('Глава 1 · уникальные читатели.',{exact:true})).toBeVisible();
  await expect(stories.getByRole('button')).toHaveCount(5);
  await expect(readers.getByRole('button')).toHaveCount(6);
  await expect(page.locator('.lumi-admin__episode')).toHaveCount(0);
  await expect(page.locator('.lumi-admin__reader-details')).toHaveCount(0);
  await expect(page.getByText('75%',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:info.outputPath('admin-after-'+width+'.png'),fullPage:true,animations:'disabled'});

  const method=page.locator('.lumi-admin__retention-method summary');
  await method.focus();await method.press('Enter');
  await expect(page.locator('.lumi-admin__retention-method')).toHaveAttribute('open','');
  await method.press('Space');
  await expect(page.locator('.lumi-admin__retention-method')).not.toHaveAttribute('open','');

  const last=stories.getByRole('button',{name:/Последний онлайн/});
  await last.focus();await last.press('Enter');
  await expect(last).toHaveAttribute('aria-expanded','true');
  await expect(stories.getByText('Сезон 2 · Глава 1',{exact:true})).toBeVisible();
  await expect(page.locator('.lumi-admin__episode')).toHaveCount(6);
  const reader=readers.getByRole('button',{name:/#demo001/});
  await reader.focus();await reader.press('Space');
  await expect(reader).toHaveAttribute('aria-expanded','true');
  await expect(readers.locator('.lumi-admin__reader-details p').filter({hasText:'Белый шум'})).toContainText('Начата');
  await expect(readers.getByText('✓ 1 гл.',{exact:true}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:info.outputPath('admin-expanded-'+width+'.png'),fullPage:true,animations:'disabled'});

  await page.getByRole('button',{name:'Сегодня',exact:true}).click();
  await expect(last).toContainText('2 начали · 3 дочитали');
  await expect(last).not.toContainText('70%');
  await expect(stories.getByText('Глава 1',{exact:true}).locator('..')).toContainText('2 → 3');
  await expect(page.getByText('75%',{exact:true})).toBeVisible();
  await last.press('Space');
  await expect(last).toHaveAttribute('aria-expanded','false');
  await reader.press('Enter');
  await expect(reader).toHaveAttribute('aria-expanded','false');
  expect(result.count()).toBe(1);
  expect(result.store.saves).toEqual([]);
});
