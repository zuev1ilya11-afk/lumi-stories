import { test, expect } from '@playwright/test';
import { installTelegram, installMockLumiApi, createMockApiStore, signTelegramInitData } from './fixtures/telegram';
import { verifyFinale } from '../supabase/functions/_shared/season2/contract';
import endings from '../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};

const access={episodePreviewFree:true,season2Owned:false};

for(const width of [320,390]) {
  for(const completed of [false,true]) test(`S2 catalog access after the actual S1 finale, ${width}px, completed=${completed}`, async ({page})=>{
    await page.setViewportSize({width,height:width===320?568:844});
    const init=await signTelegramInitData(555111,1_800_000_000,'story_last-online');
    await installTelegram(page,init);
    const store=createMockApiStore(true);
    store.progress=completed?{
      storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_self',...endings.self.state,
      updatedAt:'2026-12-29T00:00:00Z',
    }:null;
    await installMockLumiApi(page,store);
    let calls=0,mutations=0;
    await page.route('http://lumi.test/season2-premiere',async route=>{
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      calls++;
      if(route.request().method()!=='GET')mutations++;
      const result=verifyFinale(store.progress as Parameters<typeof verifyFinale>[0]);
      const status=result.status;
      return route.fulfill({json:{...access,status,...(status==='confirm'?{ending:result.ending}:{})},headers});
    });
    await page.goto('/');
    const season2=page.getByRole('button',{name:'Сезон 2',exact:true});
    await expect(season2).toBeVisible();
    if(completed){
      await expect(season2).toBeEnabled();
      await season2.click();
      await expect(page.getByRole('button',{name:'Начать →',exact:true})).toBeVisible();
      await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
      await expect(page.getByRole('button',{name:'Эпизод 1: Премьера. Начать',exact:true})).toBeVisible();
    }else{
      await expect(page.getByText('После завершения первого сезона')).toBeVisible();
      await expect(season2).toBeDisabled();
      await expect(page.locator('[data-season-id="season-2"]')).toHaveCount(0);
    }
    expect(calls).toBeGreaterThan(0);expect(mutations).toBe(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    expect(store.saves).toHaveLength(0);
    await page.screenshot({path:test.info().outputPath(`gate-${width}-${completed}.png`),animations:'disabled'});
  });
}

test('offers the verified next season directly after the saved final scene',async({page})=>{
  const init=await signTelegramInitData(555111,1_800_000_000,'story_last-online');
  await installTelegram(page,init);
  const store=createMockApiStore(true);
  store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_self',...endings.self.state,updatedAt:'2026-12-29T00:00:00Z'};
  await installMockLumiApi(page,store);
  let mutated=false;
  await page.route('http://lumi.test/season2-premiere',async route=>{
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    mutated ||= route.request().method()!=='GET';
    const result=verifyFinale(store.progress as Parameters<typeof verifyFinale>[0]);
    return route.fulfill({headers,json:{...access,status:result.status,...(result.status==='confirm'?{ending:result.ending}:{})}});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  for(let i=0;i<20 && await page.locator('.lumi-paywall').count()===0;i++) await page.locator('.lumi-dialogue__advance').click();
  await expect(page.getByText('Сезон 1 завершён')).toBeVisible();
  const next=page.getByRole('button',{name:'Перейти ко второму сезону'});
  await expect(next).toBeEnabled({timeout:3000});
  await next.click();
  await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
  expect(mutated).toBe(false);expect(store.saves).toHaveLength(0);
});
