import {test, expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
for(const width of [320,390]) test(`reader returns to catalogue without a write at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(true);
  await installMockLumiApi(page,store);
  await page.goto('/');
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  for(const [title,id] of [['Последний онлайн','last-online'],['Дом чёрных роз','house-of-black-roses'],['Память на двоих','memory-for-two']]){
    await page.getByRole('button',{name:`Открыть историю «${title}»`}).click();
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',id);
    await page.getByRole('button',{name:/Эпизод 1:.*Начать/}).click();
    await expect(page.getByTestId('story-stage')).toBeVisible();
    await expect(page.getByRole('button',{name:'Меню',exact:true})).toHaveText('‹');
    await page.getByRole('button',{name:'Меню',exact:true}).click();
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',id);
    await page.getByRole('button',{name:'Назад',exact:true}).click();
    await expect(page.getByRole('region',{name:'Истории',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Истории',exact:true})).toHaveAttribute('aria-current','page');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await page.screenshot({path:`test-results/ux-back-library-${width}.png`,animations:'disabled'});
  expect(store.saves).toEqual([]);
});

test('payment recovery checks the server without a second invoice',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(false);
  store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e1',sceneId:'ep1_end_paywall',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  await installMockLumiApi(page,store);
  let invoices=0, checks=0;
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
  await page.route('http://lumi.test/payments/invoice**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    invoices++;
    await route.fulfill({headers,json:{season1Owned:false,priceStars:149,invoiceUrl:'https://t.me/$test_invoice'}});
  });
  await page.route('http://lumi.test/payments/status**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    checks++;
    if(checks<=2)return route.fulfill({status:503,headers,json:{error:'TEMPORARY_FAILURE'}});
    store.season1Owned=true;
    await route.fulfill({headers,json:{storyId:'last-online',seasonId:'season-1',season1Owned:true,priceStars:149,episodeRewindPriceStars:49}});
  });
  await page.goto('/');
  await page.evaluate(()=>{window.Telegram!.WebApp!.openInvoice=(_url,callback)=>callback?.('paid');});
  await page.getByRole('button',{name:'Продолжить историю'}).click();
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  for(let i=0;i<20 && await page.getByRole('button',{name:'Купить за 149 ⭐'}).count()===0;i++) await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await page.getByRole('button',{name:'Купить за 149 ⭐'}).click();
  const check=page.getByRole('button',{name:'Проверить оплату'});
  await expect(check).toBeEnabled();
  await expect(page.getByRole('button',{name:'Купить за 149 ⭐'})).toHaveCount(0);
  await check.click();
  await expect(page.getByRole('status')).toContainText('Не удалось проверить оплату');
  await page.screenshot({path:'test-results/ux-payment-recovery.png',animations:'disabled'});
  await check.click();
  await expect(page.getByRole('button',{name:'Продолжить — Эпизод 2'})).toBeVisible();
  expect(invoices).toBe(1);
  expect(store.saves).toEqual([]);
});
