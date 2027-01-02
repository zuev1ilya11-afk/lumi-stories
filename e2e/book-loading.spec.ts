import {expect,test} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';

for (const width of [320,390]) test(`book stays open through a slow story request ${width}px`, async ({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844});
 await installTelegram(page,await signTelegramInitData());
 const store=createMockApiStore();await installMockLumiApi(page,store);
 let selectedRequest=false, release!:()=>void;
 const pending=new Promise<void>(resolve=>{release=resolve});
 await page.route('http://lumi.test/bootstrap',async route=>{
  if(route.request().method()==='OPTIONS')return route.fallback();
  if(selectedRequest)await pending;
  return route.fallback();
 });
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
 selectedRequest=true;
 const request=page.waitForRequest(r=>r.url().endsWith('/bootstrap')&&r.method()==='POST');
 await page.getByRole('button',{name:'Открыть историю «Белый шум»'}).click();
 await expect(page.locator('.lumi-book-opening')).toBeVisible();
 await request;
 await page.waitForTimeout(900);
 await expect(page.locator('.lumi-book-opening')).toBeVisible();
 await expect(page.locator('.lumi-shell > p')).toHaveCount(0);
 await expect(page.locator('.lumi-book-opening__leaf')).toBeVisible();
 expect(await page.locator('.lumi-book-opening__paper').evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('lumi-antique-book.webp');
 expect(await page.locator('.lumi-book-opening__paper').evaluate(async el=>{const match=getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/);if(!match)return false;const image=new Image();image.src=match[1];await image.decode();return image.naturalWidth>0;})).toBe(true);
 await page.screenshot({path:info.outputPath('loading-book.png')});
 release();
 await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','white-noise');
 await expect(page.locator('.lumi-book-opening')).toHaveCount(0);
 expect(store.saves).toHaveLength(0);
});

for(const [title,endpoint,storyId] of [['Последний онлайн','season2-premiere','last-online'],['Дом чёрных роз','roses-season2-premiere','house-of-black-roses']])test(`second season stays locked pending signed eligibility: ${title}`,async({page})=>{
 await installTelegram(page,await signTelegramInitData());const store=createMockApiStore(false);await installMockLumiApi(page,store);
 let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve});
 await page.route(`http://lumi.test/${endpoint}`,async route=>{if(route.request().method()==='OPTIONS')return route.fallback();await pending;return route.fallback();});
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
 const request=page.waitForRequest(r=>r.url().endsWith('/'+endpoint)&&r.method()==='GET');
 await page.getByRole('button',{name:`Открыть историю «${title}»`}).click();await request;
 const second=page.getByRole('button',{name:'Сезон 2',exact:true});
 await expect(second).toHaveAttribute('aria-busy','true');await expect(second).toBeDisabled();
 release();await expect(second).toHaveAttribute('aria-busy','false');await expect(second).toBeDisabled();
 await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
 await expect(page.locator('.lumi-book-opening')).toHaveCount(0);await expect(page.locator('[data-season-id=season-2]')).toHaveCount(0);expect(store.saves).toHaveLength(0);
});

test('reduced motion presents a static book while loading and errors remain actionable',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());const store=createMockApiStore();await installMockLumiApi(page,store);
 let fail=false,release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve});
 await page.route('http://lumi.test/bootstrap',async route=>{if(route.request().method()==='OPTIONS'||!fail)return route.fallback();await pending;fail=false;return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Content-Type':'application/json'},json:{error:'test'}});});
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();fail=true;
 await page.getByRole('button',{name:'Открыть историю «Белый шум»'}).click();
 const opening=page.locator('.lumi-book-opening');await expect(opening).toBeVisible();expect(await opening.evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
 await expect(opening.locator('.lumi-book-opening__leaf')).toBeHidden();release();
 await expect(page.getByRole('alert')).toHaveText('Не удалось загрузить историю.');await expect(opening).toHaveCount(0);
 await page.getByRole('button',{name:'Повторить'}).click();await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','white-noise');expect(store.saves).toHaveLength(0);
});
