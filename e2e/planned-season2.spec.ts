import {expect, test} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';

const stories=['memory-for-two','midnight-pulse','white-noise'] as const;
const locales={
  ru:{label:'Сезон 2',note:'В разработке. Доступ после выхода и подтверждённого завершения сезона 1.'},
  en:{label:'Season 2',note:'In development. Access after release and verified completion of season 1.'},
  de:{label:'Staffel 2',note:'In Arbeit. Verfügbar nach Veröffentlichung und bestätigtem Abschluss von Staffel 1.'},
  ko:{label:'시즌 2',note:'제작 중입니다. 공개 후 시즌 1 완료가 확인되면 이용할 수 있습니다.'},
} as const;
const cases=[
  ...stories.flatMap(storyId=>[320,390].map(width=>({storyId,width,lang:'ru' as const}))),
  ...(['en','de','ko'] as const).map(lang=>({storyId:'white-noise',width:320,lang})),
];

for(const {storyId,width,lang} of cases) test(`planned S2 ${storyId} ${width}px ${lang}`,async ({page},testInfo)=>{
  await page.setViewportSize({width,height:width===320?568:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(language=>localStorage.setItem('lumi:language',language),lang);
  await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,`story_${storyId}`));
  const store=createMockApiStore(false);
  await installMockLumiApi(page,store);
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,OPTIONS','Content-Type':'application/json'};
  // Match the premiere fixture: White Noise has no S1 sale yet. Subscription
  // is a read-only mocked preference; the screenshot must not show a false error.
  if(storyId==='white-noise')await page.route('http://lumi.test/payments/status?*',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({headers,json:{season1Owned:false,priceStars:0,seasonSaleAvailable:false,episodeRewindPriceStars:49,storyId,seasonId:'season-1'}});
  });
  await page.route('http://lumi.test/chapter-subscription?*',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    expect(route.request().method()).toBe('GET');
    return route.fulfill({headers,json:{subscribed:false}});
  });
  const s2Calls:string[]=[];
  page.on('request',req=>{
    if(req.url().includes('season2-premiere'))s2Calls.push(req.url());
  });
  await page.goto('/');
  await page.addStyleTag({content:':root {--lumi-safe-top:40px; --lumi-safe-bottom:22px;}'});
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
  const nav=page.locator('[data-season2-status="planned"]');
  await expect(nav).toBeVisible();
  const season2=nav.getByRole('button',{name:locales[lang].label,exact:true});
  await expect(season2).toBeDisabled();
  await expect(season2).toHaveAccessibleDescription(locales[lang].note);
  await expect(page.getByText(locales[lang].note,{exact:true})).toBeVisible();
  await expect(page.locator('.lumi-season__play')).toBeEnabled();
  await expect(page.locator('.lumi-episode')).toHaveCount(storyId==='white-noise'?7:5);
  await page.locator('.lumi-season__cover').evaluate((el:HTMLImageElement)=>el.decode());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  expect(await season2.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  expect(s2Calls).toEqual([]);
  expect(store.saves).toEqual([]);
  await page.screenshot({path:testInfo.outputPath(`planned-${storyId}-${width}-${lang}.png`),animations:'disabled',fullPage:true});
});
