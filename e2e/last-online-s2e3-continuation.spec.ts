import {expectReaderFrame, iphoneReader} from './fixtures/readerFrame';
import {test,expect,type Page} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData,TEST_BOT_TOKEN} from './fixtures/telegram';
import {marker} from './fixtures/story';
import s1 from '../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};
import {priorTerminals} from '../supabase/functions/_shared/lastOnlineS2E3/fixtures';
import {GRAPH_SHA,initializeE3,transitionE3,terminalE3} from '../supabase/functions/_shared/lastOnlineS2E3/contract';
import {handleLastOnlineE3,type LastOnlineE3Record,type LastOnlineE3Store} from '../supabase/functions/lumi-api/routes/last-online-season2-episode3-continuation';
import graph from '../supabase/functions/_shared/lastOnlineS2E3/contract.json' with {type:'json'};
const p=priorTerminals()[0];
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const E3='last-online-s2-e3';
async function setup(page:Page,width:number,opts:{owned?:boolean;complete?:boolean;gate?:boolean;final?:boolean;badOrigin?:boolean}={}){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
 const token=await signTelegramInitData(555111,1_800_000_000,'story_last-online');await installTelegram(page,token);
 const base=createMockApiStore(true);base.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_junho',...structuredClone(s1.junho.state)};await installMockLumiApi(page,base);
 let owned=opts.owned!==false,enabled=opts.gate!==false;
 await page.route('http://lumi.test/bootstrap',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});return r.fulfill({json:{playerId:'synthetic',telegramUserId:555111,season1Owned:true,season1PriceStars:149,episodeRewindPriceStars:49,progress:base.progress,lastOnlineS2E3Available:enabled},headers:cors});});
 const complete=opts.complete!==false,prior=complete?p:{...p,current:p.origin,revision:0};let row:LastOnlineE3Record|null=null;let conflict=false;
 if(opts.final){const origin=initializeE3(p)!;let cur=origin,rev=0;
  while(!terminalE3(p,cur)){const scene=graph.episode.scenes.find(s=>s.id===cur.sceneId)!;const act=scene.choices?.length?scene.choices.map(c=>({kind:'choose' as const,choiceId:c.id})).find(a=>transitionE3(p,cur,a))!:{kind:'advance' as const};cur=transitionE3(p,cur,act)!;if(++rev>80)throw Error('BAD');}
  row={previous:p,origin,current:cur,revision:rev,graphSha:GRAPH_SHA};
 }
 const firstWrites:unknown[]=[],secondWrites:unknown[]=[],thirdActions:unknown[]=[],invoices:unknown[]=[],errors:string[]=[];
 const store:LastOnlineE3Store={read:async()=>row,start:async(_id,previous,origin,sha)=>row??(row={previous,origin,current:origin,revision:0,graphSha:sha}),commit:async(_id,revision,current,next,sha)=>{
  if(!owned||!row||row.revision!==revision||row.graphSha!==sha||JSON.stringify(row.current)!==JSON.stringify(current))return null;
  row={...row,current:next,revision:revision+1};if(conflict){conflict=false;return null;}return row;
 }};
 await page.route('http://lumi.test/season2-premiere',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')firstWrites.push(r.request().postDataJSON());return r.fulfill({json:{status:'ready',episodePreviewFree:true,season2Owned:false,...p.preview,completed:true},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-continuation',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')secondWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,origin:prior.origin,current:prior.current,revision:prior.revision,completed:complete}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/payments/status**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});return r.fulfill({json:{season1Owned:owned,continuationAvailable:true,episode3ContinuationAvailable:enabled,seasonSaleAvailable:!owned,priceStars:199},headers:cors});});
 await page.route('http://lumi.test/payments/invoice**',async r=>{invoices.push(r.request().postDataJSON());return r.fulfill({status:500,json:{error:'UNEXPECTED'},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-episode3-continuation',async r=>{
  const q=r.request();if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});expect(q.headers()['x-telegram-init-data']).toBe(token);
  if(q.method()==='POST')thirdActions.push(q.postDataJSON());
  const request=new Request(q.url(),{method:q.method(),headers:q.headers(),...(q.method()==='POST'?{body:q.postData()!}:{})});
  const response=await handleLastOnlineE3(request,{enabled,botToken:TEST_BOT_TOKEN,nowSeconds:1_800_000_000,repository:{getOrCreatePlayer:async id=>({id:'synthetic-'+id,telegramUserId:id,season1Owned:true,createdAt:''})},readPrevious:async()=>prior,canAccess:async()=>owned,store});
  const body=await response.json();if(opts.badOrigin&&body.status==='ready')body.origin={...body.origin,truthScore:body.origin.truthScore+1};return r.fulfill({status:response.status,json:body,headers:cors});
 });
 page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','last-online');await page.getByRole('button',{name:'Сезон 2'}).click();await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
 return{base,firstWrites,secondWrites,thirdActions,invoices,errors,row:()=>row,setConflict:()=>{conflict=true;},gateOff:()=>{enabled=false;},prior:JSON.stringify(prior)};
}
async function advanceUntilChoice(page:Page){for(let i=0;i<80;i++){if(await page.locator('.lumi-choice').count())return;const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}throw Error('choice not reached');}
for(const width of [320,390]){
 test(`E3 signed start/resume stale CAS and no earlier writes, ${width}px`,async({page},info)=>{
  test.setTimeout(90000);const h=await setup(page,width);const row=page.locator(`[data-episode-id="${E3}"]`);await expect(row).toHaveAttribute('data-state','available');await page.screenshot({path:info.outputPath(`season-${width}.png`),fullPage:true});
  await row.click();await expect(page.locator('[data-scene-id="s2e3_01"]')).toBeVisible();expect(h.thirdActions).toEqual([{kind:'start'}]);h.setConflict();
  for(let i=0;i<8&&h.row()?.revision===0;i++){const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);expect(h.row()!.revision).toBe(1);
  // Return to season, re-open current, reload. No second start, no old writes.
  await page.getByRole('button',{name:'Меню'}).click();await expect(row).toHaveAttribute('data-state','current');await row.click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);
  await page.reload();await page.getByRole('button',{name:'Сезон 2'}).click();await expect(row).toHaveAttribute('data-state','current');await row.click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);
  expect(h.thirdActions.filter((a:any)=>a.kind==='start')).toHaveLength(1);expect(h.firstWrites).toEqual([]);expect(h.secondWrites).toEqual([]);expect(h.base.saves).toEqual([]);expect(h.invoices).toEqual([]);expect(h.errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 });
 test(`E3 canonical replay alternatives locked and no write, ${width}px`,async({page},info)=>{
  test.setTimeout(90000);const h=await setup(page,width,{final:true});const orig=JSON.stringify(h.row());await expect(page.locator(`[data-episode-id="${E3}"]`)).toHaveAttribute('data-state','completed');
  await page.getByRole('button',{name:/Перечитать — Эпизод 3/}).click();await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id','s2e3_01');await advanceUntilChoice(page);
  await expect(page.locator('[data-replay-choice="original"]')).toHaveCount(1);const alternatives=page.locator('[data-replay-choice="locked"]');expect(await alternatives.count()).toBe(2);for(const a of await alternatives.all())await expect(a).toBeDisabled();
  await page.screenshot({path:info.outputPath(`replay-choice-${width}.png`)});await page.getByRole('button',{name:'Выйти из перечитывания'}).click();await expect(page.locator(`[data-episode-id="${E3}"]`)).toHaveAttribute('data-state','completed');
  expect(JSON.stringify(h.row())).toBe(orig);expect(h.thirdActions).toEqual([]);expect(h.firstWrites).toEqual([]);expect(h.secondWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.base.saves).toEqual([]);expect(h.errors).toEqual([]);
 });
}
test('E3 unavailable before verified E2 terminal or while gate off',async({page})=>{
 const h=await setup(page,320,{complete:false});await expect(page.locator(`[data-episode-id="${E3}"]`)).toHaveAttribute('data-state','locked');expect(h.thirdActions).toEqual([]);expect(h.invoices).toEqual([]);
});
test('E3 gate off keeps old E2 completed and no third start',async({page})=>{
 const h=await setup(page,390,{gate:false});await expect(page.locator('[data-episode-id="last-online-s2-e2"]')).toHaveAttribute('data-state','completed');await expect(page.locator(`[data-episode-id="${E3}"]`)).toHaveCount(0);expect(h.thirdActions).toEqual([]);expect(h.invoices).toEqual([]);
});
test('mismatched E3 origin denied despite completed paid E2',async({page})=>{
 const h=await setup(page,390,{final:true,badOrigin:true});await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator(`[data-episode-id="${E3}"]`)).toHaveAttribute('data-state','locked');expect(h.thirdActions).toEqual([]);expect(h.invoices).toEqual([]);
});

test('iPhone reader edge: signed replay via the poster to Lera writing notes',async({page},info)=>{
  test.setTimeout(180000);
  const h=await setup(page,393,{final:true});
  await iphoneReader(page);
  await expect(page.locator('[data-episode-id="last-online-s2-e3"]')).toHaveAttribute('data-state','completed');
  await page.getByRole('button',{name:/Перечитать — Эпизод 3/}).click();
  const stage=page.getByTestId('story-stage');
  await expect(stage).toHaveAttribute('data-replay','true');
  await expect(stage).toHaveAttribute('data-scene-id','s2e3_01');
  let poster=false;
  for(let n=0;n<115;n++){
    const prev=await marker(page);
    if(prev.startsWith('s2e3_13:0:'))break;
    if(prev.startsWith('s2e3_10:4:')){
      const g=await expectReaderFrame(page);
      const point=await stage.locator('.lumi-lo-campus-poster-name').evaluate((svg:SVGSVGElement)=>{
        const {x,y}=new DOMPoint(905,324).matrixTransform(svg.getScreenCTM()!);
        return {x,y};
      });
      expect(Math.abs(point.x-(g.sourceX+905*g.width/1086))).toBeLessThan(1);
      expect(Math.abs(point.y-(g.sourceY+324*g.height/1448))).toBeLessThan(1);
      await page.screenshot({path:info.outputPath('iphone-poster.png')});
      poster=true;
    }
    if(await stage.locator('.lumi-choice').count())await stage.locator('[data-replay-choice="original"]').click();
    else await stage.locator('.lumi-dialogue__advance').click();
    await expect.poll(()=>marker(page)).not.toBe(prev);
  }
  expect(poster).toBe(true);
  await expect(stage).toHaveAttribute('data-scene-id','s2e3_13');
  await expect(stage).toHaveAttribute('data-beat-index','0');
  await expect(stage.locator('.lumi-story__backdrop.is-loaded').last()).toHaveAttribute('src',/b05c-reading-article-write-ots-v2\.webp$/);
  await expectReaderFrame(page,[.22,.20,.82,.69]); // both profiles, laptop, typing and notes
  await page.screenshot({path:info.outputPath('iphone-lera.png')});
  expect(h.thirdActions).toEqual([]);
  expect(h.firstWrites).toEqual([]);
  expect(h.secondWrites).toEqual([]);
  expect(h.invoices).toEqual([]);
  expect(h.base.saves).toEqual([]);
  expect(h.errors).toEqual([]);
});
