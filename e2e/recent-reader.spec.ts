import { expect,test } from '@playwright/test';
import type { ProgressDto } from '../src/api/types';
import { createMockApiStore, installMockLumiApi, installTelegram, signTelegramInitData } from './fixtures/telegram';

const ids=['last-online','house-of-black-roses','memory-for-two','midnight-pulse'];
const sceneIds=['ep1_building','gothic_ep1_letter','mem_ep1_delivery','thrift'];
const rows: ProgressDto[]=ids.map((storyId,index)=>{
  return {storyId,seasonId:'season-1',episodeId:storyId+'-s1-e1',sceneId:sceneIds[index],junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{},updatedAt:`2026-12-2${index}T10:00:00Z`};
});
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'};
for(const width of [320,390]) {
  test(`recent reader and personal catalog at ${width}px`,async({page},testInfo)=>{
    await page.setViewportSize({width,height:width===320?568:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installTelegram(page,await signTelegramInitData());
    const store=createMockApiStore(false);
    await installMockLumiApi(page,store);
    await page.route('http://lumi.test/bootstrap',async route=>{
      if(route.request().method()==='OPTIONS')return route.fallback();
      await route.fulfill({headers,json:{playerId:'test-reader',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:rows[0],storyProgress:rows}});
    });
    await page.route('http://lumi.test/progress?**',async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      const id=new URL(route.request().url()).searchParams.get('storyId');
      await route.fulfill({headers,json:{progress:rows.find(row=>row.storyId===id)??null}});
    });
    await page.goto('/');
    const cta=page.getByRole('button',{name:'Продолжить историю',exact:true});
    await expect(cta).toBeVisible();
    await expect(cta).toContainText('Пульс полуночи');
    await page.evaluate(()=>{
      document.documentElement.style.setProperty('--tg-content-safe-area-inset-top','32px');
      document.documentElement.style.setProperty('--tg-safe-area-inset-bottom','34px');
    });
    await page.screenshot({path:testInfo.outputPath('home-recent.png')});
    await page.getByRole('button',{name:'Истории',exact:true}).click();
    await expect(page.locator('.lumi-story-card[data-reading="true"]')).toHaveCount(4);
    await page.screenshot({path:testInfo.outputPath('catalog-progress.png')});
    const last=page.locator('.lumi-story-card[data-story-id="midnight-pulse"]');
    await last.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath('catalog-progress-bottom.png')});
    await page.getByRole('button',{name:'Главная',exact:true}).click();
    await cta.click();
    await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',rows[3].sceneId);
    expect(store.saves).toEqual([]);
  });
}
