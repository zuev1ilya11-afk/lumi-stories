import {test,expect,type Page} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData,TEST_BOT_TOKEN} from './fixtures/telegram';
import {marker} from './fixtures/story';
import s1 from '../src/test/fixtures/s1-ending-fixtures.json' with {type:'json'};
import {priorTerminals} from '../supabase/functions/_shared/lastOnlineS2E5/fixtures';
import {GRAPH_SHA,initializeE5,transitionE5,terminalE5} from '../supabase/functions/_shared/lastOnlineS2E5/contract';
import {handleLastOnlineE5,type LastOnlineE5Record,type LastOnlineE5Store} from '../supabase/functions/lumi-api/routes/last-online-season2-episode5-continuation';
import graph from '../supabase/functions/_shared/lastOnlineS2E5/contract.json' with {type:'json'};
const p=priorTerminals()[0];
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const E5='last-online-s2-e5';
async function setup(page:Page,width:number,opts:{owned?:boolean;complete?:boolean;gate?:boolean;final?:boolean;badOrigin?:boolean;language?:'ru'|'de'}={}){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});if(opts.language)await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),opts.language);
 const token=await signTelegramInitData(555111,1_800_000_000,'story_last-online');await installTelegram(page,token);
 const base=createMockApiStore(true);base.progress={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_junho',...structuredClone(s1.junho.state)};await installMockLumiApi(page,base);
 let owned=opts.owned!==false,enabled=opts.gate!==false;
 await page.route('http://lumi.test/bootstrap',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});return r.fulfill({json:{playerId:'synthetic',telegramUserId:555111,season1Owned:true,season1PriceStars:149,episodeRewindPriceStars:49,progress:base.progress,lastOnlineS2E3Available:true,lastOnlineS2E4Available:true,lastOnlineS2E5Available:enabled},headers:cors});});
 const complete=opts.complete!==false,prior=complete?p:{...p,current:p.origin,revision:0};let row:LastOnlineE5Record|null=null;let conflict=false;
 if(opts.final){const origin=initializeE5(p)!;let cur=origin,rev=0;
  while(!terminalE5(p,cur)){const scene=graph.episode.scenes.find(s=>s.id===cur.sceneId)!;const act=scene.choices?.length?scene.choices.map(c=>({kind:'choose' as const,choiceId:c.id})).find(a=>transitionE5(p,cur,a))!:{kind:'advance' as const};cur=transitionE5(p,cur,act)!;if(++rev>80)throw Error('BAD');}
  row={previous:p,origin,current:cur,revision:rev,graphSha:GRAPH_SHA};
 }
 const firstWrites:unknown[]=[],secondWrites:unknown[]=[],thirdWrites:unknown[]=[],fourthWrites:unknown[]=[],fifthActions:unknown[]=[],invoices:unknown[]=[],errors:string[]=[];
 const store:LastOnlineE5Store={read:async()=>row,start:async(_id,previous,origin,sha)=>row??(row={previous,origin,current:origin,revision:0,graphSha:sha}),commit:async(_id,revision,current,next,sha)=>{
  if(!owned||!row||row.revision!==revision||row.graphSha!==sha||JSON.stringify(row.current)!==JSON.stringify(current))return null;
  row={...row,current:next,revision:revision+1};if(conflict){conflict=false;return null;}return row;
 }};
 await page.route('http://lumi.test/season2-premiere',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')firstWrites.push(r.request().postDataJSON());return r.fulfill({json:{status:'ready',episodePreviewFree:true,season2Owned:false,...p.previous.previous.preview,completed:true},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-continuation',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')secondWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,origin:p.previous.previous.origin,current:p.previous.previous.current,revision:p.previous.previous.revision,completed:true}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-episode3-continuation',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')thirdWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,origin:p.previous.origin,current:p.previous.current,revision:p.previous.revision,completed:true}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-episode4-continuation',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(r.request().method()==='POST')fourthWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,origin:prior.origin,current:prior.current,revision:prior.revision,completed:complete}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/payments/status**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});return r.fulfill({json:{season1Owned:owned,continuationAvailable:true,episode4ContinuationAvailable:true,episode5ContinuationAvailable:enabled,seasonSaleAvailable:!owned,priceStars:199},headers:cors});});
 await page.route('http://lumi.test/payments/invoice**',async r=>{invoices.push(r.request().postDataJSON());return r.fulfill({status:500,json:{error:'UNEXPECTED'},headers:cors});});
 await page.route('http://lumi.test/last-online-season2-episode5-continuation',async r=>{
  const q=r.request();if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});expect(q.headers()['x-telegram-init-data']).toBe(token);
  if(q.method()==='POST')fifthActions.push(q.postDataJSON());
  const request=new Request(q.url(),{method:q.method(),headers:q.headers(),...(q.method()==='POST'?{body:q.postData()!}:{})});
  const response=await handleLastOnlineE5(request,{enabled,botToken:TEST_BOT_TOKEN,nowSeconds:1_800_000_000,repository:{getOrCreatePlayer:async id=>({id:'synthetic-'+id,telegramUserId:id,season1Owned:true,createdAt:''})},readPrevious:async()=>prior,canAccess:async()=>owned,store});
  const body=await response.json();if(opts.badOrigin&&body.status==='ready')body.origin={...body.origin,truthScore:body.origin.truthScore+1};return r.fulfill({status:response.status,json:body,headers:cors});
 });
 page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id','last-online');await page.getByRole('button',{name:opts.language==='de'?'Staffel 2':'Сезон 2'}).click();await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
 return{base,firstWrites,secondWrites,thirdWrites,fourthWrites,fifthActions,invoices,errors,row:()=>row,setConflict:()=>{conflict=true;},gateOff:()=>{enabled=false;},prior:JSON.stringify(prior)};
}
async function advanceUntilChoice(page:Page){for(let i=0;i<80;i++){if(await page.locator('.lumi-choice').count())return;const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}throw Error('choice not reached');}
for(const width of [320,390]){
 test(`E5 signed start/resume stale CAS and no earlier writes, ${width}px`,async({page},info)=>{
  test.setTimeout(90000);const h=await setup(page,width);const row=page.locator(`[data-episode-id="${E5}"]`);await expect(row).toHaveAttribute('data-state','available');await page.screenshot({path:info.outputPath(`season-${width}.png`),fullPage:true});
  await row.click();await expect(page.locator('[data-scene-id="s2e5_01"]')).toBeVisible();expect(h.fifthActions).toEqual([{kind:'start'}]);h.setConflict();
  for(let i=0;i<8&&h.row()?.revision===0;i++){const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);expect(h.row()!.revision).toBe(1);
  // Return to season, re-open current, reload. No second start, no old writes.
  await page.getByRole('button',{name:'Меню'}).click();await expect(row).toHaveAttribute('data-state','current');await row.click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);
  await page.reload();await page.getByRole('button',{name:'Сезон 2'}).click();await expect(row).toHaveAttribute('data-state','current');await row.click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.row()!.current.sceneId);
  expect(h.fifthActions.filter((a:any)=>a.kind==='start')).toHaveLength(1);expect(h.firstWrites).toEqual([]);expect(h.secondWrites).toEqual([]);expect(h.thirdWrites).toEqual([]);expect(h.fourthWrites).toEqual([]);expect(h.base.saves).toEqual([]);expect(h.invoices).toEqual([]);expect(h.errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 });
 test(`E5 canonical replay alternatives locked and no write, ${width}px`,async({page},info)=>{
  test.setTimeout(90000);const h=await setup(page,width,{final:true});const orig=JSON.stringify(h.row());await expect(page.locator(`[data-episode-id="${E5}"]`)).toHaveAttribute('data-state','completed');
  await page.getByRole('button',{name:/Перечитать — Эпизод 5/}).click();await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id','s2e5_01');await advanceUntilChoice(page);
  await expect(page.locator('[data-replay-choice="original"]')).toHaveCount(1);const alternatives=page.locator('[data-replay-choice="locked"]');expect(await alternatives.count()).toBe(2);for(const a of await alternatives.all())await expect(a).toBeDisabled();
  await page.screenshot({path:info.outputPath(`replay-choice-${width}.png`)});await page.getByRole('button',{name:'Выйти из перечитывания'}).click();await expect(page.locator(`[data-episode-id="${E5}"]`)).toHaveAttribute('data-state','completed');
  expect(JSON.stringify(h.row())).toBe(orig);expect(h.fifthActions).toEqual([]);expect(h.firstWrites).toEqual([]);expect(h.secondWrites).toEqual([]);expect(h.thirdWrites).toEqual([]);expect(h.fourthWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.base.saves).toEqual([]);expect(h.errors).toEqual([]);
 });
}
test('E5 unavailable before verified E4 terminal or while gate off',async({page})=>{
 const h=await setup(page,320,{complete:false});await expect(page.locator(`[data-episode-id="${E5}"]`)).toHaveAttribute('data-state','locked');expect(h.fifthActions).toEqual([]);expect(h.invoices).toEqual([]);
});
test('E5 gate off keeps old E4 completed and no fifth start',async({page})=>{
 const h=await setup(page,390,{gate:false});await expect(page.locator('[data-episode-id="last-online-s2-e4"]')).toHaveAttribute('data-state','completed');await expect(page.locator(`[data-episode-id="${E5}"]`)).toHaveCount(0);expect(h.fifthActions).toEqual([]);expect(h.invoices).toEqual([]);
});
test('mismatched E5 origin denied despite completed paid E4',async({page})=>{
 const h=await setup(page,390,{final:true,badOrigin:true});await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator(`[data-episode-id="${E5}"]`)).toHaveAttribute('data-state','locked');expect(h.fifthActions).toEqual([]);expect(h.invoices).toEqual([]);
});

// Actual edge-to-edge regression in signed and saved canonical reread routes.
// Focus rectangles are measured on exact native 1086×1448 source art, not on the card.
async function e5EdgeFrame(page:Page,focuses:readonly [number,number,number,number][]=[]) {
 const image=page.locator('.lumi-story__backdrop.is-loaded:not(.lumi-art-previous)');await expect(image).toBeVisible();await expect(page.locator('.lumi-art-fill')).toHaveCount(0);
 const g=await image.evaluate((img:HTMLImageElement)=>{const rect=(s:string)=>document.querySelector(s)!.getBoundingClientRect();const stage=rect('.lumi-story'),header=rect('.lumi-story__topbar'),card=rect('.lumi-story__content'),r=img.getBoundingClientRect(),style=getComputedStyle(img),scale=Math.max(r.width/img.naturalWidth,r.height/img.naturalHeight),width=img.naturalWidth*scale,height=img.naturalHeight*scale;return{fit:style.objectFit,pos:style.objectPosition,filter:style.filter,mask:style.maskImage,left:r.left,right:r.right,top:r.top,bottom:r.bottom,stageLeft:stage.left,stageRight:stage.right,header:header.bottom,card:card.top,sourceX:r.left+(r.width-width)/2,sourceY:r.top,width,height,asset:img.src,overflow:document.documentElement.scrollWidth>innerWidth};});
 expect(g.overflow).toBe(false);expect(g.fit).toBe('cover');expect(g.pos).toBe('50% 0%');expect(g.filter).not.toContain('blur');expect(g.mask).toContain('linear-gradient');expect(g.left).toBeLessThanOrEqual(g.stageLeft+.5);expect(g.right).toBeGreaterThanOrEqual(g.stageRight-.5);expect(g.top).toBeLessThan(g.card);
 for(const [x,y,right,bottom] of focuses){expect(g.sourceX+x*g.width).toBeGreaterThanOrEqual(g.stageLeft-.5);expect(g.sourceX+right*g.width).toBeLessThanOrEqual(g.stageRight+.5);expect(g.sourceY+y*g.height).toBeGreaterThanOrEqual(Math.max(g.header,g.top)-1);expect(g.sourceY+bottom*g.height).toBeLessThanOrEqual(Math.min(g.card,g.bottom)+1);}
 return g;
}
async function untilE5Beat(page:Page,sceneId:string,index:number,replay:boolean){for(let guard=0;guard<125;guard++){const stage=page.getByTestId('story-stage');if(await stage.getAttribute('data-scene-id')===sceneId&&await stage.getAttribute('data-beat-index')===String(index))return;const before=await marker(page),choices=page.locator('.lumi-choice');if(await choices.count()){const c=replay?page.locator('[data-replay-choice="original"]'):choices.first();await c.scrollIntoViewIfNeeded();await c.click();}else{await page.locator('.lumi-dialogue__advance').click();}await expect.poll(()=>marker(page)).not.toBe(before);}throw Error('target not reached '+sceneId+':'+index);}
for(const width of [320,390])for(const replay of [false,true])test(`E5 German edge clue, long choice scroll and hand-contact ${replay?'saved reread':'signed reader'} ${width}px`,async({page},info)=>{
 test.setTimeout(180000);expect(p.current.flags.ep5_ending).toBe('junho');const h=await setup(page,width,{final:replay,language:'de'});const frozen=JSON.stringify(h.row());
 const row=page.locator(`[data-episode-id="${E5}"]`);
 await expect(row).toHaveAttribute('data-state',replay?'completed':'available');
 if(replay)await page.getByRole('button',{name:/Erneut lesen — Episode 5/}).click();else{await expect(row).toHaveAttribute('role','button');await row.click();}
 await expect(page.getByTestId('story-stage')).toHaveAttribute('data-scene-id','s2e5_01');
 expect(h.fifthActions).toEqual(replay?[]:[{kind:'start'}]);
 await untilE5Beat(page,'s2e5_01',1,replay);await expect(page.getByTestId('story-stage')).toHaveAttribute('data-translation','reviewed');
 const clue=await e5EdgeFrame(page,[[.12,.48,.455,.77],[.58,.48,.94,.77]]);await page.screenshot({path:info.outputPath(`clue-${width}.png`)});
 await untilE5Beat(page,'s2e5_01',2,replay);const top=await e5EdgeFrame(page,[[.40,.023,.625,.18],[.61,.17,.71,.29],[.35,.35,.47,.44]]);await page.screenshot({path:info.outputPath(`jacket-${width}.png`)});
 await untilE5Beat(page,'s2e5_08',0,replay);const choices=page.locator('.lumi-choice');await expect(choices).toHaveCount(3);const imageBefore=await e5EdgeFrame(page);await page.screenshot({path:info.outputPath(`choice-before-${width}.png`)});
 const last=choices.last();await last.scrollIntoViewIfNeeded();const scroll=await last.evaluate(el=>{const r=el.getBoundingClientRect(),content=document.querySelector('.lumi-story__content')!;const cr=content.getBoundingClientRect();return{top:r.top,bottom:r.bottom,scrollTop:content.scrollTop,scrollHeight:content.scrollHeight,clientHeight:content.clientHeight,visible:r.top>=Math.max(0,cr.top)-1&&r.bottom<=Math.min(innerHeight,cr.bottom)+1,text:el.textContent};});expect(scroll.visible).toBe(true);expect(scroll.text).toMatch(/offiziell|Mitteilung|Korrektur/i);const imageAfter=await e5EdgeFrame(page);for(const k of ['left','right','top','bottom'] as const)expect(Math.abs(imageBefore[k]-imageAfter[k])).toBeLessThanOrEqual(.5);await page.screenshot({path:info.outputPath(`choice-after-${width}.png`)});
 if(replay){await expect(page.locator('[data-replay-choice="original"]')).toHaveCount(1);await expect(page.locator('[data-replay-choice="locked"]')).toHaveCount(2);for(const x of await page.locator('[data-replay-choice="locked"]').all())await expect(x).toBeDisabled();}
 await untilE5Beat(page,'s2e5_14_junho',0,replay);const mic=await e5EdgeFrame(page,[[.72,.05,.83,.14],[.69,.13,.75,.28],[.13,.23,.26,.34],[.49,.35,.65,.55]]);await page.screenshot({path:info.outputPath(`mic-${width}.png`)});
 await untilE5Beat(page,'s2e5_14_junho',2,replay);const contact=await e5EdgeFrame(page,[[.47,.45,.60,.51],[.32,.19,.47,.29],[.59,.12,.73,.24]]);await page.screenshot({path:info.outputPath(`hand-contact-${width}.png`)});
 await info.attach('edge-metrics',{body:JSON.stringify({clue,top,scroll,imageBefore,imageAfter,mic,contact},null,2),contentType:'application/json'});
 expect(h.firstWrites).toEqual([]);expect(h.secondWrites).toEqual([]);expect(h.thirdWrites).toEqual([]);expect(h.fourthWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.base.saves).toEqual([]);expect(h.errors).toEqual([]);
 if(replay){expect(JSON.stringify(h.row())).toBe(frozen);expect(h.fifthActions).toEqual([]);}else expect(h.fifthActions.length).toBeGreaterThan(0);
});
