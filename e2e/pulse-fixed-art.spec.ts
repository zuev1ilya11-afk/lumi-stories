import {expect,test} from '@playwright/test';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import type {ProgressDto} from '../src/api/types';
test('Pixie visible on corrected cover and rooftop',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_midnight-pulse'));
 let progress:ProgressDto={storyId:'midnight-pulse',seasonId:'season-1',episodeId:'midnight-pulse-s1-e1',sceneId:'roof',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
 await page.route('http://lumi.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
 if(u.pathname.endsWith('/bootstrap'))return route.fulfill({headers,json:{playerId:'p',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:null}});
 if(u.pathname.endsWith('/payments/status'))return route.fulfill({headers,json:{season1Owned:false,priceStars:0,seasonSaleAvailable:false,episodeRewindPriceStars:49,storyId:'midnight-pulse',seasonId:'season-1'}});
 if(u.pathname.endsWith('/progress')){if(req.method()==='PUT')progress=req.postDataJSON();return route.fulfill({headers,json:{progress}});}
 if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers,body:''});return route.fulfill({status:404,headers,body:'{}'});
 });
 await page.goto('/');await expect(page.locator('.lumi-season h1')).toHaveText('Пульс полуночи');
 await page.locator('.lumi-season__cover').evaluate(img=>(img as HTMLImageElement).decode());
 await page.screenshot({path:'test-results/pulse-cover-fixed.png',animations:'disabled'});
 await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','roof');
 await page.locator('.lumi-story__backdrop').last().evaluate(img=>(img as HTMLImageElement).decode());
 await page.screenshot({path:'test-results/pulse-rooftop-fixed.png',animations:'disabled'});
});
