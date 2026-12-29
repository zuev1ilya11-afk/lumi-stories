import { expect, test } from '@playwright/test';
import { createMockApiStore, installMockLumiApi, installTelegram, signTelegramInitData } from './fixtures/telegram';

test('collapsed Telegram viewport keeps CTA and navigation separate while content scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  await expect(page.locator('.lumi-start__cta')).toBeVisible();
  await page.evaluate(() => {
    const style = document.documentElement.style;
    style.setProperty('--tg-viewport-stable-height', '340px');
    style.setProperty('--tg-safe-area-inset-top', '24px');
    style.setProperty('--tg-content-safe-area-inset-top', '32px');
    style.setProperty('--tg-safe-area-inset-bottom', '34px');
  });
  const cta = (await page.locator('.lumi-start__cta').boundingBox())!;
  const nav = (await page.locator('.lumi-start__nav').boundingBox())!;
  expect(cta.y + cta.height + 10).toBeLessThanOrEqual(nav.y);
  expect(nav.y + nav.height).toBeLessThanOrEqual(306);
  const scroll = page.getByRole('region', { name: 'Главный экран LUMI' });
  await scroll.focus();
  await expect(scroll).toBeFocused();
  await page.keyboard.press('End');
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  const last = page.locator('.lumi-start__features');
  await last.scrollIntoViewIfNeeded();
  const box = (await last.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(cta.y - 10);
  expect(box.y).toBeGreaterThanOrEqual(56);
});

for (const [width, height] of [[320, 568], [360, 740], [390, 844], [430, 932]]) {
  for (const safe of [false, true]) {
    test(`home, tabs and safe navigation at ${width}x${height}${safe ? ' Telegram' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await installTelegram(page, await signTelegramInitData());
      const store = createMockApiStore(); store.season1PriceStars = 0;
      await installMockLumiApi(page, store);
      await page.goto('/');
      await expect(page.locator('.lumi-start__cta')).toBeVisible();
      if (safe) await page.evaluate(() => {
        document.documentElement.style.setProperty('--tg-safe-area-inset-top', '24px');
        document.documentElement.style.setProperty('--tg-content-safe-area-inset-top', '32px');
        document.documentElement.style.setProperty('--tg-safe-area-inset-bottom', '34px');
      });
      const cta = page.locator('.lumi-start__cta');
      const nav = page.getByRole('navigation', { name: 'Навигация LUMI' });
      const ctaBox = (await cta.boundingBox())!;
      const navBox = (await nav.boundingBox())!;
      expect(ctaBox.height).toBeGreaterThanOrEqual(52);
      expect(ctaBox.y + ctaBox.height + 10).toBeLessThanOrEqual(navBox.y);
      expect(navBox.y + navBox.height).toBeLessThanOrEqual(height - (safe ? 34 : 0));
      const heights: number[] = [];
      for (const card of await page.locator('.lumi-start__feature').all()) {
        await expect(card).toHaveText(/.+/);
        heights.push((await card.boundingBox())!.height);
        if (!safe || width >= 360) {
          const box = (await card.boundingBox())!;
          const scroll = (await page.locator('.lumi-start__home-scroll').boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(scroll.y + scroll.height);
        }
      }
      expect(Math.max(...heights)).toBeLessThanOrEqual(48);
      for (const button of await nav.getByRole('button').all()) {
        const box = (await button.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `docs/visual-qa/screenshots/home/${width}x${height}${safe ? '-telegram' : ''}.png` });
      if (safe && width === 320) {
        const last = page.locator('.lumi-start__features');
        await last.scrollIntoViewIfNeeded();
        const box = (await last.boundingBox())!;
        expect(box.y + box.height + 10).toBeLessThanOrEqual(ctaBox.y);
        expect(await cta.boundingBox()).toEqual(ctaBox);
        await page.screenshot({ path: 'docs/visual-qa/screenshots/home/320x568-telegram-scrolled.png' });
      }
      for (const tab of ['Истории', 'Профиль', 'Настройки']) {
        await page.getByRole('button', { name: tab, exact: true }).click();
        await expect(page.getByRole('region', { name: tab, exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect((await nav.boundingBox())!.y).toBe(navBox.y);
        if (tab === 'Истории') {
          const roses = page.getByRole('button', { name: 'Открыть историю «Дом чёрных роз»' });
          await roses.scrollIntoViewIfNeeded();
          const box = (await roses.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(navBox.y);
        }
        if (width === 390 || width === 320) await page.screenshot({ path: `docs/visual-qa/screenshots/home/${width}-${tab}${safe ? '-telegram' : ''}.png` });
        await page.getByRole('button', { name: 'На главный экран' }).click();
        await expect(cta).toBeVisible();
      }
      expect(store.saves).toEqual([]);
    });
  }
}

test('motion really stops including pseudo-elements and persists across season navigation', async ({ page }) => {
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  const home = page.locator('.lumi-start');
  await expect(home).toBeVisible();
  expect(await home.evaluate(el => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  const before = await page.locator('.lumi-start__cta').boundingBox();
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.getByRole('button', { name: /Анимации интерфейса/ }).click();
  await page.getByRole('button', { name: 'На главный экран' }).click();
  expect(await home.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await page.locator('.lumi-start__cta').boundingBox()).toEqual(before);
  await page.getByRole('button', { name: 'Начать историю' }).click();
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id', 'last-online');
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  expect(await home.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await page.reload();
  await expect(home).toHaveClass(/is-calm/);
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.getByRole('button', { name: /Анимации интерфейса/ }).click();
  await page.getByRole('button', { name: 'На главный экран' }).click();
  expect(await home.evaluate(el => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await home.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test('home and profile resume the saved episode without a write, and both catalog stories open', async ({ page }) => {
  await installTelegram(page, await signTelegramInitData());
  const store = createMockApiStore();
  store.progress = { storyId: 'last-online', seasonId: 'season-1', episodeId: 'last-online-s1-e2', sceneId: 'ep2_morning', junhoScore: 2, taeyunScore: 1, truthScore: 3, riskScore: 0, flags: { first_impression: 'warm' } };
  const saved = structuredClone(store.progress);
  await installMockLumiApi(page, store);
  // The second story has no saved progress; its read must remain story-scoped.
  await page.route('http://lumi.test/progress?**', async route => {
    if (new URL(route.request().url()).searchParams.get('storyId') !== 'house-of-black-roses') return route.fallback();
    await route.fulfill({ json: { progress: null }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Продолжить историю', exact: true }).click();
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id', 'last-online');
  await expect(page.locator('[data-episode-id="last-online-s1-e2"]')).toContainText('Текущий эпизод');
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Лера' })).toBeVisible();
  await expect(page.getByText('Эпизод 2 · в процессе')).toBeVisible();
  await page.getByRole('button', { name: 'Продолжить историю', exact: true }).click();
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(page.locator('[data-scene-id="ep2_morning"]')).toBeVisible();
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  for (const [title, id] of [['Дом чёрных роз', 'house-of-black-roses'], ['Последний онлайн', 'last-online']]) {
    await page.getByRole('button', { name: 'Истории', exact: true }).click();
    await page.getByRole('button', { name: `Открыть историю «${title}»`, exact: true }).click();
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id', id);
    await page.getByRole('button', { name: 'Назад', exact: true }).click();
  }
  expect(store.progress).toEqual(saved);
  expect(store.saves).toEqual([]);
});

test('approved LUMI home composition matches the art-backed mobile layout', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const store = createMockApiStore(true);

  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, store);

  const artResponse = page.waitForResponse(response =>
    response.url().includes('/assets/ui/lumi-home-bg-v2.webp') && response.ok(),
  );
  await page.goto('/');
  await artResponse;

  const home = page.locator('.lumi-start[data-tab="home"]');
  await expect(home).toBeVisible();
  await expect(page.locator('.lumi-start__hero-art')).toHaveCSS(
    'background-image',
    /lumi-home-bg-v2\.webp/,
  );

  const features = page.locator('.lumi-start__feature');
  await expect(features).toHaveCount(3);
  await expect(page.getByRole('button', { name: /(?:Начать|Продолжить) историю/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Навигация LUMI' })).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const element of await page.locator('.lumi-start__feature, .lumi-start__cta, .lumi-start__nav').all()) {
    const box = await element.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  }

  await page.screenshot({
    path: 'docs/visual-qa/screenshots/home/390x844.png',
    fullPage: false,
  });

  await context.close();
});

test('home introduces a visible shooting star in the first few seconds without disabling calm mode', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  const star = page.locator('.lumi-start__meteor');
  const peakOpacity = await star.evaluate(el => {
    const animation = el.getAnimations()[0];
    animation.pause();
    let peak = 0;
    for (let ms = 0; ms <= 4000; ms += 100) {
      animation.currentTime = ms;
      peak = Math.max(peak, Number(getComputedStyle(el).opacity));
    }
    return peak;
  });
  expect(peakOpacity).toBeGreaterThan(.45);
  // Reload in OS calm mode to discard the manually seeked WAAPI animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(star).toHaveCount(0);
  await expect(page.locator('.lumi-start__water-surface')).toHaveCount(0);
});

test('settings explain when the OS pauses motion even with the user preference enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await expect(page.getByRole('button', { name: /Анимации интерфейса/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Анимации приостановлены настройкой устройства.')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.getByText('Анимации приостановлены настройкой устройства.')).toHaveCount(0);
});

test('the start action names the active story and bottom navigation always returns home', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  const cta = page.getByRole('button', { name: 'Начать историю', exact: true });
  await expect(cta).toContainText('Последний онлайн');
  const home = page.getByRole('button', { name: 'Главная', exact: true });
  await expect(home).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Истории', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Открыть историю «Память на двоих»' })).toContainText('Открыть');
  const nav = page.getByRole('navigation');
  for (const button of await nav.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await home.click();
  await expect(cta).toBeVisible();
  await expect(home).toHaveAttribute('aria-current', 'page');
});


test('home phrases are sequential, soft and never change button geometry', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await installTelegram(page, await signTelegramInitData());
  await installMockLumiApi(page, createMockApiStore());
  await page.goto('/');
  const phrases=page.locator('.lumi-start__feature');
  await expect(phrases).toHaveCount(3);
  const cta=page.locator('.lumi-start__cta'), before=await cta.boundingBox();
  const timeline=await phrases.evaluateAll(els=>{
    const animations=els.map(el=>el.getAnimations()[0]);
    animations.forEach(a=>a.pause());
    const samples=[];
    for(let ms=0;ms<18000;ms+=100){
      animations.forEach(a=>a.currentTime=ms);
      samples.push(els.map(el=>Number(getComputedStyle(el).opacity)));
    }
    return samples;
  });
  expect(timeline.every(row=>row.filter(v=>v>0.05).length<=1)).toBe(true);
  for(const ms of [1000,7000,13000]){
    const index=Math.floor(ms/100);
    expect(timeline[index][Math.floor(ms/6000)]).toBeGreaterThan(.8);
    await phrases.evaluateAll((els,ms)=>els.forEach(el=>{el.getAnimations()[0].currentTime=ms}),ms);
    expect(await cta.boundingBox()).toEqual(before);
    await page.screenshot({path:'test-results/home-phrase-'+ms+'.png'});
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(phrases.first()).toHaveCSS('opacity','1');
  for(const phrase of (await phrases.all()).slice(1)) await expect(phrase).toHaveCSS('opacity','0');
});

test('library shows actual published counts and opens all five stories without changing progress', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page, await signTelegramInitData());
  const store=createMockApiStore();
  store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e2',sceneId:'ep2_morning',junhoScore:2,taeyunScore:1,truthScore:3,riskScore:0,flags:{first_impression:'warm'}};
  const saved=structuredClone(store.progress);
  await installMockLumiApi(page,store);
  await page.route('http://lumi.test/progress?**',async route=>{
    if(new URL(route.request().url()).searchParams.get('storyId')==='last-online')return route.fallback();
    await route.fulfill({json:{progress:null},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  const library=page.getByRole('region',{name:'Истории'});
  await expect(library).toContainText('5 историй · 19 эпизодов');
  const current=page.getByRole('button',{name:'Открыть историю «Последний онлайн»'});
  await expect(current).toHaveAttribute('data-reading','true');
  await expect(current).toContainText('Эпизод 2');
  await expect(current).toContainText('Продолжить');
  await expect(library.locator('[data-reading="true"]')).toHaveCount(1);
  await expect(page.getByRole('button',{name:'Открыть историю «Память на двоих»'})).toContainText('3 эпизода');
  await library.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>(img as HTMLImageElement).decode())));
  const nav=await page.getByRole('navigation').boundingBox();
  for(const card of await library.locator('.lumi-story-card').all()){
    await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const b=(await card.boundingBox())!;
    expect(b.y+b.height).toBeLessThanOrEqual(nav!.y);
  }
  await page.screenshot({path:'test-results/library-with-progress.png',animations:'disabled'});
  for(const [title,id] of [['Последний онлайн','last-online'],['Дом чёрных роз','house-of-black-roses'],['Память на двоих','memory-for-two'],['Пульс полуночи','midnight-pulse'],['Белый шум','white-noise']]){
    await page.getByRole('button',{name:`Открыть историю «${title}»`,exact:true}).click();
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',id);
    await page.getByRole('button',{name:'Назад',exact:true}).click();
    await page.getByRole('button',{name:'Истории',exact:true}).click();
  }
  expect(store.progress).toEqual(saved);
  expect(store.saves).toEqual([]);
});

test('cold library never assumes other stories unread; Roses resumes and an unpriced completed pilot cannot open E2', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await installTelegram(page,await signTelegramInitData());
  const store=createMockApiStore(false);
  await installMockLumiApi(page,store);
  const state={junhoScore:2,taeyunScore:1,truthScore:3,riskScore:0,flags:{}};
  const roses={storyId:'house-of-black-roses',seasonId:'season-1',episodeId:'house-of-black-roses-s1-e2',sceneId:'gothic_ep2_morning',...state};
  const pilot={storyId:'memory-for-two',seasonId:'season-1',episodeId:'memory-for-two-s1-e1',sceneId:'mem_ep1_end',...state};
  await page.route('http://lumi.test/progress?**',async route=>{
    const id=new URL(route.request().url()).searchParams.get('storyId');
    await route.fulfill({json:{progress:id===roses.storyId?roses:id===pilot.storyId?pilot:null},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  let invoices=0;
  await page.route('http://lumi.test/payments/invoice**',async route=>{invoices++;await route.abort();});
  await page.goto('/');
  const library=page.getByRole('region',{name:'Истории'});
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  await expect(library).toContainText('5 историй · 19 эпизодов');
  await expect(library).not.toContainText('Не начато');
  await expect(library.locator('[data-reading="true"]')).toHaveCount(0);
  await page.getByRole('button',{name:'Открыть историю «Дом чёрных роз»'}).click();
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',roses.storyId);
  await page.locator('.lumi-season').getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',roses.sceneId);
  await page.getByRole('button',{name:'Меню',exact:true}).click();
  await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  await page.getByRole('button',{name:'Открыть историю «Память на двоих»'}).click();
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',pilot.storyId);
  await expect(page.locator('.lumi-episode[data-state=planned]')).toHaveCount(2);
  await expect(page.getByText(/Полный сезон —/)).toHaveCount(0);
  await expect(page.locator('[data-episode-id="memory-for-two-s1-e1"]')).toContainText('Завершён');
  await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.getByRole('button',{name:'Истории',exact:true}).click();
  const pilotCard=page.getByRole('button',{name:'Открыть историю «Память на двоих»'});
  await expect(pilotCard).toContainText('Эпизод 1 завершён');
  await expect(pilotCard).not.toContainText('Продолжить');
  await pilotCard.click();
  await page.locator('.lumi-season').getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',pilot.sceneId);
  for(let i=0;i<2;i++)await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  // The owner sets pilot prices; a completed free E1 does not unlock unpriced E2.
  await expect(page.getByRole('heading',{name:'Покупка продолжения пока недоступна'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Продолжить — Эпизод 2'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Купить за/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Проверить доступ'})).toBeVisible();
  expect(invoices).toBe(0);
  expect(store.saves).toEqual([]);
});
