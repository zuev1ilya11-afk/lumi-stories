import {test, expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
const stories = [
  {id:'last-online', title:'Последний онлайн', price:149},
  {id:'house-of-black-roses', title:'Дом чёрных роз', price:249},
  {id:'memory-for-two', title:'Память на двоих', price:0},
];
for (const story of stories) for (const width of [390,320]) {
  test(`season ${story.id} at ${width} px`, async ({page})=>{
    await page.setViewportSize({width,height:width===320?568:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installTelegram(page,`${await signTelegramInitData()}&start_param=story_${story.id}`);
    const store=createMockApiStore(false);store.season1PriceStars=story.price;
    await installMockLumiApi(page,store);
    await page.goto('/');
    await page.addStyleTag({content:':root {--lumi-safe-top: 40px; --lumi-safe-bottom: 22px;}'});
    await expect(page.getByRole('heading',{name:story.title,exact:true})).toBeVisible();
    await page.locator('.lumi-season__cover').evaluate(async el=>{if (el instanceof HTMLImageElement) {await el.decode();return;}
      const url=getComputedStyle(el).backgroundImage.match(/url\("(.*?)"\)/)?.[1];
      if(url){const img=new Image();img.src=url;await img.decode();}
    });
    await page.screenshot({path:`test-results/${process.env.SEASON_SNAPSHOT??'after'}-${story.id}-${width}.png`,animations:'disabled',fullPage:true});
    await expect(page.getByRole('button',{name:'Начать',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Поделиться историей'})).toBeVisible();
    await expect(page.locator('.lumi-episode')).toHaveCount(5);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    expect(store.saves).toEqual([]);
  });
}

for(const width of [390,320]) for(const owned of [false,true]) test(`completed first episode, access ${owned}, viewport ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page,`${await signTelegramInitData()}&start_param=story_last-online`);
  const store=createMockApiStore(owned);store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e1',sceneId:'ep1_end_paywall',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  await installMockLumiApi(page,store);
  await page.goto('/');await page.addStyleTag({content:':root {--lumi-safe-top:40px;--lumi-safe-bottom:22px;}'});
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','last-online');
  await page.locator('.lumi-season__cover').evaluate((el:HTMLImageElement)=>el.decode());
  await expect(page.locator('.lumi-episode').nth(0)).toHaveAttribute('data-state','completed');
  await expect(page.locator('.lumi-episode').nth(1)).toHaveAttribute('data-state',owned?'available':'paid');
  await expect(page.locator('.lumi-episodes__heading')).toContainText('1 из 5 прочитано');
  await expect(page.getByRole('button',{name:'Продолжить',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Перечитать с начала'})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Поделиться историей'})).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:`test-results/after-completed-${owned?'owned':'paid'}-${width}.png`,animations:'disabled',fullPage:true});
  await page.getByRole('button',{name:/Эпизод 1:.*Краткая сводка/}).click();
  await expect(page.getByRole('button',{name:'Изменить события — 49 ⭐'})).toBeVisible();
  expect(store.saves).toEqual([]);
});
