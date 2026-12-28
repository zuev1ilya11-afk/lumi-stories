import {test, expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
test('small-screen story header fits a wider platform font and share remains usable',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 await page.emulateMedia({reducedMotion:'reduce'});
 await installTelegram(page,`${await signTelegramInitData()}&start_param=story_last-online`);
 await installMockLumiApi(page,createMockApiStore(false));await page.goto('/');
 await expect(page.getByRole('heading',{name:'Последний онлайн',exact:true})).toBeVisible();
 await page.addStyleTag({content:':root {--lumi-safe-top:40px; --lumi-safe-bottom:22px;} .lumi-season__topbar .lumi-share__trigger--full {font-size:17px;}'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
 const share=page.getByRole('button',{name:'Поделиться историей'});
 await expect(share).toBeInViewport({ratio:1});
 expect(await share.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await share.click();
 await expect(page.getByRole('dialog',{name:'Поделиться'})).toBeVisible();
 await page.getByRole('button',{name:'Закрыть'}).click();
 await expect(share).toBeFocused();
});
