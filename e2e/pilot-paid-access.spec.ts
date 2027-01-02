import {test,expect} from '@playwright/test';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {zeroState,marker,step} from './fixtures/story';
import memoryRaw from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import pulseRaw from '../src/content/midnight-pulse/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import type {ProgressDto} from '../src/api/types';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
for(const [storyId,title,end,start] of [
 ['memory-for-two','Память на двоих','mem_ep1_end','mem_ep2_01'],
 ['midnight-pulse','Пульс полуночи','reveal_end','e2_roof'],
] as const) test('first chapter remains free and confirmed season payment opens E2: '+storyId,async({page})=>{
 const ep=parseEpisode(storyId==='memory-for-two'?memoryRaw:pulseRaw);await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_'+storyId));
 let progress:ProgressDto={storyId,seasonId:'season-1',episodeId:ep.id,sceneId:end,...zeroState};
 let price:number|null=null,owned=false,invoiceCount=0,saves=0;
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(u.pathname.endsWith('/bootstrap'))return route.fulfill({status:200,headers:cors,json:{playerId:'test',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:null}});
  if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){expect(owned).toBe(true);progress=r.postDataJSON();saves++;}
   return route.fulfill({status:200,headers:cors,json:{progress:u.searchParams.get('storyId')==='last-online'?null:progress}});
  }
  if(u.pathname.endsWith('/payments/status'))return route.fulfill({status:200,headers:cors,json:{season1Owned:owned,priceStars:price??0,seasonSaleAvailable:price!==null,episodeRewindPriceStars:49}});
  if(u.pathname.endsWith('/payments/invoice')){
   expect(r.postDataJSON()).toEqual({storyId,seasonId:'season-1'});expect(price).not.toBeNull();invoiceCount++;if(invoiceCount===2)owned=true;
   return route.fulfill({status:200,headers:cors,json:{season1Owned:false,priceStars:price,invoiceUrl:'https://t.me/$test'}});
  }
  if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers:cors});
  return route.fulfill({status:404,headers:cors,json:{}});
 });
 await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
 await page.goto('/');await expect(page.getByRole('heading',{name:title})).toBeVisible();
 await expect(page.getByText('Эпизод 1 — бесплатно',{exact:true})).toBeVisible();
 await page.locator('.lumi-season').getByRole('button',{name:'Продолжить',exact:true}).click();
 while(await marker(page)!=='offer' && await page.locator('main[data-scene-id]').count())await step(page,[],ep);
 await expect(page.getByRole('heading',{name:'Покупка продолжения пока недоступна'})).toBeVisible();
 await expect(page.getByRole('button',{name:/Купить за/})).toHaveCount(0);
 expect(invoiceCount).toBe(0);
 price=199;
 await page.getByRole('button',{name:'Проверить доступ'}).click();
 const buy=page.getByRole('button',{name:'Купить за 199 ⭐'});await expect(buy).toBeVisible();
 await page.evaluate(()=>{window.Telegram!.WebApp!.openInvoice=(_url,callback)=>callback?.('cancelled');});
 await buy.click();await expect(page.getByText('Оплата отменена. Доступ не изменён.')).toBeVisible();
 expect(saves).toBe(0);expect(invoiceCount).toBe(1);
 await page.evaluate(()=>{window.Telegram!.WebApp!.openInvoice=(_url,callback)=>callback?.('paid');});
 await buy.click();
 await page.getByRole('button',{name:'Продолжить — Эпизод 2'}).click();
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',start);
 expect(invoiceCount).toBe(2);expect(saves).toBe(1);
});
