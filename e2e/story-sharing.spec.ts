import { test, expect } from '@playwright/test';
import { createMockApiStore, installMockLumiApi, installTelegram, signTelegramInitData } from './fixtures/telegram';

for (const [storyId, title, sceneId, episodeId] of [
  ['last-online', 'Последний онлайн', 'ep2_morning', 'last-online-s1-e2'],
  ['house-of-black-roses', 'Дом чёрных роз', 'gothic_ep2_morning', 'house-of-black-roses-s1-e2'],
  ['memory-for-two', 'Память на двоих', 'mem_ep1_end', 'memory-for-two-s1-e1'],
]) {
  test(`shared link opens ${storyId} with the recipient's own progress, without writes`, async ({ page }) => {
    const store = createMockApiStore(true);
    const saved = { storyId, seasonId: 'season-1', episodeId, sceneId, junhoScore: 2, taeyunScore: 0, truthScore: 1, riskScore: 0, flags: {} };
    store.progress = saved;
    // The local API fixture stands in for Telegram auth; the app passes the full initData.
    await installTelegram(page, `${await signTelegramInitData()}&start_param=story_${storyId}`);
    await installMockLumiApi(page, store);
    await page.goto('/');
    await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id', storyId);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
    await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id', sceneId);
    expect(store.progress).toEqual(saved);
    expect(store.saves).toEqual([]);
  });
}

test('invalid start parameter falls back to main screen', async ({ page }) => {
  await installTelegram(page, `${await signTelegramInitData()}&start_param=story___proto__`);
  const store = createMockApiStore(true);
  await installMockLumiApi(page, store);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Начать историю/ })).toBeVisible();
  expect(store.saves).toEqual([]);
});

test('native SDK opens user-initiated chat and story editors, with Premium-only widget and copy fallback', async ({ page }) => {
  await installTelegram(page, `${await signTelegramInitData()}&start_param=story_house-of-black-roses`);
  const store = createMockApiStore(true);
  await installMockLumiApi(page, store);
  await page.goto('/');
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id', 'house-of-black-roses');
  await page.evaluate(() => {
    const w = window as any;
    w.shareCalls = [];
    w.Telegram.WebApp.openTelegramLink = (url: string) => w.shareCalls.push({ kind: 'chat', url });
    w.Telegram.WebApp.shareToStory = (url: string, params: unknown) => w.shareCalls.push({ kind: 'story', url, params });
    w.Telegram.WebApp.isVersionAtLeast = () => true;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Denied'); } } });
  });
  await page.getByRole('button', { name: 'Поделиться историей' }).click();
  const dialog = page.getByRole('dialog', { name: 'Поделиться' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Дом чёрных роз')).toBeVisible();
  await dialog.locator('img').evaluate((img: HTMLImageElement) => img.decode());
  await page.screenshot({path:'test-results/share-story-dialog.png',animations:'disabled'});
  await dialog.getByRole('link', {name:'Отправить другу'}).click();
  await dialog.getByRole('button', {name:'Добавить в сторис'}).click();
  let calls = await page.evaluate(() => (window as any).shareCalls);
  const link='https://t.me/lumi_history_bot?startapp=story_house-of-black-roses';
  expect(new URL(calls[0].url).searchParams.get('url')).toBe(link);
  expect(calls[1].url).toBe('https://zuev1ilya11-afk.github.io/lumi-stories/assets/share/house-of-black-roses.jpg');
  expect(calls[1].params.text).toContain(link);
  expect(calls[1].params.widget_link).toBeUndefined();
  await page.evaluate(() => { (window as any).Telegram.WebApp.initDataUnsafe.user.is_premium = true; });
  await dialog.getByRole('button', {name:'Добавить в сторис'}).click();
  calls = await page.evaluate(() => (window as any).shareCalls);
  expect(calls[2].params.widget_link.url).toBe(link);
  await dialog.getByRole('button', {name:'Скопировать ссылку'}).click();
  await expect(dialog.getByRole('status')).toContainText('Скопируйте');
  await expect(dialog.getByRole('textbox', {name:'Ссылка на историю'})).toBeFocused();
  await dialog.getByRole('button', {name:'Закрыть'}).click();
  await expect(dialog).not.toBeVisible();
  expect(store.saves).toEqual([]);
});

test('old Telegram client has a cover and copy link fallback without automatic posting', async ({page})=>{
  await installTelegram(page, `${await signTelegramInitData()}&start_param=story_memory-for-two`);
  const store=createMockApiStore(true);
  await installMockLumiApi(page,store);
  await page.goto('/');
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','memory-for-two');
  await page.getByRole('button',{name:'Поделиться историей'}).click();
  const dialog=page.getByRole('dialog',{name:'Поделиться'});
  await expect(dialog.getByRole('link',{name:'Открыть обложку'})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Добавить в сторис'})).toHaveCount(0);
  await expect(dialog.getByRole('button',{name:'Скопировать ссылку'})).toBeVisible();
  expect(store.saves).toEqual([]);
});

test('all native share posters are available 9:16 JPEGs with consistent dimensions',async({page})=>{
  await page.goto('/');
  const posterInfo=await page.evaluate(async()=>{
    return Promise.all(['last-online','house-of-black-roses','memory-for-two'].map(async id=>{
      const response=await fetch('/assets/share/'+id+'.jpg');
      const blob=await response.blob(), bitmap=await createImageBitmap(blob);
      const info={status:response.status,type:blob.type,w:bitmap.width,h:bitmap.height};bitmap.close();return info;
    }));
  });
  expect(posterInfo).toEqual(Array(3).fill({status:200,type:'image/jpeg',w:900,h:1600}));
});
