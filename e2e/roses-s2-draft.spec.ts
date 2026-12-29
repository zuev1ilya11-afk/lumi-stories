import {test,expect} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
import {initializeRosesS2} from '../src/story/black-roses-season2-draft';
import {transitionRosesS2,terminalRosesS2,type RosesS2Progress} from '../supabase/functions/_shared/rosesSeason2/contract';
import {marker} from './fixtures/story';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
for(const width of [320,390])for(const eligible of [false,true])test(`Roses S2 gate signed mock ${eligible} at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_house-of-black-roses'));
 const store=createMockApiStore(true);store.progress={storyId:'house-of-black-roses',seasonId:'season-1',episodeId:eligible?'house-of-black-roses-s1-e5':'house-of-black-roses-s1-e1',sceneId:eligible?'gothic_ep5_end_adrian':'gothic_ep1_01',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:eligible?{gothic_ending:'adrian'}:{}};
 // A mocked server may attest eligibility only; canonical proof and auth are separately tested against the real route in Vitest.
 if(!eligible)store.progress=null;
 await installMockLumiApi(page,store);
 const start=initializeRosesS2({storyId:'house-of-black-roses',seasonId:'season-1',episodeId:'house-of-black-roses-s1-e5',sceneId:'gothic_ep5_end_adrian'})!;
 const origin:RosesS2Progress={...start,storyId:'house-of-black-roses',seasonId:'season-2',episodeId:'house-of-black-roses-s2-e1',sceneId:'br2e1_dispatch'};let current:RosesS2Progress|null=null,revision=0,starts=0;
 await page.route('http://lumi.test/roses-season2-premiere**',async r=>{
  const req=r.request();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(req.method()==='POST'){
   const action=req.postDataJSON();if(action.kind==='start'){expect(eligible).toBe(true);if(!current){current=origin;starts++;}}
   else{expect(current).not.toBeNull();expect(action.revision).toBe(revision);const next=transitionRosesS2(current!,action);expect(next).not.toBeNull();current=next;revision++;}
  }
  return r.fulfill({status:200,headers:cors,json:{episodePreviewFree:true,season2Owned:false,...(current?{status:'ready',origin,current,revision,completed:terminalRosesS2(current)}:{status:eligible?'eligible':'blocked'})}});
 });
 await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','house-of-black-roses');
 const gate=page.getByRole('button',{name:'Сезон 2'});if(!eligible){await expect(page.getByText('После завершения первого сезона',{exact:true})).toBeVisible();await expect(gate).toBeDisabled();expect(starts).toBe(0);return;}
 await expect(gate).toBeEnabled();await gate.click();await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();await expect(page.getByText('Письмо из пепла',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:/^Начать/}).click();await expect(page.locator('[data-scene-id="br2e1_dispatch"]')).toBeVisible();await page.getByRole('button',{name:'Продолжить',exact:true}).click();await expect(page.locator('[data-scene-id="br2e1_intro_adrian"]')).toBeVisible();
 await page.reload();await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','house-of-black-roses');await page.getByRole('button',{name:'Сезон 2'}).click();await page.getByRole('button',{name:/^Продолжить/}).click();await expect(page.locator('[data-scene-id="br2e1_intro_adrian"]')).toBeVisible();
 expect(starts).toBe(1);expect(store.saves).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
});
