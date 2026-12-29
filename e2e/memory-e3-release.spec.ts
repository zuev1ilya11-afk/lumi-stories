import {test,expect} from '@playwright/test';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {marker,step,zeroState} from './fixtures/story';
import e1raw from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import e2raw from '../src/content/memory-for-two/season-1/episode-2.json' with {type:'json'};
import e3raw from '../src/content/memory-for-two/season-1/episode-3.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import {enumeratePaths} from '../src/story/validator';
import type {ProgressDto} from '../src/api/types';
const [e1,e2,e3]=[e1raw,e2raw,e3raw].map(parseEpisode);
const e1state=enumeratePaths(e1,zeroState)[40].state;
const prior=enumeratePaths(e2,e1state)[40].state;
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
for(const [kind,width,owned] of [['paid',390,true],['personal-free',320,true],['legacy-only',320,false]] as const)test('E3 integrated '+kind+' '+width,async({page})=>{
 test.setTimeout(60_000);await page.setViewportSize({width,height:width===320?640:844});await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_memory-for-two'));
 const priorDto:ProgressDto={storyId:'memory-for-two',seasonId:'season-1',episodeId:e2.id,sceneId:'mem_ep2_29',...prior};
 let progress=structuredClone(priorDto);const writes:ProgressDto[]=[];let invoices=0;
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/bootstrap'))return route.fulfill({status:200,headers,json:{playerId:'test',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:null}});
  if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){expect(owned).toBe(true);progress=r.postDataJSON();writes.push(progress);}
   return route.fulfill({status:200,headers,json:{progress:u.searchParams.get('storyId')==='last-online'?null:progress}});
  }
  if(u.pathname.endsWith('/payments/status'))return route.fulfill({status:200,headers,json:{season1Owned:owned,priceStars:199,seasonSaleAvailable:true,episodeRewindPriceStars:kind==='personal-free'?0:49}});
  if(u.pathname.endsWith('/payments/invoice')){invoices++;return route.fulfill({status:409,headers,json:{error:'TEST_NO_REAL_PAYMENT'}});}
  if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers});
  return route.fulfill({status:404,headers,json:{}});
 });
 await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
 await page.goto('/');await expect(page.getByRole('heading',{name:'Память на двоих'})).toBeVisible();
 await expect(page.locator('[data-episode-id="memory-for-two-s1-e3"]')).toContainText(owned?'Доступно':'199 ⭐');
 await page.locator('.lumi-season__play').click();
 while(await marker(page)!=='offer' && await page.locator('main[data-scene-id]').count())await step(page,[],e2);
 if(!owned){
  await expect(page.getByRole('button',{name:'Купить за 199 ⭐'})).toBeVisible();expect(writes).toEqual([]);expect(invoices).toBe(0);
  await page.screenshot({path:'test-results/memory-e3-legacy-locked.png'});
  return;
 }
 await page.getByRole('button',{name:'Продолжить — Эпизод 3'}).click();
 const story=page.locator('[data-scene-id="mem_ep3_01"]');
 await expect(story).toBeVisible();expect(writes).toHaveLength(1);
 expect(writes[0]).toEqual({...priorDto,episodeId:e3.id,sceneId:e3.startSceneId});
 expect(invoices).toBe(0);
 await page.screenshot({path:'test-results/memory-e3-'+kind+'.png'});
 await page.reload();await expect(page.getByRole('heading',{name:'Память на двоих'})).toBeVisible();
 await page.locator('.lumi-season__play').click();await expect(story).toBeVisible();expect(writes).toHaveLength(1);
});
