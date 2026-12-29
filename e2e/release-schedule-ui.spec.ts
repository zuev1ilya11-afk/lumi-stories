import {test,expect} from '@playwright/test';
import {installTelegram,installMockLumiApi,createMockApiStore,signTelegramInitData} from './fixtures/telegram';
import endings from '../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};
const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
for(const width of [320,390])test('scheduled White Noise chapters remain locked and visible '+width,async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-29T14:00:00Z'));await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_white-noise'));
 const store=createMockApiStore(false);await installMockLumiApi(page,store);
 await page.route('http://lumi.test/payments/status**',async r=>r.fulfill({headers:h,json:{season1Owned:false,priceStars:0,episodeRewindPriceStars:49,seasonSaleAvailable:false,continuationAvailable:true,storyId:'white-noise',seasonId:'season-1'}}));
 await page.route('http://lumi.test/chapter-subscription**',async r=>r.fulfill({headers:h,json:{subscribed:false}}));
 await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','white-noise');
 await expect(page.getByRole('button',{name:'Сезон 2'})).toBeDisabled();
 const rows=page.locator('.lumi-episode[data-state=planned]');
 await expect(rows).toHaveCount(5);await expect(rows.nth(0)).toContainText('В разработке');await expect(rows.nth(2)).toContainText('26.01.2027');await expect(rows.nth(4)).toContainText('09.02.2027');
 for(const [i,row] of (await rows.all()).entries()){expect(await row.getAttribute('role')).toBeNull();if(i===0)expect(await row.getAttribute('data-release-at')).toBeNull();else expect(await row.getAttribute('data-release-at')).toContain('18:00:00+03:00')}
 await rows.first().scrollIntoViewIfNeeded();
 await page.screenshot({path:test.info().outputPath('white-noise-dates-'+width+'.png'),animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);expect(store.saves).toHaveLength(0);
});
test('second season published premiere stays distinct from planned dates; no new API mutation',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-29T14:00:00Z'));await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_last-online'));
 const store=createMockApiStore(true);store.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_self',...endings.self.state,updatedAt:'2026-12-29T00:00:00Z'};
 await installMockLumiApi(page,store);let mutations=0;
 await page.route('http://lumi.test/season2-premiere',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(r.request().method()!=='GET')mutations++;return r.fulfill({headers:h,json:{status:'eligible',episodePreviewFree:true,season2Owned:false}})});
 await page.goto('/');await page.getByRole('button',{name:'Сезон 2',exact:true}).click();await expect(page.locator('[data-season-id=season-2]')).toBeVisible();
 await expect(page.locator('.lumi-episode[data-episode-id="last-online-s2-e1"]')).toHaveCount(1);const rows=page.locator('.lumi-episode[data-state=planned]');await expect(page.locator('.lumi-episode[data-episode-id="last-online-s2-e2"]')).toHaveAttribute('data-state','locked');await expect(rows).toHaveCount(3);
 await expect(rows.first()).toContainText('11.01.2027');await expect(rows.last()).toContainText('25.01.2027');
 await rows.first().scrollIntoViewIfNeeded();await page.screenshot({path:test.info().outputPath('last-online-s2-dates.png'),animations:'disabled'});
 expect(mutations).toBe(0);expect(store.saves).toHaveLength(0);
});
