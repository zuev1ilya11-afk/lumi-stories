import {test,expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
const variants=[
 ['en','A Letter from the Ashes','Three weeks later. In Ravenhall'],
 ['de','Ein Brief aus der Asche','Drei Wochen später.'],
 ['ko','잿더미에서 온 편지','3주 후.']
] as const;
for(const [lang,title,line] of variants)test('Roses S2 published '+lang+' pack renders with no Russian fallback',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(value=>localStorage.setItem('lumi:language',value),lang);
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_house-of-black-roses'));
 const store=createMockApiStore(true);await installMockLumiApi(page,store);
 const origin={storyId:'house-of-black-roses',seasonId:'season-2',episodeId:'house-of-black-roses-s2-e1',sceneId:'br2e1_dispatch',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:'adrian'}};
 let started=false;
 await page.route('http://lumi.test/roses-season2-premiere**',async r=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  if(r.request().method()==='POST')started=true;
  return r.fulfill({status:200,headers,json:{episodePreviewFree:true,season2Owned:false,...(started?{status:'ready',origin,current:origin,revision:0,completed:false}:{status:'eligible'})}});
 });
 await page.goto('/');await page.locator('.lumi-season-tabs button').nth(1).click();
 await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
 await expect(page.locator('.lumi-season__genre')).toHaveText(title);
 await page.locator('.lumi-season__play').click();
 const story=page.locator('[data-scene-id="br2e1_dispatch"]');
 await expect(story).toHaveAttribute('data-translation','reviewed');
 await expect(story).toContainText(line);
 expect(store.saves).toEqual([]);
});
