import {expect, test} from '@playwright/test';
import {createMockApiStore, installMockLumiApi, installTelegram, signTelegramInitData} from './fixtures/telegram';

for (const width of [320,390]) {
  test(`bookshelves at ${width}px`, async ({page},testInfo) => {
    await page.setViewportSize({width,height:width===320?568:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installTelegram(page,await signTelegramInitData());
    const store=createMockApiStore();
    await installMockLumiApi(page,store);
    await page.goto('/');
    await page.getByRole('button',{name:'Истории',exact:true}).click();
    const library=page.getByRole('region',{name:'Истории'});
    await expect(library.locator('.lumi-bookshelf')).toHaveCount(5);
    await expect(library.locator('.lumi-book--second:disabled')).toHaveCount(3);
    await expect.poll(()=>library.locator('img').evaluateAll(imgs=>imgs.every(el=>(el as HTMLImageElement).complete&&(el as HTMLImageElement).naturalWidth>0))).toBe(true);
    await page.screenshot({path:testInfo.outputPath('library-top.png')});
    const last=library.locator('.lumi-bookshelf').last();
    await last.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath('library-bottom.png')});
    const navBox=(await page.locator('.lumi-start__nav').boundingBox())!;
    for(const book of await library.locator('.lumi-book').all()){
      await book.scrollIntoViewIfNeeded();
      const bounds=(await book.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.y+bounds.height).toBeLessThanOrEqual(navBox.y);
    }
    await page.getByRole('button',{name:'Последний онлайн · Сезон 2'}).click();
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','last-online');
    await expect(page.locator('.lumi-book-opening')).toHaveCount(0);
    expect(store.saves).toEqual([]);
  });
}

test('book animation opens once and preserves the reader navigation', async ({page},testInfo)=>{
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore();
  await installMockLumiApi(page,store);
  await page.goto('/');
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  const first=page.getByRole('button',{name:'Открыть историю «Последний онлайн»'});
  await first.click();
  const transition=page.locator('.lumi-book-opening');
  await expect(transition).toBeVisible();
  expect(await transition.evaluate(el=>el.getAnimations({subtree:true}).length)).toBeGreaterThanOrEqual(4);
  await page.waitForTimeout(260);
  expect(await transition.locator('.lumi-book-opening__front').evaluate(el=>getComputedStyle(el).transform)).not.toBe('none');
  const paper=await transition.locator('.lumi-book-opening__paper').evaluate(el=>({height:(el as HTMLElement).offsetHeight,parent:(el.parentElement as HTMLElement).offsetHeight}));
  expect(paper.height).toBe(paper.parent);
  await page.screenshot({path:testInfo.outputPath('book-opening.png')});
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','last-online');
  await page.getByRole('button',{name:'Назад',exact:true}).click();
  await expect(page.getByRole('region',{name:'Истории'})).toBeVisible();
  await expect(transition).toHaveCount(0);
  expect(store.saves).toEqual([]);
});

test('second volume never resumes an unfinished first season and cannot bypass signed eligibility',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(false);
  store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e2',sceneId:'ep2_morning',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  await installMockLumiApi(page,store);
  let requests=0;
  await page.route('http://lumi.test/season2-premiere',async r=>{
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    requests++;expect(r.request().method()).toBe('GET');
    return r.fulfill({headers,json:{status:'blocked',episodePreviewFree:true,season2Owned:false}});
  });
  await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
  await page.getByRole('button',{name:'Последний онлайн · Сезон 2'}).click();
  await expect(page.locator('[data-season-id=season-2]')).toBeVisible();
  await expect(page.getByText('Сначала нужен подтверждённый завершённый финал первого сезона.')).toBeVisible();
  await expect(page.locator('.lumi-season__play')).toHaveCount(0);expect(store.saves).toHaveLength(0);expect(requests).toBeGreaterThan(0);
});
